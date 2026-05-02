"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseSandboxBindMount = parseSandboxBindMount;
exports.buildSandboxFsMounts = buildSandboxFsMounts;
exports.resolveSandboxFsPathWithMounts = resolveSandboxFsPathWithMounts;
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const sandbox_paths_js_1 = require("../sandbox-paths.js");
const bind_spec_js_1 = require("./bind-spec.js");
const constants_js_1 = require("./constants.js");
const host_paths_js_1 = require("./host-paths.js");
const path_utils_js_1 = require("./path-utils.js");
function parseSandboxBindMount(spec) {
    const trimmed = spec.trim();
    if (!trimmed) {
        return null;
    }
    const parsed = (0, bind_spec_js_1.splitSandboxBindSpec)(trimmed);
    if (!parsed) {
        return null;
    }
    const hostToken = parsed.host.trim();
    const containerToken = parsed.container.trim();
    if (!hostToken || !containerToken || !node_path_1.default.posix.isAbsolute(containerToken)) {
        return null;
    }
    const optionsToken = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parsed.options) ?? "";
    const optionParts = optionsToken
        ? optionsToken
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean)
        : [];
    const writable = !optionParts.includes("ro");
    return {
        hostRoot: node_path_1.default.resolve(hostToken),
        containerRoot: (0, path_utils_js_1.normalizeContainerPath)(containerToken),
        writable,
    };
}
function buildSandboxFsMounts(sandbox) {
    const mounts = [
        {
            hostRoot: node_path_1.default.resolve(sandbox.workspaceDir),
            containerRoot: (0, path_utils_js_1.normalizeContainerPath)(sandbox.containerWorkdir),
            writable: sandbox.workspaceAccess === "rw",
            source: "workspace",
        },
    ];
    if (sandbox.workspaceAccess !== "none" &&
        node_path_1.default.resolve(sandbox.agentWorkspaceDir) !== node_path_1.default.resolve(sandbox.workspaceDir)) {
        mounts.push({
            hostRoot: node_path_1.default.resolve(sandbox.agentWorkspaceDir),
            containerRoot: constants_js_1.SANDBOX_AGENT_WORKSPACE_MOUNT,
            writable: sandbox.workspaceAccess === "rw",
            source: "agent",
        });
    }
    for (const bind of sandbox.docker.binds ?? []) {
        const parsed = parseSandboxBindMount(bind);
        if (!parsed) {
            continue;
        }
        mounts.push({
            hostRoot: parsed.hostRoot,
            containerRoot: parsed.containerRoot,
            writable: parsed.writable,
            source: "bind",
        });
    }
    return dedupeMounts(mounts);
}
function resolveSandboxFsPathWithMounts(params) {
    const mountsByContainer = [...params.mounts].toSorted(compareMountsByContainerPath);
    const mountsByHost = [...params.mounts].toSorted(compareMountsByHostPath);
    const input = params.filePath;
    const inputPosix = normalizePosixInput(input);
    if (node_path_1.default.posix.isAbsolute(inputPosix)) {
        const containerMount = findMountByContainerPath(mountsByContainer, inputPosix);
        if (containerMount) {
            const rel = node_path_1.default.posix.relative(containerMount.containerRoot, inputPosix);
            const hostPath = rel
                ? node_path_1.default.resolve(containerMount.hostRoot, ...toHostSegments(rel))
                : containerMount.hostRoot;
            return {
                hostPath,
                containerPath: rel
                    ? node_path_1.default.posix.join(containerMount.containerRoot, rel)
                    : containerMount.containerRoot,
                relativePath: toDisplayRelative({
                    containerPath: rel
                        ? node_path_1.default.posix.join(containerMount.containerRoot, rel)
                        : containerMount.containerRoot,
                    defaultContainerRoot: params.defaultContainerRoot,
                }),
                writable: containerMount.writable,
            };
        }
    }
    const hostResolved = (0, sandbox_paths_js_1.resolveSandboxInputPath)(input, params.cwd);
    const hostMount = findMountByHostPath(mountsByHost, hostResolved);
    if (hostMount) {
        const relHost = node_path_1.default.relative(hostMount.hostRoot, hostResolved);
        const relPosix = relHost ? relHost.split(node_path_1.default.sep).join(node_path_1.default.posix.sep) : "";
        const containerPath = relPosix
            ? node_path_1.default.posix.join(hostMount.containerRoot, relPosix)
            : hostMount.containerRoot;
        return {
            hostPath: hostResolved,
            containerPath,
            relativePath: toDisplayRelative({
                containerPath,
                defaultContainerRoot: params.defaultContainerRoot,
            }),
            writable: hostMount.writable,
        };
    }
    // Preserve legacy error wording for out-of-sandbox paths.
    (0, sandbox_paths_js_1.resolveSandboxPath)({
        filePath: input,
        cwd: params.cwd,
        root: params.defaultWorkspaceRoot,
    });
    throw new Error(`Path escapes sandbox root (${params.defaultWorkspaceRoot}): ${input}`);
}
function compareMountsByContainerPath(a, b) {
    const byLength = b.containerRoot.length - a.containerRoot.length;
    if (byLength !== 0) {
        return byLength;
    }
    // Keep resolver ordering aligned with docker mount precedence: custom binds can
    // intentionally shadow default workspace mounts at the same container path.
    return mountSourcePriority(b.source) - mountSourcePriority(a.source);
}
function compareMountsByHostPath(a, b) {
    const byLength = b.hostRoot.length - a.hostRoot.length;
    if (byLength !== 0) {
        return byLength;
    }
    return mountSourcePriority(b.source) - mountSourcePriority(a.source);
}
function mountSourcePriority(source) {
    if (source === "bind") {
        return 2;
    }
    if (source === "agent") {
        return 1;
    }
    return 0;
}
function dedupeMounts(mounts) {
    const seen = new Set();
    const deduped = [];
    for (const mount of mounts) {
        const key = `${mount.hostRoot}=>${mount.containerRoot}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        deduped.push(mount);
    }
    return deduped;
}
function findMountByContainerPath(mounts, target) {
    for (const mount of mounts) {
        if ((0, path_utils_js_1.isPathInsideContainerRoot)(mount.containerRoot, target)) {
            return mount;
        }
    }
    return null;
}
function findMountByHostPath(mounts, target) {
    for (const mount of mounts) {
        if (isPathInsideHost(mount.hostRoot, target)) {
            return mount;
        }
    }
    return null;
}
function isPathInsideHost(root, target) {
    const canonicalRoot = (0, host_paths_js_1.resolveSandboxHostPathViaExistingAncestor)(node_path_1.default.resolve(root));
    const resolvedTarget = node_path_1.default.resolve(target);
    // Preserve the final path segment so pre-existing symlink leaves are validated
    // by the dedicated symlink guard later in the bridge flow.
    const canonicalTargetParent = (0, host_paths_js_1.resolveSandboxHostPathViaExistingAncestor)(node_path_1.default.dirname(resolvedTarget));
    const canonicalTarget = node_path_1.default.resolve(canonicalTargetParent, node_path_1.default.basename(resolvedTarget));
    const rel = node_path_1.default.relative(canonicalRoot, canonicalTarget);
    if (!rel) {
        return true;
    }
    return !(rel.startsWith("..") || node_path_1.default.isAbsolute(rel));
}
function toHostSegments(relativePosix) {
    return relativePosix.split("/").filter(Boolean);
}
function toDisplayRelative(params) {
    const rel = node_path_1.default.posix.relative(params.defaultContainerRoot, params.containerPath);
    if (!rel) {
        return "";
    }
    if (!rel.startsWith("..") && !node_path_1.default.posix.isAbsolute(rel)) {
        return rel;
    }
    return params.containerPath;
}
function normalizePosixInput(value) {
    return value.replace(/\\/g, "/").trim();
}
