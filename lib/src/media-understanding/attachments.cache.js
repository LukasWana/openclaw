"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MediaAttachmentCache = void 0;
const node_fs_1 = require("node:fs");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const globals_js_1 = require("../globals.js");
const unhandled_rejections_js_1 = require("../infra/unhandled-rejections.js");
const fetch_js_1 = require("../media/fetch.js");
const inbound_path_policy_js_1 = require("../media/inbound-path-policy.js");
const local_roots_js_1 = require("../media/local-roots.js");
const mime_js_1 = require("../media/mime.js");
const temp_path_js_1 = require("../plugin-sdk/temp-path.js");
const attachments_normalize_js_1 = require("./attachments.normalize.js");
const errors_js_1 = require("./errors.js");
const shared_js_1 = require("./shared.js");
let defaultLocalPathRoots;
function getDefaultLocalPathRoots() {
    defaultLocalPathRoots ?? (defaultLocalPathRoots = (0, inbound_path_policy_js_1.mergeInboundPathRoots)((0, local_roots_js_1.getDefaultMediaLocalRoots)()));
    return defaultLocalPathRoots;
}
function resolveRequestUrl(input) {
    if (typeof input === "string") {
        return input;
    }
    if (input instanceof URL) {
        return input.toString();
    }
    return input.url;
}
class MediaAttachmentCache {
    constructor(attachments, options) {
        this.entries = new Map();
        this.attachments = attachments;
        this.localPathRoots =
            options?.includeDefaultLocalPathRoots === false
                ? (0, inbound_path_policy_js_1.mergeInboundPathRoots)(options.localPathRoots)
                : (0, inbound_path_policy_js_1.mergeInboundPathRoots)(options?.localPathRoots, getDefaultLocalPathRoots());
        for (const attachment of attachments) {
            this.entries.set(attachment.index, { attachment });
        }
    }
    async getBuffer(params) {
        const entry = await this.ensureEntry(params.attachmentIndex);
        const url = entry.attachment.url?.trim();
        if (entry.buffer) {
            if (entry.buffer.length > params.maxBytes) {
                throw new errors_js_1.MediaUnderstandingSkipError("maxBytes", `Attachment ${params.attachmentIndex + 1} exceeds maxBytes ${params.maxBytes}`);
            }
            return {
                buffer: entry.buffer,
                mime: entry.bufferMime,
                fileName: entry.bufferFileName ?? `media-${params.attachmentIndex + 1}`,
                size: entry.buffer.length,
            };
        }
        if (entry.resolvedPath) {
            try {
                const size = await this.ensureLocalStat(entry);
                if (entry.resolvedPath) {
                    if (size !== undefined && size > params.maxBytes) {
                        throw new errors_js_1.MediaUnderstandingSkipError("maxBytes", `Attachment ${params.attachmentIndex + 1} exceeds maxBytes ${params.maxBytes}`);
                    }
                    const { buffer, filePath } = await this.readLocalBuffer({
                        attachmentIndex: params.attachmentIndex,
                        filePath: entry.resolvedPath,
                        maxBytes: params.maxBytes,
                    });
                    entry.resolvedPath = filePath;
                    entry.buffer = buffer;
                    entry.bufferMime =
                        entry.bufferMime ??
                            entry.attachment.mime ??
                            (await (0, mime_js_1.detectMime)({
                                buffer,
                                filePath,
                            }));
                    entry.bufferFileName = node_path_1.default.basename(filePath) || `media-${params.attachmentIndex + 1}`;
                    return {
                        buffer,
                        mime: entry.bufferMime,
                        fileName: entry.bufferFileName,
                        size: buffer.length,
                    };
                }
            }
            catch (err) {
                if (!(err instanceof errors_js_1.MediaUnderstandingSkipError) ||
                    !url ||
                    (err.reason !== "blocked" && err.reason !== "empty")) {
                    throw err;
                }
            }
        }
        if (!url) {
            throw new errors_js_1.MediaUnderstandingSkipError("empty", `Attachment ${params.attachmentIndex + 1} has no path or URL.`);
        }
        try {
            const fetchImpl = (input, init) => (0, shared_js_1.fetchWithTimeout)(resolveRequestUrl(input), init ?? {}, params.timeoutMs, globalThis.fetch);
            const fetched = await (0, fetch_js_1.fetchRemoteMedia)({ url, fetchImpl, maxBytes: params.maxBytes });
            entry.buffer = fetched.buffer;
            entry.bufferMime =
                entry.attachment.mime ??
                    fetched.contentType ??
                    (await (0, mime_js_1.detectMime)({
                        buffer: fetched.buffer,
                        filePath: fetched.fileName ?? url,
                    }));
            entry.bufferFileName = fetched.fileName ?? `media-${params.attachmentIndex + 1}`;
            return {
                buffer: fetched.buffer,
                mime: entry.bufferMime,
                fileName: entry.bufferFileName,
                size: fetched.buffer.length,
            };
        }
        catch (err) {
            if (err instanceof fetch_js_1.MediaFetchError && err.code === "max_bytes") {
                throw new errors_js_1.MediaUnderstandingSkipError("maxBytes", `Attachment ${params.attachmentIndex + 1} exceeds maxBytes ${params.maxBytes}`);
            }
            if ((0, unhandled_rejections_js_1.isAbortError)(err)) {
                throw new errors_js_1.MediaUnderstandingSkipError("timeout", `Attachment ${params.attachmentIndex + 1} timed out while fetching.`);
            }
            throw err;
        }
    }
    async getPath(params) {
        const entry = await this.ensureEntry(params.attachmentIndex);
        if (entry.resolvedPath) {
            if (params.maxBytes) {
                try {
                    const size = await this.ensureLocalStat(entry);
                    if (entry.resolvedPath) {
                        if (size !== undefined && size > params.maxBytes) {
                            throw new errors_js_1.MediaUnderstandingSkipError("maxBytes", `Attachment ${params.attachmentIndex + 1} exceeds maxBytes ${params.maxBytes}`);
                        }
                    }
                }
                catch (err) {
                    if (!(err instanceof errors_js_1.MediaUnderstandingSkipError) ||
                        (err.reason !== "blocked" && err.reason !== "empty")) {
                        throw err;
                    }
                }
            }
            if (entry.resolvedPath) {
                return { path: entry.resolvedPath };
            }
        }
        if (entry.tempPath) {
            if (params.maxBytes && entry.buffer && entry.buffer.length > params.maxBytes) {
                throw new errors_js_1.MediaUnderstandingSkipError("maxBytes", `Attachment ${params.attachmentIndex + 1} exceeds maxBytes ${params.maxBytes}`);
            }
            return { path: entry.tempPath, cleanup: entry.tempCleanup };
        }
        const maxBytes = params.maxBytes ?? Number.POSITIVE_INFINITY;
        const bufferResult = await this.getBuffer({
            attachmentIndex: params.attachmentIndex,
            maxBytes,
            timeoutMs: params.timeoutMs,
        });
        const extension = node_path_1.default.extname(bufferResult.fileName || "") || "";
        const tmpPath = (0, temp_path_js_1.buildRandomTempFilePath)({
            prefix: "openclaw-media",
            extension,
        });
        await promises_1.default.writeFile(tmpPath, bufferResult.buffer);
        entry.tempPath = tmpPath;
        entry.tempCleanup = async () => {
            await promises_1.default.unlink(tmpPath).catch(() => { });
        };
        return { path: tmpPath, cleanup: entry.tempCleanup };
    }
    async cleanup() {
        const cleanups = [];
        for (const entry of this.entries.values()) {
            if (entry.tempCleanup) {
                cleanups.push(entry.tempCleanup());
                entry.tempCleanup = undefined;
            }
        }
        await Promise.all(cleanups);
    }
    async ensureEntry(attachmentIndex) {
        const existing = this.entries.get(attachmentIndex);
        if (existing) {
            if (!existing.resolvedPath) {
                existing.resolvedPath = this.resolveLocalPath(existing.attachment);
            }
            return existing;
        }
        const attachment = this.attachments.find((item) => item.index === attachmentIndex) ?? {
            index: attachmentIndex,
        };
        const entry = {
            attachment,
            resolvedPath: this.resolveLocalPath(attachment),
        };
        this.entries.set(attachmentIndex, entry);
        return entry;
    }
    resolveLocalPath(attachment) {
        const rawPath = (0, attachments_normalize_js_1.normalizeAttachmentPath)(attachment.path);
        if (!rawPath) {
            return undefined;
        }
        return node_path_1.default.isAbsolute(rawPath) ? rawPath : node_path_1.default.resolve(rawPath);
    }
    async ensureLocalStat(entry) {
        if (!entry.resolvedPath) {
            return undefined;
        }
        if (!(0, inbound_path_policy_js_1.isInboundPathAllowed)({ filePath: entry.resolvedPath, roots: this.localPathRoots })) {
            entry.resolvedPath = undefined;
            if ((0, globals_js_1.shouldLogVerbose)()) {
                (0, globals_js_1.logVerbose)(`Blocked attachment path outside allowed roots: ${entry.attachment.path ?? entry.attachment.url ?? "(unknown)"}`);
            }
            throw new errors_js_1.MediaUnderstandingSkipError("blocked", `Attachment ${entry.attachment.index + 1} path is outside allowed roots.`);
        }
        if (entry.statSize !== undefined) {
            return entry.statSize;
        }
        try {
            const currentPath = entry.resolvedPath;
            const stat = await promises_1.default.stat(currentPath);
            if (!stat.isFile()) {
                entry.resolvedPath = undefined;
                throw new errors_js_1.MediaUnderstandingSkipError("empty", `Attachment ${entry.attachment.index + 1} path is not a regular file.`);
            }
            const canonicalPath = await this.resolveCanonicalLocalPath(currentPath);
            if (!canonicalPath) {
                entry.resolvedPath = undefined;
                throw new errors_js_1.MediaUnderstandingSkipError("blocked", `Attachment ${entry.attachment.index + 1} could not be canonicalized.`);
            }
            const canonicalRoots = await this.getCanonicalLocalPathRoots();
            if (!(0, inbound_path_policy_js_1.isInboundPathAllowed)({ filePath: canonicalPath, roots: canonicalRoots })) {
                entry.resolvedPath = undefined;
                if ((0, globals_js_1.shouldLogVerbose)()) {
                    (0, globals_js_1.logVerbose)(`Blocked canonicalized attachment path outside allowed roots: ${canonicalPath}`);
                }
                throw new errors_js_1.MediaUnderstandingSkipError("blocked", `Attachment ${entry.attachment.index + 1} path is outside allowed roots.`);
            }
            entry.resolvedPath = canonicalPath;
            entry.statSize = stat.size;
            return stat.size;
        }
        catch (err) {
            if (err instanceof errors_js_1.MediaUnderstandingSkipError) {
                throw err;
            }
            entry.resolvedPath = undefined;
            if ((0, globals_js_1.shouldLogVerbose)()) {
                (0, globals_js_1.logVerbose)(`Failed to read attachment ${entry.attachment.index + 1}: ${String(err)}`);
            }
            return undefined;
        }
    }
    async getCanonicalLocalPathRoots() {
        if (this.canonicalLocalPathRoots) {
            return await this.canonicalLocalPathRoots;
        }
        this.canonicalLocalPathRoots = (async () => (0, inbound_path_policy_js_1.mergeInboundPathRoots)(this.localPathRoots, await Promise.all(this.localPathRoots.map(async (root) => {
            if (root.includes("*")) {
                return root;
            }
            return await promises_1.default.realpath(root).catch(() => root);
        }))))();
        return await this.canonicalLocalPathRoots;
    }
    async readLocalBuffer(params) {
        const flags = node_fs_1.constants.O_RDONLY | (process.platform === "win32" ? 0 : node_fs_1.constants.O_NOFOLLOW);
        const handle = await promises_1.default.open(params.filePath, flags);
        try {
            const stat = await handle.stat();
            if (!stat.isFile()) {
                throw new errors_js_1.MediaUnderstandingSkipError("empty", `Attachment ${params.attachmentIndex + 1} path is not a regular file.`);
            }
            const canonicalPath = await this.resolveCanonicalLocalPath(params.filePath);
            if (!canonicalPath) {
                throw new errors_js_1.MediaUnderstandingSkipError("blocked", `Attachment ${params.attachmentIndex + 1} could not be canonicalized.`);
            }
            const canonicalRoots = await this.getCanonicalLocalPathRoots();
            if (!(0, inbound_path_policy_js_1.isInboundPathAllowed)({ filePath: canonicalPath, roots: canonicalRoots })) {
                throw new errors_js_1.MediaUnderstandingSkipError("blocked", `Attachment ${params.attachmentIndex + 1} path is outside allowed roots.`);
            }
            const buffer = await handle.readFile();
            if (buffer.length > params.maxBytes) {
                throw new errors_js_1.MediaUnderstandingSkipError("maxBytes", `Attachment ${params.attachmentIndex + 1} exceeds maxBytes ${params.maxBytes}`);
            }
            return { buffer, filePath: canonicalPath };
        }
        finally {
            await handle.close().catch(() => { });
        }
    }
    async resolveCanonicalLocalPath(filePath) {
        try {
            return await promises_1.default.realpath(filePath);
        }
        catch (err) {
            if ((0, globals_js_1.shouldLogVerbose)()) {
                (0, globals_js_1.logVerbose)(`Blocked attachment path when canonicalization failed: ${filePath} (${String(err)})`);
            }
            return undefined;
        }
    }
}
exports.MediaAttachmentCache = MediaAttachmentCache;
