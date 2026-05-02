"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MediaFetchError = void 0;
exports.fetchRemoteMedia = fetchRemoteMedia;
const node_path_1 = __importDefault(require("node:path"));
const errors_js_1 = require("../infra/errors.js");
const fetch_guard_js_1 = require("../infra/net/fetch-guard.js");
const redact_js_1 = require("../logging/redact.js");
const mime_js_1 = require("./mime.js");
const read_response_with_limit_js_1 = require("./read-response-with-limit.js");
class MediaFetchError extends Error {
    constructor(code, message, options) {
        super(message, options);
        this.code = code;
        this.name = "MediaFetchError";
    }
}
exports.MediaFetchError = MediaFetchError;
function stripQuotes(value) {
    return value.replace(/^["']|["']$/g, "");
}
function parseContentDispositionFileName(header) {
    if (!header) {
        return undefined;
    }
    const starMatch = /filename\*\s*=\s*([^;]+)/i.exec(header);
    if (starMatch?.[1]) {
        const cleaned = stripQuotes(starMatch[1].trim());
        const encoded = cleaned.split("''").slice(1).join("''") || cleaned;
        try {
            return node_path_1.default.basename(decodeURIComponent(encoded));
        }
        catch {
            return node_path_1.default.basename(encoded);
        }
    }
    const match = /filename\s*=\s*([^;]+)/i.exec(header);
    if (match?.[1]) {
        return node_path_1.default.basename(stripQuotes(match[1].trim()));
    }
    return undefined;
}
async function readErrorBodySnippet(res, opts) {
    try {
        return await (0, read_response_with_limit_js_1.readResponseTextSnippet)(res, {
            maxBytes: 8 * 1024,
            maxChars: opts?.maxChars,
            chunkTimeoutMs: opts?.chunkTimeoutMs,
        });
    }
    catch {
        return undefined;
    }
}
function redactMediaUrl(url) {
    return (0, redact_js_1.redactSensitiveText)(url);
}
async function fetchRemoteMedia(options) {
    const { url, fetchImpl, requestInit, filePathHint, maxBytes, maxRedirects, readIdleTimeoutMs, ssrfPolicy, lookupFn, dispatcherAttempts, shouldRetryFetchError, trustExplicitProxyDns, } = options;
    const sourceUrl = redactMediaUrl(url);
    let res;
    let finalUrl = url;
    let release = null;
    const attempts = dispatcherAttempts && dispatcherAttempts.length > 0
        ? dispatcherAttempts
        : [{ dispatcherPolicy: undefined, lookupFn }];
    const runGuardedFetch = async (attempt) => await (0, fetch_guard_js_1.fetchWithSsrFGuard)((trustExplicitProxyDns && attempt.dispatcherPolicy?.mode === "explicit-proxy"
        ? fetch_guard_js_1.withTrustedExplicitProxyGuardedFetchMode
        : fetch_guard_js_1.withStrictGuardedFetchMode)({
        url,
        fetchImpl,
        init: requestInit,
        maxRedirects,
        policy: ssrfPolicy,
        lookupFn: attempt.lookupFn ?? lookupFn,
        dispatcherPolicy: attempt.dispatcherPolicy,
    }));
    try {
        let result;
        const attemptErrors = [];
        for (let i = 0; i < attempts.length; i += 1) {
            try {
                result = await runGuardedFetch(attempts[i]);
                break;
            }
            catch (err) {
                if (typeof shouldRetryFetchError !== "function" ||
                    !shouldRetryFetchError(err) ||
                    i === attempts.length - 1) {
                    if (attemptErrors.length > 0) {
                        const combined = new Error(`Primary fetch failed and fallback fetch also failed for ${sourceUrl}`, { cause: err });
                        combined.primaryError = attemptErrors[0];
                        combined.attemptErrors = [
                            ...attemptErrors,
                            err,
                        ];
                        throw combined;
                    }
                    throw err;
                }
                attemptErrors.push(err);
            }
        }
        res = result.response;
        finalUrl = result.finalUrl;
        release = result.release;
    }
    catch (err) {
        throw new MediaFetchError("fetch_failed", `Failed to fetch media from ${sourceUrl}: ${(0, errors_js_1.formatErrorMessage)(err)}`, {
            cause: err,
        });
    }
    try {
        if (!res.ok) {
            const statusText = res.statusText ? ` ${res.statusText}` : "";
            const redirected = finalUrl !== url ? ` (redirected to ${redactMediaUrl(finalUrl)})` : "";
            let detail = `HTTP ${res.status}${statusText}`;
            if (!res.body) {
                detail = `HTTP ${res.status}${statusText}; empty response body`;
            }
            else {
                const snippet = await readErrorBodySnippet(res, { chunkTimeoutMs: readIdleTimeoutMs });
                if (snippet) {
                    detail += `; body: ${snippet}`;
                }
            }
            throw new MediaFetchError("http_error", `Failed to fetch media from ${sourceUrl}${redirected}: ${(0, redact_js_1.redactSensitiveText)(detail)}`);
        }
        const contentLength = res.headers.get("content-length");
        if (maxBytes && contentLength) {
            const length = Number(contentLength);
            if (Number.isFinite(length) && length > maxBytes) {
                throw new MediaFetchError("max_bytes", `Failed to fetch media from ${sourceUrl}: content length ${length} exceeds maxBytes ${maxBytes}`);
            }
        }
        let buffer;
        try {
            buffer = maxBytes
                ? await (0, read_response_with_limit_js_1.readResponseWithLimit)(res, maxBytes, {
                    onOverflow: ({ maxBytes, res }) => new MediaFetchError("max_bytes", `Failed to fetch media from ${redactMediaUrl(res.url || url)}: payload exceeds maxBytes ${maxBytes}`),
                    chunkTimeoutMs: readIdleTimeoutMs,
                })
                : Buffer.from(await res.arrayBuffer());
        }
        catch (err) {
            if (err instanceof MediaFetchError) {
                throw err;
            }
            throw new MediaFetchError("fetch_failed", `Failed to fetch media from ${redactMediaUrl(res.url || url)}: ${(0, errors_js_1.formatErrorMessage)(err)}`, { cause: err });
        }
        let fileNameFromUrl;
        try {
            const parsed = new URL(finalUrl);
            const base = node_path_1.default.basename(parsed.pathname);
            fileNameFromUrl = base || undefined;
        }
        catch {
            // ignore parse errors; leave undefined
        }
        const headerFileName = parseContentDispositionFileName(res.headers.get("content-disposition"));
        let fileName = headerFileName || fileNameFromUrl || (filePathHint ? node_path_1.default.basename(filePathHint) : undefined);
        const filePathForMime = headerFileName && node_path_1.default.extname(headerFileName) ? headerFileName : (filePathHint ?? finalUrl);
        const contentType = await (0, mime_js_1.detectMime)({
            buffer,
            headerMime: res.headers.get("content-type"),
            filePath: filePathForMime,
        });
        if (fileName && !node_path_1.default.extname(fileName) && contentType) {
            const ext = (0, mime_js_1.extensionForMime)(contentType);
            if (ext) {
                fileName = `${fileName}${ext}`;
            }
        }
        return {
            buffer,
            contentType: contentType ?? undefined,
            fileName,
        };
    }
    finally {
        if (release) {
            await release();
        }
    }
}
