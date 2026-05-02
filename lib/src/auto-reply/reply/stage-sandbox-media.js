"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.stageSandboxMedia = stageSandboxMedia;
const node_child_process_1 = require("node:child_process");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const sandbox_paths_js_1 = require("../../agents/sandbox-paths.js");
const sandbox_js_1 = require("../../agents/sandbox.js");
const globals_js_1 = require("../../globals.js");
const fs_safe_js_1 = require("../../infra/fs-safe.js");
const scp_host_js_1 = require("../../infra/scp-host.js");
const tmp_openclaw_dir_js_1 = require("../../infra/tmp-openclaw-dir.js");
const channel_inbound_roots_js_1 = require("../../media/channel-inbound-roots.js");
const inbound_path_policy_js_1 = require("../../media/inbound-path-policy.js");
const store_js_1 = require("../../media/store.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const STAGED_MEDIA_MAX_BYTES = store_js_1.MEDIA_MAX_BYTES;
async function stageSandboxMedia(params) {
    const { ctx, sessionCtx, cfg, sessionKey, workspaceDir } = params;
    const hasPathsArray = Array.isArray(ctx.MediaPaths) && ctx.MediaPaths.length > 0;
    const rawPaths = resolveRawPaths(ctx);
    if (rawPaths.length === 0 || !sessionKey) {
        return;
    }
    const sandbox = await (0, sandbox_js_1.ensureSandboxWorkspaceForSession)({
        config: cfg,
        sessionKey,
        workspaceDir,
    });
    // For remote attachments without sandbox, use ~/.openclaw/media (not agent workspace for privacy)
    const remoteMediaCacheDir = ctx.MediaRemoteHost
        ? node_path_1.default.join(utils_js_1.CONFIG_DIR, "media", "remote-cache", sessionKey)
        : null;
    const effectiveWorkspaceDir = sandbox?.workspaceDir ?? remoteMediaCacheDir;
    if (!effectiveWorkspaceDir) {
        return;
    }
    await promises_1.default.mkdir(effectiveWorkspaceDir, { recursive: true });
    const remoteAttachmentRoots = ctx.MediaRemoteHost
        ? ((0, channel_inbound_roots_js_1.resolveChannelRemoteInboundAttachmentRoots)({ cfg, ctx }) ?? [])
        : [];
    const usedNames = new Set();
    const staged = new Map(); // absolute source -> relative sandbox path
    for (const raw of rawPaths) {
        const source = resolveAbsolutePath(raw);
        if (!source || staged.has(source)) {
            continue;
        }
        const allowed = await isAllowedSourcePath({
            source,
            mediaRemoteHost: ctx.MediaRemoteHost,
            remoteAttachmentRoots,
        });
        if (!allowed) {
            continue;
        }
        const fileName = allocateStagedFileName(source, usedNames);
        if (!fileName) {
            continue;
        }
        const relativeDest = sandbox ? node_path_1.default.join("media", "inbound", fileName) : fileName;
        const dest = node_path_1.default.join(effectiveWorkspaceDir, relativeDest);
        try {
            if (ctx.MediaRemoteHost) {
                await stageRemoteFileIntoRoot({
                    remoteHost: ctx.MediaRemoteHost,
                    remotePath: source,
                    rootDir: effectiveWorkspaceDir,
                    relativeDestPath: relativeDest,
                    maxBytes: STAGED_MEDIA_MAX_BYTES,
                });
            }
            else {
                await stageLocalFileIntoRoot({
                    sourcePath: source,
                    rootDir: effectiveWorkspaceDir,
                    relativeDestPath: relativeDest,
                    maxBytes: STAGED_MEDIA_MAX_BYTES,
                });
            }
        }
        catch (err) {
            if (err instanceof fs_safe_js_1.SafeOpenError && err.code === "too-large") {
                (0, globals_js_1.logVerbose)(`Blocking inbound media staging above ${STAGED_MEDIA_MAX_BYTES} bytes: ${source}`);
            }
            else {
                (0, globals_js_1.logVerbose)(`Failed to stage inbound media path ${source}: ${String(err)}`);
            }
            continue;
        }
        // For sandbox use relative path, for remote cache use absolute path
        const stagedPath = sandbox ? node_path_1.default.posix.join("media", "inbound", fileName) : dest;
        staged.set(source, stagedPath);
    }
    rewriteStagedMediaPaths({
        ctx,
        sessionCtx,
        rawPaths,
        staged,
        hasPathsArray,
    });
}
async function stageLocalFileIntoRoot(params) {
    await (0, fs_safe_js_1.copyFileWithinRoot)({
        sourcePath: params.sourcePath,
        rootDir: params.rootDir,
        relativePath: params.relativeDestPath,
        maxBytes: params.maxBytes,
    });
}
async function stageRemoteFileIntoRoot(params) {
    const tmpRoot = (0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)();
    await promises_1.default.mkdir(tmpRoot, { recursive: true });
    const tmpDir = await promises_1.default.mkdtemp(node_path_1.default.join(tmpRoot, "stage-sandbox-media-"));
    const tmpPath = node_path_1.default.join(tmpDir, "download");
    try {
        await scpFile(params.remoteHost, params.remotePath, tmpPath);
        await stageLocalFileIntoRoot({
            sourcePath: tmpPath,
            rootDir: params.rootDir,
            relativeDestPath: params.relativeDestPath,
            maxBytes: params.maxBytes,
        });
    }
    finally {
        await promises_1.default.rm(tmpDir, { recursive: true, force: true }).catch(() => { });
    }
}
function resolveRawPaths(ctx) {
    const pathsFromArray = Array.isArray(ctx.MediaPaths) ? ctx.MediaPaths : undefined;
    return pathsFromArray && pathsFromArray.length > 0
        ? pathsFromArray
        : (0, string_coerce_js_1.normalizeOptionalString)(ctx.MediaPath)
            ? [(0, string_coerce_js_1.normalizeOptionalString)(ctx.MediaPath)]
            : [];
}
function resolveAbsolutePath(value) {
    let resolved = value.trim();
    if (!resolved) {
        return null;
    }
    if (resolved.startsWith("file://")) {
        try {
            resolved = (0, node_url_1.fileURLToPath)(resolved);
        }
        catch {
            return null;
        }
    }
    if (!node_path_1.default.isAbsolute(resolved)) {
        return null;
    }
    return resolved;
}
async function isAllowedSourcePath(params) {
    if (params.mediaRemoteHost) {
        if (!(0, inbound_path_policy_js_1.isInboundPathAllowed)({
            filePath: params.source,
            roots: params.remoteAttachmentRoots,
        })) {
            (0, globals_js_1.logVerbose)(`Blocking remote media staging from disallowed attachment path: ${params.source}`);
            return false;
        }
        return true;
    }
    const mediaDir = (0, store_js_1.getMediaDir)();
    if (!(0, inbound_path_policy_js_1.isInboundPathAllowed)({
        filePath: params.source,
        roots: [mediaDir],
    })) {
        (0, globals_js_1.logVerbose)(`Blocking attempt to stage media from outside media directory: ${params.source}`);
        return false;
    }
    try {
        await (0, sandbox_paths_js_1.assertSandboxPath)({
            filePath: params.source,
            cwd: mediaDir,
            root: mediaDir,
        });
        return true;
    }
    catch {
        (0, globals_js_1.logVerbose)(`Blocking attempt to stage media from outside media directory: ${params.source}`);
        return false;
    }
}
function allocateStagedFileName(source, usedNames) {
    const baseName = node_path_1.default.basename(source);
    if (!baseName) {
        return null;
    }
    const parsed = node_path_1.default.parse(baseName);
    let fileName = baseName;
    let suffix = 1;
    while (usedNames.has(fileName)) {
        fileName = `${parsed.name}-${suffix}${parsed.ext}`;
        suffix += 1;
    }
    usedNames.add(fileName);
    return fileName;
}
function rewriteStagedMediaPaths(params) {
    const rewriteIfStaged = (value) => {
        const raw = (0, string_coerce_js_1.normalizeOptionalString)(value);
        if (!raw) {
            return value;
        }
        const abs = resolveAbsolutePath(raw);
        if (!abs) {
            return value;
        }
        const mapped = params.staged.get(abs);
        return mapped ?? value;
    };
    const nextMediaPaths = params.hasPathsArray
        ? params.rawPaths.map((p) => rewriteIfStaged(p) ?? p)
        : undefined;
    if (nextMediaPaths) {
        params.ctx.MediaPaths = nextMediaPaths;
        params.sessionCtx.MediaPaths = nextMediaPaths;
        params.ctx.MediaPath = nextMediaPaths[0];
        params.sessionCtx.MediaPath = nextMediaPaths[0];
    }
    else {
        const rewritten = rewriteIfStaged(params.ctx.MediaPath);
        if (rewritten && rewritten !== params.ctx.MediaPath) {
            params.ctx.MediaPath = rewritten;
            params.sessionCtx.MediaPath = rewritten;
        }
    }
    if (Array.isArray(params.ctx.MediaUrls) && params.ctx.MediaUrls.length > 0) {
        const nextUrls = params.ctx.MediaUrls.map((u) => rewriteIfStaged(u) ?? u);
        params.ctx.MediaUrls = nextUrls;
        params.sessionCtx.MediaUrls = nextUrls;
    }
    const rewrittenUrl = rewriteIfStaged(params.ctx.MediaUrl);
    if (rewrittenUrl && rewrittenUrl !== params.ctx.MediaUrl) {
        params.ctx.MediaUrl = rewrittenUrl;
        params.sessionCtx.MediaUrl = rewrittenUrl;
    }
}
async function scpFile(remoteHost, remotePath, localPath) {
    const safeRemoteHost = (0, scp_host_js_1.normalizeScpRemoteHost)(remoteHost);
    if (!safeRemoteHost) {
        throw new Error("invalid remote host for SCP");
    }
    const safeRemotePath = (0, scp_host_js_1.normalizeScpRemotePath)(remotePath);
    if (!safeRemotePath) {
        throw new Error("invalid remote path for SCP");
    }
    return new Promise((resolve, reject) => {
        const child = (0, node_child_process_1.spawn)("/usr/bin/scp", [
            "-o",
            "BatchMode=yes",
            "-o",
            "StrictHostKeyChecking=yes",
            "--",
            `${safeRemoteHost}:${safeRemotePath}`,
            localPath,
        ], { stdio: ["ignore", "ignore", "pipe"] });
        let stderr = "";
        child.stderr?.setEncoding("utf8");
        child.stderr?.on("data", (chunk) => {
            stderr += chunk;
        });
        child.once("error", reject);
        child.once("exit", (code) => {
            if (code === 0) {
                resolve();
            }
            else {
                reject(new Error(`scp failed (${code}): ${stderr.trim()}`));
            }
        });
    });
}
