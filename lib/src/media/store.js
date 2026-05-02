"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SaveMediaSourceError = exports.MEDIA_MAX_BYTES = void 0;
exports.setMediaStoreNetworkDepsForTest = setMediaStoreNetworkDepsForTest;
exports.extractOriginalFilename = extractOriginalFilename;
exports.getMediaDir = getMediaDir;
exports.ensureMediaDir = ensureMediaDir;
exports.cleanOldMedia = cleanOldMedia;
exports.saveMediaSource = saveMediaSource;
exports.saveMediaBuffer = saveMediaBuffer;
exports.resolveMediaBufferPath = resolveMediaBufferPath;
exports.deleteMediaBuffer = deleteMediaBuffer;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = require("node:fs");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_http_1 = require("node:http");
const node_https_1 = require("node:https");
const node_path_1 = __importDefault(require("node:path"));
const promises_2 = require("node:stream/promises");
const redirect_headers_js_1 = require("../infra/net/redirect-headers.js");
const ssrf_js_1 = require("../infra/net/ssrf.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const mime_js_1 = require("./mime.js");
const store_runtime_js_1 = require("./store.runtime.js");
const resolveMediaDir = () => node_path_1.default.join((0, utils_js_1.resolveConfigDir)(), "media");
exports.MEDIA_MAX_BYTES = 5 * 1024 * 1024; // 5MB default
const MAX_BYTES = exports.MEDIA_MAX_BYTES;
const DEFAULT_TTL_MS = 2 * 60 * 1000; // 2 minutes
// Files are intentionally readable by non-owner UIDs so Docker sandbox containers can access
// inbound media. The containing state/media directories remain 0o700, which is the trust boundary.
const MEDIA_FILE_MODE = 0o644;
const defaultHttpRequestImpl = node_http_1.request;
const defaultHttpsRequestImpl = node_https_1.request;
const defaultResolvePinnedHostnameImpl = ssrf_js_1.resolvePinnedHostname;
function formatMediaLimitMb(maxBytes) {
    return `${(maxBytes / (1024 * 1024)).toFixed(0)}MB`;
}
let httpRequestImpl = defaultHttpRequestImpl;
let httpsRequestImpl = defaultHttpsRequestImpl;
let resolvePinnedHostnameImpl = defaultResolvePinnedHostnameImpl;
function setMediaStoreNetworkDepsForTest(deps) {
    httpRequestImpl = deps?.httpRequest ?? defaultHttpRequestImpl;
    httpsRequestImpl = deps?.httpsRequest ?? defaultHttpsRequestImpl;
    resolvePinnedHostnameImpl = deps?.resolvePinnedHostname ?? defaultResolvePinnedHostnameImpl;
}
/**
 * Sanitize a filename for cross-platform safety.
 * Removes chars unsafe on Windows/SharePoint/all platforms.
 * Keeps: alphanumeric, dots, hyphens, underscores, Unicode letters/numbers.
 */
function sanitizeFilename(name) {
    const trimmed = name.trim();
    if (!trimmed) {
        return "";
    }
    const sanitized = trimmed.replace(/[^\p{L}\p{N}._-]+/gu, "_");
    // Collapse multiple underscores, trim leading/trailing, limit length
    return sanitized.replace(/_+/g, "_").replace(/^_|_$/g, "").slice(0, 60);
}
/**
 * Extract original filename from path if it matches the embedded format.
 * Pattern: {original}---{uuid}.{ext} → returns "{original}.{ext}"
 * Falls back to basename if no pattern match, or "file.bin" if empty.
 */
function extractOriginalFilename(filePath) {
    const basename = node_path_1.default.basename(filePath);
    if (!basename) {
        return "file.bin";
    } // Fallback for empty input
    const ext = node_path_1.default.extname(basename);
    const nameWithoutExt = node_path_1.default.basename(basename, ext);
    // Check for ---{uuid} pattern (36 chars: 8-4-4-4-12 with hyphens)
    const match = nameWithoutExt.match(/^(.+)---[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i);
    if (match?.[1]) {
        return `${match[1]}${ext}`;
    }
    return basename; // Fallback: use as-is
}
function getMediaDir() {
    return resolveMediaDir();
}
async function ensureMediaDir() {
    const mediaDir = resolveMediaDir();
    await promises_1.default.mkdir(mediaDir, { recursive: true, mode: 0o700 });
    return mediaDir;
}
function isMissingPathError(err) {
    return err instanceof Error && "code" in err && err.code === "ENOENT";
}
async function retryAfterRecreatingDir(dir, run) {
    try {
        return await run();
    }
    catch (err) {
        if (!isMissingPathError(err)) {
            throw err;
        }
        // Recursive cleanup can prune an empty directory between mkdir and the later
        // file open/write. Recreate once and retry the media write path.
        await promises_1.default.mkdir(dir, { recursive: true, mode: 0o700 });
        return await run();
    }
}
async function cleanOldMedia(ttlMs = DEFAULT_TTL_MS, options = {}) {
    const mediaDir = await ensureMediaDir();
    const now = Date.now();
    const recursive = options.recursive ?? false;
    const pruneEmptyDirs = recursive && (options.pruneEmptyDirs ?? false);
    const removeExpiredFilesInDir = async (dir) => {
        const dirEntries = await promises_1.default.readdir(dir).catch(() => null);
        if (!dirEntries) {
            return false;
        }
        for (const entry of dirEntries) {
            const fullPath = node_path_1.default.join(dir, entry);
            const stat = await promises_1.default.lstat(fullPath).catch(() => null);
            if (!stat || stat.isSymbolicLink()) {
                continue;
            }
            if (stat.isDirectory()) {
                if (recursive) {
                    const childIsEmpty = await removeExpiredFilesInDir(fullPath);
                    if (childIsEmpty) {
                        await promises_1.default.rmdir(fullPath).catch(() => { });
                    }
                }
                continue;
            }
            if (!stat.isFile()) {
                continue;
            }
            if (now - stat.mtimeMs > ttlMs) {
                await promises_1.default.rm(fullPath, { force: true }).catch(() => { });
            }
        }
        if (!pruneEmptyDirs) {
            return false;
        }
        const remainingEntries = await promises_1.default.readdir(dir).catch(() => null);
        return remainingEntries !== null && remainingEntries.length === 0;
    };
    const entries = await promises_1.default.readdir(mediaDir).catch(() => []);
    for (const file of entries) {
        const full = node_path_1.default.join(mediaDir, file);
        const stat = await promises_1.default.lstat(full).catch(() => null);
        if (!stat || stat.isSymbolicLink()) {
            continue;
        }
        if (stat.isDirectory()) {
            const dirIsEmpty = await removeExpiredFilesInDir(full);
            if (dirIsEmpty) {
                await promises_1.default.rmdir(full).catch(() => { });
            }
            continue;
        }
        if (stat.isFile() && now - stat.mtimeMs > ttlMs) {
            await promises_1.default.rm(full, { force: true }).catch(() => { });
        }
    }
}
function looksLikeUrl(src) {
    return /^https?:\/\//i.test(src);
}
/**
 * Download media to disk while capturing the first few KB for mime sniffing.
 */
async function downloadToFile(url, dest, headers, maxRedirects = 5, maxBytes = MAX_BYTES) {
    return await new Promise((resolve, reject) => {
        let parsedUrl;
        try {
            parsedUrl = new URL(url);
        }
        catch {
            reject(new Error("Invalid URL"));
            return;
        }
        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
            reject(new Error(`Invalid URL protocol: ${parsedUrl.protocol}. Only HTTP/HTTPS allowed.`));
            return;
        }
        const requestImpl = parsedUrl.protocol === "https:" ? httpsRequestImpl : httpRequestImpl;
        resolvePinnedHostnameImpl(parsedUrl.hostname)
            .then((pinned) => {
            const req = requestImpl(parsedUrl, { headers, lookup: pinned.lookup }, (res) => {
                if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400) {
                    const location = res.headers.location;
                    if (!location || maxRedirects <= 0) {
                        reject(new Error(`Redirect loop or missing Location header`));
                        return;
                    }
                    const redirectUrl = new URL(location, url).href;
                    const redirectHeaders = new URL(redirectUrl).origin === parsedUrl.origin
                        ? headers
                        : (0, redirect_headers_js_1.retainSafeHeadersForCrossOriginRedirect)(headers);
                    resolve(downloadToFile(redirectUrl, dest, redirectHeaders, maxRedirects - 1, maxBytes));
                    return;
                }
                if (!res.statusCode || res.statusCode >= 400) {
                    reject(new Error(`HTTP ${res.statusCode ?? "?"} downloading media`));
                    return;
                }
                let total = 0;
                const sniffChunks = [];
                let sniffLen = 0;
                const out = (0, node_fs_1.createWriteStream)(dest, { mode: MEDIA_FILE_MODE });
                res.on("data", (chunk) => {
                    total += chunk.length;
                    if (sniffLen < 16384) {
                        sniffChunks.push(chunk);
                        sniffLen += chunk.length;
                    }
                    if (total > maxBytes) {
                        req.destroy(new Error(`Media exceeds ${formatMediaLimitMb(maxBytes)} limit`));
                    }
                });
                (0, promises_2.pipeline)(res, out)
                    .then(() => {
                    const sniffBuffer = Buffer.concat(sniffChunks, Math.min(sniffLen, 16384));
                    const rawHeader = res.headers["content-type"];
                    const headerMime = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
                    resolve({
                        headerMime,
                        sniffBuffer,
                        size: total,
                    });
                })
                    .catch(async (err) => {
                    await promises_1.default.rm(dest, { force: true }).catch(() => { });
                    reject(err);
                });
            });
            req.on("error", reject);
            req.end();
        })
            .catch(reject);
    });
}
function buildSavedMediaId(params) {
    if (!params.originalFilename) {
        return params.ext ? `${params.baseId}${params.ext}` : params.baseId;
    }
    const base = node_path_1.default.parse(params.originalFilename).name;
    const sanitized = sanitizeFilename(base);
    return sanitized
        ? `${sanitized}---${params.baseId}${params.ext}`
        : `${params.baseId}${params.ext}`;
}
function buildSavedMediaResult(params) {
    return {
        id: params.id,
        path: node_path_1.default.join(params.dir, params.id),
        size: params.size,
        contentType: params.contentType,
    };
}
async function writeSavedMediaBuffer(params) {
    const dest = node_path_1.default.join(params.dir, params.id);
    await retryAfterRecreatingDir(params.dir, () => promises_1.default.writeFile(dest, params.buffer, { mode: MEDIA_FILE_MODE }));
    return dest;
}
class SaveMediaSourceError extends Error {
    constructor(code, message, options) {
        super(message, options);
        this.code = code;
        this.name = "SaveMediaSourceError";
    }
}
exports.SaveMediaSourceError = SaveMediaSourceError;
function toSaveMediaSourceError(err, maxBytes = MAX_BYTES) {
    switch (err.code) {
        case "symlink":
            return new SaveMediaSourceError("invalid-path", "Media path must not be a symlink", {
                cause: err,
            });
        case "not-file":
            return new SaveMediaSourceError("not-file", "Media path is not a file", { cause: err });
        case "path-mismatch":
            return new SaveMediaSourceError("path-mismatch", "Media path changed during read", {
                cause: err,
            });
        case "too-large":
            return new SaveMediaSourceError("too-large", `Media exceeds ${formatMediaLimitMb(maxBytes)} limit`, { cause: err });
        case "not-found":
            return new SaveMediaSourceError("not-found", "Media path does not exist", { cause: err });
        case "outside-workspace":
            return new SaveMediaSourceError("invalid-path", "Media path is outside workspace root", {
                cause: err,
            });
        case "invalid-path":
        default:
            return new SaveMediaSourceError("invalid-path", "Media path is not safe to read", {
                cause: err,
            });
    }
}
async function saveMediaSource(source, headers, subdir = "", maxBytes = MAX_BYTES) {
    const baseDir = resolveMediaDir();
    const dir = subdir ? node_path_1.default.join(baseDir, subdir) : baseDir;
    await promises_1.default.mkdir(dir, { recursive: true, mode: 0o700 });
    await cleanOldMedia(DEFAULT_TTL_MS, { recursive: false });
    const baseId = node_crypto_1.default.randomUUID();
    if (looksLikeUrl(source)) {
        const tempDest = node_path_1.default.join(dir, `${baseId}.tmp`);
        const { headerMime, sniffBuffer, size } = await retryAfterRecreatingDir(dir, () => downloadToFile(source, tempDest, headers, 5, maxBytes));
        const mime = await (0, mime_js_1.detectMime)({
            buffer: sniffBuffer,
            headerMime,
            filePath: source,
        });
        const ext = (0, mime_js_1.extensionForMime)(mime) ?? node_path_1.default.extname(new URL(source).pathname);
        const id = buildSavedMediaId({ baseId, ext });
        const finalDest = node_path_1.default.join(dir, id);
        await promises_1.default.rename(tempDest, finalDest);
        return buildSavedMediaResult({ dir, id, size, contentType: mime });
    }
    try {
        const { buffer, stat } = await (0, store_runtime_js_1.readLocalFileSafely)({ filePath: source, maxBytes });
        const mime = await (0, mime_js_1.detectMime)({ buffer, filePath: source });
        const ext = (0, mime_js_1.extensionForMime)(mime) ?? node_path_1.default.extname(source);
        const id = buildSavedMediaId({ baseId, ext });
        await writeSavedMediaBuffer({ dir, id, buffer });
        return buildSavedMediaResult({ dir, id, size: stat.size, contentType: mime });
    }
    catch (err) {
        if ((0, store_runtime_js_1.isSafeOpenError)(err)) {
            throw toSaveMediaSourceError(err, maxBytes);
        }
        throw err;
    }
}
async function saveMediaBuffer(buffer, contentType, subdir = "inbound", maxBytes = MAX_BYTES, originalFilename) {
    if (buffer.byteLength > maxBytes) {
        throw new Error(`Media exceeds ${formatMediaLimitMb(maxBytes)} limit`);
    }
    const dir = node_path_1.default.join(resolveMediaDir(), subdir);
    await promises_1.default.mkdir(dir, { recursive: true, mode: 0o700 });
    const uuid = node_crypto_1.default.randomUUID();
    const headerExt = (0, mime_js_1.extensionForMime)((0, string_coerce_js_1.normalizeOptionalString)(contentType?.split(";")[0]));
    const mime = await (0, mime_js_1.detectMime)({ buffer, headerMime: contentType });
    const ext = headerExt ?? (0, mime_js_1.extensionForMime)(mime) ?? "";
    const id = buildSavedMediaId({ baseId: uuid, ext, originalFilename });
    await writeSavedMediaBuffer({ dir, id, buffer });
    return buildSavedMediaResult({ dir, id, size: buffer.byteLength, contentType: mime });
}
/**
 * Resolves a media ID saved by saveMediaBuffer to its absolute physical path.
 *
 * This is the read-side counterpart to saveMediaBuffer and is used by the
 * agent runner to hydrate opaque `media://inbound/<id>` URIs written by the
 * Gateway's claim-check offload path.
 *
 * Security:
 * - Rejects IDs containing path separators, "..", or null bytes to prevent
 *   directory traversal and path injection outside the resolved subdir.
 * - Verifies the resolved path is a regular file (not a symlink or directory)
 *   before returning it, matching the write-side MEDIA_FILE_MODE policy.
 *
 * @param id      The media ID as returned by SavedMedia.id (may include
 *                extension and original-filename prefix,
 *                e.g. "photo---<uuid>.png" or "图片---<uuid>.png").
 * @param subdir  The subdirectory the file was saved into (default "inbound").
 * @returns       Absolute path to the file on disk.
 * @throws        If the ID is unsafe, the file does not exist, or is not a
 *                regular file.
 */
async function resolveMediaBufferPath(id, subdir = "inbound") {
    // Guard against path traversal and null-byte injection.
    //
    // - Separator checks: reject any ID containing "/" or "\" (covers all
    //   relative traversal sequences such as "../foo" or "..\\foo").
    // - Exact ".." check: reject the bare traversal operator in case a caller
    //   strips separators but keeps the dots.
    // - Null-byte check: reject "\0" which can truncate paths on some platforms
    //   and cause the OS to open a different file than intended.
    //
    // We allow consecutive dots in legitimate filenames (e.g. "report..draft.png"),
    // so we only reject the exact two-character string "..".
    //
    // JSON.stringify is used in the error message so that control characters
    // (including \0) are rendered visibly in logs rather than silently dropped.
    if (!id || id.includes("/") || id.includes("\\") || id.includes("\0") || id === "..") {
        throw new Error(`resolveMediaBufferPath: unsafe media ID: ${JSON.stringify(id)}`);
    }
    const dir = node_path_1.default.join(resolveMediaDir(), subdir);
    const resolved = node_path_1.default.join(dir, id);
    // Double-check that path.join didn't escape the intended directory.
    // This should be unreachable after the separator check above, but be
    // explicit about the invariant.
    if (!resolved.startsWith(dir + node_path_1.default.sep) && resolved !== dir) {
        throw new Error(`resolveMediaBufferPath: path escapes media directory: ${JSON.stringify(id)}`);
    }
    // lstat (not stat) so we see symlinks rather than following them.
    const stat = await promises_1.default.lstat(resolved);
    if (stat.isSymbolicLink()) {
        throw new Error(`resolveMediaBufferPath: refusing to follow symlink for media ID: ${JSON.stringify(id)}`);
    }
    if (!stat.isFile()) {
        throw new Error(`resolveMediaBufferPath: media ID does not resolve to a file: ${JSON.stringify(id)}`);
    }
    return resolved;
}
/**
 * Deletes a file previously saved by saveMediaBuffer.
 *
 * This is used by parseMessageWithAttachments to clean up files that were
 * successfully offloaded earlier in the same request when a later attachment
 * fails validation and the entire parse is aborted, preventing orphaned files
 * from accumulating on disk ahead of the periodic TTL sweep.
 *
 * Uses resolveMediaBufferPath to apply the same path-safety guards as the
 * read path (separator checks, symlink rejection, etc.) before unlinking.
 *
 * Errors are intentionally not suppressed — callers that want best-effort
 * cleanup should catch and discard exceptions themselves (e.g. via
 * Promise.allSettled).
 *
 * @param id     The media ID as returned by SavedMedia.id.
 * @param subdir The subdirectory the file was saved into (default "inbound").
 */
async function deleteMediaBuffer(id, subdir = "inbound") {
    const physicalPath = await resolveMediaBufferPath(id, subdir);
    await promises_1.default.unlink(physicalPath);
}
