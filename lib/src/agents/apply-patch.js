"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApplyPatchTool = createApplyPatchTool;
exports.applyPatch = applyPatch;
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const typebox_1 = require("@sinclair/typebox");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const fs_safe_js_1 = require("../infra/fs-safe.js");
const path_alias_guards_js_1 = require("../infra/path-alias-guards.js");
const apply_patch_update_js_1 = require("./apply-patch-update.js");
const path_policy_js_1 = require("./path-policy.js");
const sandbox_paths_js_1 = require("./sandbox-paths.js");
const BEGIN_PATCH_MARKER = "*** Begin Patch";
const END_PATCH_MARKER = "*** End Patch";
const ADD_FILE_MARKER = "*** Add File: ";
const DELETE_FILE_MARKER = "*** Delete File: ";
const UPDATE_FILE_MARKER = "*** Update File: ";
const MOVE_TO_MARKER = "*** Move to: ";
const EOF_MARKER = "*** End of File";
const CHANGE_CONTEXT_MARKER = "@@ ";
const EMPTY_CHANGE_CONTEXT_MARKER = "@@";
const applyPatchSchema = typebox_1.Type.Object({
    input: typebox_1.Type.String({
        description: "Patch content using the *** Begin Patch/End Patch format.",
    }),
});
function createApplyPatchTool(options = {}) {
    const cwd = options.cwd ?? process.cwd();
    const sandbox = options.sandbox;
    const workspaceOnly = options.workspaceOnly !== false;
    return {
        name: "apply_patch",
        label: "apply_patch",
        description: "Apply a patch to one or more files using the apply_patch format. The input should include *** Begin Patch and *** End Patch markers.",
        parameters: applyPatchSchema,
        execute: async (_toolCallId, args, signal) => {
            const params = args;
            const input = typeof params.input === "string" ? params.input : "";
            if (!input.trim()) {
                throw new Error("Provide a patch input.");
            }
            if (signal?.aborted) {
                const err = new Error("Aborted");
                err.name = "AbortError";
                throw err;
            }
            const result = await applyPatch(input, {
                cwd,
                sandbox,
                workspaceOnly,
                signal,
            });
            return {
                content: [{ type: "text", text: result.text }],
                details: { summary: result.summary },
            };
        },
    };
}
async function applyPatch(input, options) {
    const parsed = parsePatchText(input);
    if (parsed.hunks.length === 0) {
        throw new Error("No files were modified.");
    }
    const summary = {
        added: [],
        modified: [],
        deleted: [],
    };
    const seen = {
        added: new Set(),
        modified: new Set(),
        deleted: new Set(),
    };
    const fileOps = resolvePatchFileOps(options);
    for (const hunk of parsed.hunks) {
        if (options.signal?.aborted) {
            const err = new Error("Aborted");
            err.name = "AbortError";
            throw err;
        }
        if (hunk.kind === "add") {
            const target = await resolvePatchPath(hunk.path, options);
            await ensureDir(target.resolved, fileOps);
            await fileOps.writeFile(target.resolved, hunk.contents);
            recordSummary(summary, seen, "added", target.display);
            continue;
        }
        if (hunk.kind === "delete") {
            const target = await resolvePatchPath(hunk.path, options, path_alias_guards_js_1.PATH_ALIAS_POLICIES.unlinkTarget);
            await fileOps.remove(target.resolved);
            recordSummary(summary, seen, "deleted", target.display);
            continue;
        }
        const target = await resolvePatchPath(hunk.path, options);
        const applied = await (0, apply_patch_update_js_1.applyUpdateHunk)(target.resolved, hunk.chunks, {
            readFile: (path) => fileOps.readFile(path),
        });
        if (hunk.movePath) {
            const moveTarget = await resolvePatchPath(hunk.movePath, options);
            await ensureDir(moveTarget.resolved, fileOps);
            await fileOps.writeFile(moveTarget.resolved, applied);
            await fileOps.remove(target.resolved);
            recordSummary(summary, seen, "modified", moveTarget.display);
        }
        else {
            await fileOps.writeFile(target.resolved, applied);
            recordSummary(summary, seen, "modified", target.display);
        }
    }
    return {
        summary,
        text: formatSummary(summary),
    };
}
function recordSummary(summary, seen, bucket, value) {
    if (seen[bucket].has(value)) {
        return;
    }
    seen[bucket].add(value);
    summary[bucket].push(value);
}
function formatSummary(summary) {
    const lines = ["Success. Updated the following files:"];
    for (const file of summary.added) {
        lines.push(`A ${file}`);
    }
    for (const file of summary.modified) {
        lines.push(`M ${file}`);
    }
    for (const file of summary.deleted) {
        lines.push(`D ${file}`);
    }
    return lines.join("\n");
}
function resolvePatchFileOps(options) {
    if (options.sandbox) {
        const { root, bridge } = options.sandbox;
        return {
            readFile: async (filePath) => {
                const buf = await bridge.readFile({ filePath, cwd: root });
                return buf.toString("utf8");
            },
            writeFile: (filePath, content) => bridge.writeFile({ filePath, cwd: root, data: content }),
            remove: (filePath) => bridge.remove({ filePath, cwd: root, force: false }),
            mkdirp: (dir) => bridge.mkdirp({ filePath: dir, cwd: root }),
        };
    }
    const workspaceOnly = options.workspaceOnly !== false;
    return {
        readFile: async (filePath) => {
            if (!workspaceOnly) {
                return await promises_1.default.readFile(filePath, "utf8");
            }
            const opened = await (0, boundary_file_read_js_1.openBoundaryFile)({
                absolutePath: filePath,
                rootPath: options.cwd,
                boundaryLabel: "workspace root",
            });
            assertBoundaryRead(opened, filePath);
            try {
                return node_fs_1.default.readFileSync(opened.fd, "utf8");
            }
            finally {
                node_fs_1.default.closeSync(opened.fd);
            }
        },
        writeFile: async (filePath, content) => {
            if (!workspaceOnly) {
                await promises_1.default.writeFile(filePath, content, "utf8");
                return;
            }
            const relative = (0, path_policy_js_1.toRelativeSandboxPath)(options.cwd, filePath);
            await (0, fs_safe_js_1.writeFileWithinRoot)({
                rootDir: options.cwd,
                relativePath: relative,
                data: content,
                encoding: "utf8",
            });
        },
        remove: async (filePath) => {
            if (!workspaceOnly) {
                await promises_1.default.rm(filePath);
                return;
            }
            const relative = (0, path_policy_js_1.toRelativeSandboxPath)(options.cwd, filePath);
            await (0, fs_safe_js_1.removePathWithinRoot)({
                rootDir: options.cwd,
                relativePath: relative,
            });
        },
        mkdirp: async (dir) => {
            if (!workspaceOnly) {
                await promises_1.default.mkdir(dir, { recursive: true });
                return;
            }
            const relative = (0, path_policy_js_1.toRelativeSandboxPath)(options.cwd, dir, { allowRoot: true });
            await (0, fs_safe_js_1.mkdirPathWithinRoot)({
                rootDir: options.cwd,
                relativePath: relative,
                allowRoot: true,
            });
        },
    };
}
async function ensureDir(filePath, ops) {
    const parent = node_path_1.default.dirname(filePath);
    if (!parent || parent === ".") {
        return;
    }
    await ops.mkdirp(parent);
}
async function resolvePatchPath(filePath, options, aliasPolicy = path_alias_guards_js_1.PATH_ALIAS_POLICIES.strict) {
    if (options.sandbox) {
        const resolved = options.sandbox.bridge.resolvePath({
            filePath,
            cwd: options.cwd,
        });
        if (options.workspaceOnly !== false && resolved.hostPath) {
            await (0, sandbox_paths_js_1.assertSandboxPath)({
                filePath: resolved.hostPath,
                cwd: options.cwd,
                root: options.cwd,
                allowFinalSymlinkForUnlink: aliasPolicy.allowFinalSymlinkForUnlink,
                allowFinalHardlinkForUnlink: aliasPolicy.allowFinalHardlinkForUnlink,
            });
        }
        return {
            resolved: resolved.hostPath ?? resolved.containerPath,
            display: resolved.relativePath || resolved.containerPath,
        };
    }
    const workspaceOnly = options.workspaceOnly !== false;
    const resolved = workspaceOnly
        ? (await (0, sandbox_paths_js_1.assertSandboxPath)({
            filePath,
            cwd: options.cwd,
            root: options.cwd,
            allowFinalSymlinkForUnlink: aliasPolicy.allowFinalSymlinkForUnlink,
            allowFinalHardlinkForUnlink: aliasPolicy.allowFinalHardlinkForUnlink,
        })).resolved
        : (0, path_policy_js_1.resolvePathFromInput)(filePath, options.cwd);
    return {
        resolved,
        display: toDisplayPath(resolved, options.cwd),
    };
}
function assertBoundaryRead(opened, targetPath) {
    if (opened.ok) {
        return;
    }
    const reason = opened.reason === "validation" ? "unsafe path" : "path not found";
    throw new Error(`Failed boundary read for ${targetPath} (${reason})`);
}
function toDisplayPath(resolved, cwd) {
    const relative = node_path_1.default.relative(cwd, resolved);
    if (!relative || relative === "") {
        return node_path_1.default.basename(resolved);
    }
    if (relative.startsWith("..") || node_path_1.default.isAbsolute(relative)) {
        return resolved;
    }
    return relative;
}
function parsePatchText(input) {
    const trimmed = input.trim();
    if (!trimmed) {
        throw new Error("Invalid patch: input is empty.");
    }
    const lines = trimmed.split(/\r?\n/);
    const validated = checkPatchBoundariesLenient(lines);
    const hunks = [];
    const lastLineIndex = validated.length - 1;
    let remaining = validated.slice(1, lastLineIndex);
    let lineNumber = 2;
    while (remaining.length > 0) {
        const { hunk, consumed } = parseOneHunk(remaining, lineNumber);
        hunks.push(hunk);
        lineNumber += consumed;
        remaining = remaining.slice(consumed);
    }
    return { hunks, patch: validated.join("\n") };
}
function checkPatchBoundariesLenient(lines) {
    const strictError = checkPatchBoundariesStrict(lines);
    if (!strictError) {
        return lines;
    }
    if (lines.length < 4) {
        throw new Error(strictError);
    }
    const first = lines[0];
    const last = lines[lines.length - 1];
    if ((first === "<<EOF" || first === "<<'EOF'" || first === '<<"EOF"') && last.endsWith("EOF")) {
        const inner = lines.slice(1, lines.length - 1);
        const innerError = checkPatchBoundariesStrict(inner);
        if (!innerError) {
            return inner;
        }
        throw new Error(innerError);
    }
    throw new Error(strictError);
}
function checkPatchBoundariesStrict(lines) {
    const firstLine = lines[0]?.trim();
    const lastLine = lines[lines.length - 1]?.trim();
    if (firstLine === BEGIN_PATCH_MARKER && lastLine === END_PATCH_MARKER) {
        return null;
    }
    if (firstLine !== BEGIN_PATCH_MARKER) {
        return "The first line of the patch must be '*** Begin Patch'";
    }
    return "The last line of the patch must be '*** End Patch'";
}
function parseOneHunk(lines, lineNumber) {
    if (lines.length === 0) {
        throw new Error(`Invalid patch hunk at line ${lineNumber}: empty hunk`);
    }
    const firstLine = lines[0].trim();
    if (firstLine.startsWith(ADD_FILE_MARKER)) {
        const targetPath = firstLine.slice(ADD_FILE_MARKER.length);
        let contents = "";
        let consumed = 1;
        for (const addLine of lines.slice(1)) {
            if (addLine.startsWith("+")) {
                contents += `${addLine.slice(1)}\n`;
                consumed += 1;
            }
            else {
                break;
            }
        }
        return {
            hunk: { kind: "add", path: targetPath, contents },
            consumed,
        };
    }
    if (firstLine.startsWith(DELETE_FILE_MARKER)) {
        const targetPath = firstLine.slice(DELETE_FILE_MARKER.length);
        return {
            hunk: { kind: "delete", path: targetPath },
            consumed: 1,
        };
    }
    if (firstLine.startsWith(UPDATE_FILE_MARKER)) {
        const targetPath = firstLine.slice(UPDATE_FILE_MARKER.length);
        let remaining = lines.slice(1);
        let consumed = 1;
        let movePath;
        const moveCandidate = remaining[0]?.trim();
        if (moveCandidate?.startsWith(MOVE_TO_MARKER)) {
            movePath = moveCandidate.slice(MOVE_TO_MARKER.length);
            remaining = remaining.slice(1);
            consumed += 1;
        }
        const chunks = [];
        while (remaining.length > 0) {
            if (remaining[0].trim() === "") {
                remaining = remaining.slice(1);
                consumed += 1;
                continue;
            }
            if (remaining[0].startsWith("***")) {
                break;
            }
            const { chunk, consumed: chunkLines } = parseUpdateFileChunk(remaining, lineNumber + consumed, chunks.length === 0);
            chunks.push(chunk);
            remaining = remaining.slice(chunkLines);
            consumed += chunkLines;
        }
        if (chunks.length === 0) {
            throw new Error(`Invalid patch hunk at line ${lineNumber}: Update file hunk for path '${targetPath}' is empty`);
        }
        return {
            hunk: {
                kind: "update",
                path: targetPath,
                movePath,
                chunks,
            },
            consumed,
        };
    }
    throw new Error(`Invalid patch hunk at line ${lineNumber}: '${lines[0]}' is not a valid hunk header. Valid hunk headers: '*** Add File: {path}', '*** Delete File: {path}', '*** Update File: {path}'`);
}
function parseUpdateFileChunk(lines, lineNumber, allowMissingContext) {
    if (lines.length === 0) {
        throw new Error(`Invalid patch hunk at line ${lineNumber}: Update hunk does not contain any lines`);
    }
    let changeContext;
    let startIndex = 0;
    if (lines[0] === EMPTY_CHANGE_CONTEXT_MARKER) {
        startIndex = 1;
    }
    else if (lines[0].startsWith(CHANGE_CONTEXT_MARKER)) {
        changeContext = lines[0].slice(CHANGE_CONTEXT_MARKER.length);
        startIndex = 1;
    }
    else if (!allowMissingContext) {
        throw new Error(`Invalid patch hunk at line ${lineNumber}: Expected update hunk to start with a @@ context marker, got: '${lines[0]}'`);
    }
    if (startIndex >= lines.length) {
        throw new Error(`Invalid patch hunk at line ${lineNumber + 1}: Update hunk does not contain any lines`);
    }
    const chunk = {
        changeContext,
        oldLines: [],
        newLines: [],
        isEndOfFile: false,
    };
    let parsedLines = 0;
    for (const line of lines.slice(startIndex)) {
        if (line === EOF_MARKER) {
            if (parsedLines === 0) {
                throw new Error(`Invalid patch hunk at line ${lineNumber + 1}: Update hunk does not contain any lines`);
            }
            chunk.isEndOfFile = true;
            parsedLines += 1;
            break;
        }
        const marker = line[0];
        if (!marker) {
            chunk.oldLines.push("");
            chunk.newLines.push("");
            parsedLines += 1;
            continue;
        }
        if (marker === " ") {
            const content = line.slice(1);
            chunk.oldLines.push(content);
            chunk.newLines.push(content);
            parsedLines += 1;
            continue;
        }
        if (marker === "+") {
            chunk.newLines.push(line.slice(1));
            parsedLines += 1;
            continue;
        }
        if (marker === "-") {
            chunk.oldLines.push(line.slice(1));
            parsedLines += 1;
            continue;
        }
        if (parsedLines === 0) {
            throw new Error(`Invalid patch hunk at line ${lineNumber + 1}: Unexpected line found in update hunk: '${line}'. Every line should start with ' ' (context line), '+' (added line), or '-' (removed line)`);
        }
        break;
    }
    return { chunk, consumed: parsedLines + startIndex };
}
