"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRemoteShellSandboxFsBridge = createRemoteShellSandboxFsBridge;
const node_path_1 = __importDefault(require("node:path"));
const path_guards_js_1 = require("../../infra/path-guards.js");
const fs_bridge_mutation_helper_js_1 = require("./fs-bridge-mutation-helper.js");
const fs_bridge_rename_targets_js_1 = require("./fs-bridge-rename-targets.js");
const path_utils_js_1 = require("./path-utils.js");
function createRemoteShellSandboxFsBridge(params) {
    return new RemoteShellSandboxFsBridge(params.sandbox, params.runtime);
}
class RemoteShellSandboxFsBridge {
    constructor(sandbox, runtime) {
        this.sandbox = sandbox;
        this.runtime = runtime;
        this.resolveRenameTargets = (0, fs_bridge_rename_targets_js_1.createWritableRenameTargetResolver)((target) => this.resolveTarget(target), (target, action) => this.ensureWritable(target, action));
    }
    resolvePath(params) {
        const target = this.resolveTarget(params);
        return {
            relativePath: target.relativePath,
            containerPath: target.containerPath,
        };
    }
    async readFile(params) {
        const target = this.resolveTarget(params);
        const relativePath = node_path_1.default.posix.relative(target.mountRootPath, target.containerPath);
        if (relativePath === "" ||
            relativePath === "." ||
            relativePath.startsWith("..") ||
            node_path_1.default.posix.isAbsolute(relativePath)) {
            throw new Error(`Invalid sandbox entry target: ${target.containerPath}`);
        }
        const result = await this.runMutation({
            args: [
                "read",
                target.mountRootPath,
                node_path_1.default.posix.dirname(relativePath) === "." ? "" : node_path_1.default.posix.dirname(relativePath),
                node_path_1.default.posix.basename(relativePath),
            ],
            signal: params.signal,
        });
        return result.stdout;
    }
    async writeFile(params) {
        const target = this.resolveTarget(params);
        this.ensureWritable(target, "write files");
        const pinned = await this.resolvePinnedParent({
            containerPath: target.containerPath,
            action: "write files",
            requireWritable: true,
        });
        await this.assertNoHardlinkedFile({
            containerPath: target.containerPath,
            action: "write files",
            signal: params.signal,
        });
        const buffer = Buffer.isBuffer(params.data)
            ? params.data
            : Buffer.from(params.data, params.encoding ?? "utf8");
        await this.runMutation({
            args: [
                "write",
                pinned.mountRootPath,
                pinned.relativeParentPath,
                pinned.basename,
                params.mkdir !== false ? "1" : "0",
            ],
            stdin: buffer,
            signal: params.signal,
        });
    }
    async mkdirp(params) {
        const target = this.resolveTarget(params);
        this.ensureWritable(target, "create directories");
        const relativePath = node_path_1.default.posix.relative(target.mountRootPath, target.containerPath);
        if (relativePath.startsWith("..") || node_path_1.default.posix.isAbsolute(relativePath)) {
            throw new Error(`Sandbox path escapes allowed mounts; cannot create directories: ${target.containerPath}`);
        }
        await this.runMutation({
            args: ["mkdirp", target.mountRootPath, relativePath === "." ? "" : relativePath],
            signal: params.signal,
        });
    }
    async remove(params) {
        const target = this.resolveTarget(params);
        this.ensureWritable(target, "remove files");
        const exists = await this.remotePathExists(target.containerPath, params.signal);
        if (!exists) {
            if (params.force === false) {
                throw new Error(`Sandbox path not found; cannot remove files: ${target.containerPath}`);
            }
            return;
        }
        const pinned = await this.resolvePinnedParent({
            containerPath: target.containerPath,
            action: "remove files",
            requireWritable: true,
            allowFinalSymlinkForUnlink: true,
        });
        await this.runMutation({
            args: [
                "remove",
                pinned.mountRootPath,
                pinned.relativeParentPath,
                pinned.basename,
                params.recursive ? "1" : "0",
                params.force === false ? "0" : "1",
            ],
            signal: params.signal,
            allowFailure: params.force !== false,
        });
    }
    async rename(params) {
        const { from, to } = this.resolveRenameTargets(params);
        const fromPinned = await this.resolvePinnedParent({
            containerPath: from.containerPath,
            action: "rename files",
            requireWritable: true,
            allowFinalSymlinkForUnlink: true,
        });
        const toPinned = await this.resolvePinnedParent({
            containerPath: to.containerPath,
            action: "rename files",
            requireWritable: true,
        });
        await this.runMutation({
            args: [
                "rename",
                fromPinned.mountRootPath,
                fromPinned.relativeParentPath,
                fromPinned.basename,
                toPinned.mountRootPath,
                toPinned.relativeParentPath,
                toPinned.basename,
                "1",
            ],
            signal: params.signal,
        });
    }
    async stat(params) {
        const target = this.resolveTarget(params);
        const exists = await this.remotePathExists(target.containerPath, params.signal);
        if (!exists) {
            return null;
        }
        const canonical = await this.resolveCanonicalPath({
            containerPath: target.containerPath,
            action: "stat files",
            signal: params.signal,
        });
        await this.assertNoHardlinkedFile({
            containerPath: canonical,
            action: "stat files",
            signal: params.signal,
        });
        const result = await this.runRemoteScript({
            script: 'set -eu\nstat -c "%F|%s|%Y" -- "$1"',
            args: [canonical],
            signal: params.signal,
        });
        const output = result.stdout.toString("utf8").trim();
        const [kindRaw = "", sizeRaw = "0", mtimeRaw = "0"] = output.split("|");
        return {
            type: kindRaw === "directory" ? "directory" : kindRaw === "regular file" ? "file" : "other",
            size: Number(sizeRaw),
            mtimeMs: Number(mtimeRaw) * 1000,
        };
    }
    getMounts() {
        const mounts = [
            {
                containerRoot: normalizeContainerPath(this.runtime.remoteWorkspaceDir),
                writable: this.sandbox.workspaceAccess === "rw",
                source: "workspace",
            },
        ];
        if (this.sandbox.workspaceAccess !== "none" &&
            node_path_1.default.resolve(this.sandbox.agentWorkspaceDir) !== node_path_1.default.resolve(this.sandbox.workspaceDir)) {
            mounts.push({
                containerRoot: normalizeContainerPath(this.runtime.remoteAgentWorkspaceDir),
                writable: this.sandbox.workspaceAccess === "rw",
                source: "agent",
            });
        }
        return mounts;
    }
    resolveTarget(params) {
        const workspaceRoot = node_path_1.default.resolve(this.sandbox.workspaceDir);
        const agentRoot = node_path_1.default.resolve(this.sandbox.agentWorkspaceDir);
        const workspaceContainerRoot = normalizeContainerPath(this.runtime.remoteWorkspaceDir);
        const agentContainerRoot = normalizeContainerPath(this.runtime.remoteAgentWorkspaceDir);
        const mounts = this.getMounts();
        const input = params.filePath.trim();
        const inputPosix = input.replace(/\\/g, "/");
        const maybeContainerMount = node_path_1.default.posix.isAbsolute(inputPosix)
            ? this.resolveMountByContainerPath(mounts, normalizeContainerPath(inputPosix))
            : null;
        if (maybeContainerMount) {
            return this.toResolvedPath({
                mount: maybeContainerMount,
                containerPath: normalizeContainerPath(inputPosix),
            });
        }
        const hostCwd = params.cwd ? node_path_1.default.resolve(params.cwd) : workspaceRoot;
        const hostCandidate = node_path_1.default.isAbsolute(input)
            ? node_path_1.default.resolve(input)
            : node_path_1.default.resolve(hostCwd, input);
        if ((0, path_guards_js_1.isPathInside)(workspaceRoot, hostCandidate)) {
            const relative = toPosixRelative(workspaceRoot, hostCandidate);
            return this.toResolvedPath({
                mount: mounts[0],
                containerPath: relative
                    ? node_path_1.default.posix.join(workspaceContainerRoot, relative)
                    : workspaceContainerRoot,
            });
        }
        if (mounts[1] && (0, path_guards_js_1.isPathInside)(agentRoot, hostCandidate)) {
            const relative = toPosixRelative(agentRoot, hostCandidate);
            return this.toResolvedPath({
                mount: mounts[1],
                containerPath: relative
                    ? node_path_1.default.posix.join(agentContainerRoot, relative)
                    : agentContainerRoot,
            });
        }
        if (params.cwd) {
            const cwdPosix = params.cwd.replace(/\\/g, "/");
            if (node_path_1.default.posix.isAbsolute(cwdPosix)) {
                const cwdContainer = normalizeContainerPath(cwdPosix);
                const cwdMount = this.resolveMountByContainerPath(mounts, cwdContainer);
                if (cwdMount) {
                    return this.toResolvedPath({
                        mount: cwdMount,
                        containerPath: normalizeContainerPath(node_path_1.default.posix.resolve(cwdContainer, inputPosix)),
                    });
                }
            }
        }
        throw new Error(`Sandbox path escapes allowed mounts; cannot access: ${params.filePath}`);
    }
    toResolvedPath(params) {
        const relative = node_path_1.default.posix.relative(params.mount.containerRoot, params.containerPath);
        if (relative.startsWith("..") || node_path_1.default.posix.isAbsolute(relative)) {
            throw new Error(`Sandbox path escapes allowed mounts; cannot access: ${params.containerPath}`);
        }
        return {
            relativePath: params.mount.source === "workspace"
                ? relative === "."
                    ? ""
                    : relative
                : relative === "."
                    ? params.mount.containerRoot
                    : `${params.mount.containerRoot}/${relative}`,
            containerPath: params.containerPath,
            writable: params.mount.writable,
            mountRootPath: params.mount.containerRoot,
            source: params.mount.source,
        };
    }
    resolveMountByContainerPath(mounts, containerPath) {
        const ordered = [...mounts].toSorted((a, b) => b.containerRoot.length - a.containerRoot.length);
        for (const mount of ordered) {
            if ((0, path_utils_js_1.isPathInsideContainerRoot)(mount.containerRoot, containerPath)) {
                return mount;
            }
        }
        return null;
    }
    ensureWritable(target, action) {
        if (this.sandbox.workspaceAccess !== "rw" || !target.writable) {
            throw new Error(`Sandbox path is read-only; cannot ${action}: ${target.containerPath}`);
        }
    }
    async remotePathExists(containerPath, signal) {
        const result = await this.runRemoteScript({
            script: 'if [ -e "$1" ] || [ -L "$1" ]; then printf "1\\n"; else printf "0\\n"; fi',
            args: [containerPath],
            signal,
        });
        return result.stdout.toString("utf8").trim() === "1";
    }
    async resolveCanonicalPath(params) {
        const script = [
            "set -eu",
            'target="$1"',
            'allow_final="$2"',
            'suffix=""',
            'probe="$target"',
            'if [ "$allow_final" = "1" ] && [ -L "$target" ]; then probe=$(dirname -- "$target"); fi',
            'cursor="$probe"',
            'while [ ! -e "$cursor" ] && [ ! -L "$cursor" ]; do',
            '  parent=$(dirname -- "$cursor")',
            '  if [ "$parent" = "$cursor" ]; then break; fi',
            '  base=$(basename -- "$cursor")',
            '  suffix="/$base$suffix"',
            '  cursor="$parent"',
            "done",
            'canonical=$(readlink -f -- "$cursor")',
            'printf "%s%s\\n" "$canonical" "$suffix"',
        ].join("\n");
        const result = await this.runRemoteScript({
            script,
            args: [params.containerPath, params.allowFinalSymlinkForUnlink ? "1" : "0"],
            signal: params.signal,
        });
        const canonical = normalizeContainerPath(result.stdout.toString("utf8").trim());
        if (!this.resolveMountByContainerPath(this.getMounts(), canonical)) {
            throw new Error(`Sandbox path escapes allowed mounts; cannot ${params.action}: ${params.containerPath}`);
        }
        return canonical;
    }
    async assertNoHardlinkedFile(params) {
        const result = await this.runRemoteScript({
            script: [
                'if [ ! -e "$1" ] && [ ! -L "$1" ]; then exit 0; fi',
                'stats=$(stat -c "%F|%h" -- "$1")',
                'printf "%s\\n" "$stats"',
            ].join("\n"),
            args: [params.containerPath],
            signal: params.signal,
            allowFailure: true,
        });
        const output = result.stdout.toString("utf8").trim();
        if (!output) {
            return;
        }
        const [kind = "", linksRaw = "1"] = output.split("|");
        if (kind === "regular file" && Number(linksRaw) > 1) {
            throw new Error(`Hardlinked path is not allowed under sandbox mount root: ${params.containerPath}`);
        }
    }
    async resolvePinnedParent(params) {
        const basename = node_path_1.default.posix.basename(params.containerPath);
        if (!basename || basename === "." || basename === "/") {
            throw new Error(`Invalid sandbox entry target: ${params.containerPath}`);
        }
        const canonicalParent = await this.resolveCanonicalPath({
            containerPath: normalizeContainerPath(node_path_1.default.posix.dirname(params.containerPath)),
            action: params.action,
            allowFinalSymlinkForUnlink: params.allowFinalSymlinkForUnlink,
        });
        const mount = this.resolveMountByContainerPath(this.getMounts(), canonicalParent);
        if (!mount) {
            throw new Error(`Sandbox path escapes allowed mounts; cannot ${params.action}: ${params.containerPath}`);
        }
        if (params.requireWritable && !mount.writable) {
            throw new Error(`Sandbox path is read-only; cannot ${params.action}: ${params.containerPath}`);
        }
        const relativeParentPath = node_path_1.default.posix.relative(mount.containerRoot, canonicalParent);
        if (relativeParentPath.startsWith("..") || node_path_1.default.posix.isAbsolute(relativeParentPath)) {
            throw new Error(`Sandbox path escapes allowed mounts; cannot ${params.action}: ${params.containerPath}`);
        }
        return {
            mountRootPath: mount.containerRoot,
            relativeParentPath: relativeParentPath === "." ? "" : relativeParentPath,
            basename,
        };
    }
    async runMutation(params) {
        return await this.runRemoteScript({
            script: [
                "set -eu",
                "python3 /dev/fd/3 \"$@\" 3<<'PY'",
                fs_bridge_mutation_helper_js_1.SANDBOX_PINNED_MUTATION_PYTHON,
                "PY",
            ].join("\n"),
            args: params.args,
            stdin: params.stdin,
            signal: params.signal,
            allowFailure: params.allowFailure,
        });
    }
    async runRemoteScript(params) {
        return await this.runtime.runRemoteShellScript({
            script: params.script,
            args: params.args,
            stdin: params.stdin,
            signal: params.signal,
            allowFailure: params.allowFailure,
        });
    }
}
function normalizeContainerPath(value) {
    const normalized = (0, path_utils_js_1.normalizeContainerPath)(value.trim() || "/");
    return normalized.startsWith("/") ? normalized : `/${normalized}`;
}
function toPosixRelative(root, candidate) {
    return node_path_1.default.relative(root, candidate).split(node_path_1.default.sep).filter(Boolean).join(node_path_1.default.posix.sep);
}
