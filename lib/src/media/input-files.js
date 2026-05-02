"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_INPUT_PDF_MIN_TEXT_CHARS = exports.DEFAULT_INPUT_PDF_MAX_PIXELS = exports.DEFAULT_INPUT_PDF_MAX_PAGES = exports.DEFAULT_INPUT_TIMEOUT_MS = exports.DEFAULT_INPUT_MAX_REDIRECTS = exports.DEFAULT_INPUT_FILE_MAX_CHARS = exports.DEFAULT_INPUT_FILE_MAX_BYTES = exports.DEFAULT_INPUT_IMAGE_MAX_BYTES = exports.DEFAULT_INPUT_FILE_MIMES = exports.DEFAULT_INPUT_IMAGE_MIMES = void 0;
exports.normalizeMimeType = normalizeMimeType;
exports.parseContentType = parseContentType;
exports.normalizeMimeList = normalizeMimeList;
exports.resolveInputFileLimits = resolveInputFileLimits;
exports.fetchWithGuard = fetchWithGuard;
exports.extractImageContentFromSource = extractImageContentFromSource;
exports.extractFileContentFromSource = extractFileContentFromSource;
const fetch_guard_js_1 = require("../infra/net/fetch-guard.js");
const logger_js_1 = require("../logger.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const base64_js_1 = require("./base64.js");
const image_ops_js_1 = require("./image-ops.js");
const mime_js_1 = require("./mime.js");
const pdf_extract_js_1 = require("./pdf-extract.js");
const read_response_with_limit_js_1 = require("./read-response-with-limit.js");
exports.DEFAULT_INPUT_IMAGE_MIMES = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "image/heic",
    "image/heif",
];
exports.DEFAULT_INPUT_FILE_MIMES = [
    "text/plain",
    "text/markdown",
    "text/html",
    "text/csv",
    "application/json",
    "application/pdf",
];
exports.DEFAULT_INPUT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
exports.DEFAULT_INPUT_FILE_MAX_BYTES = 5 * 1024 * 1024;
exports.DEFAULT_INPUT_FILE_MAX_CHARS = 60000;
exports.DEFAULT_INPUT_MAX_REDIRECTS = 3;
exports.DEFAULT_INPUT_TIMEOUT_MS = 10000;
exports.DEFAULT_INPUT_PDF_MAX_PAGES = 4;
exports.DEFAULT_INPUT_PDF_MAX_PIXELS = 4000000;
exports.DEFAULT_INPUT_PDF_MIN_TEXT_CHARS = 200;
const NORMALIZED_INPUT_IMAGE_MIME = "image/jpeg";
const HEIC_INPUT_IMAGE_MIMES = new Set(["image/heic", "image/heif"]);
function rejectOversizedBase64Payload(params) {
    const estimated = (0, base64_js_1.estimateBase64DecodedBytes)(params.data);
    if (estimated > params.maxBytes) {
        throw new Error(`${params.label} too large: ${estimated} bytes (limit: ${params.maxBytes} bytes)`);
    }
}
function normalizeMimeType(value) {
    const [raw] = value?.split(";") ?? [];
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
}
function parseContentType(value) {
    if (!value) {
        return {};
    }
    const parts = value.split(";").map((part) => part.trim());
    const mimeType = normalizeMimeType(parts[0]);
    const charset = parts
        .map((part) => (0, string_coerce_js_1.normalizeOptionalString)(part.match(/^charset=(.+)$/i)?.[1]))
        .find((part) => part && part.length > 0);
    return { mimeType, charset };
}
function normalizeMimeList(values, fallback) {
    const input = values && values.length > 0 ? values : fallback;
    return new Set(input.map((value) => normalizeMimeType(value)).filter(Boolean));
}
function resolveInputFileLimits(config) {
    return {
        allowUrl: config?.allowUrl ?? true,
        allowedMimes: normalizeMimeList(config?.allowedMimes, exports.DEFAULT_INPUT_FILE_MIMES),
        maxBytes: config?.maxBytes ?? exports.DEFAULT_INPUT_FILE_MAX_BYTES,
        maxChars: config?.maxChars ?? exports.DEFAULT_INPUT_FILE_MAX_CHARS,
        maxRedirects: config?.maxRedirects ?? exports.DEFAULT_INPUT_MAX_REDIRECTS,
        timeoutMs: config?.timeoutMs ?? exports.DEFAULT_INPUT_TIMEOUT_MS,
        pdf: {
            maxPages: config?.pdf?.maxPages ?? exports.DEFAULT_INPUT_PDF_MAX_PAGES,
            maxPixels: config?.pdf?.maxPixels ?? exports.DEFAULT_INPUT_PDF_MAX_PIXELS,
            minTextChars: config?.pdf?.minTextChars ?? exports.DEFAULT_INPUT_PDF_MIN_TEXT_CHARS,
        },
    };
}
async function fetchWithGuard(params) {
    const { response, release } = await (0, fetch_guard_js_1.fetchWithSsrFGuard)({
        url: params.url,
        maxRedirects: params.maxRedirects,
        timeoutMs: params.timeoutMs,
        policy: params.policy,
        auditContext: params.auditContext,
        init: { headers: { "User-Agent": "OpenClaw-Gateway/1.0" } },
    });
    try {
        if (!response.ok) {
            throw new Error(`Failed to fetch: ${response.status} ${response.statusText}`);
        }
        const contentLength = response.headers.get("content-length");
        if (contentLength) {
            const size = Number(contentLength);
            if (Number.isFinite(size) && size > params.maxBytes) {
                throw new Error(`Content too large: ${size} bytes (limit: ${params.maxBytes} bytes)`);
            }
        }
        const buffer = await (0, read_response_with_limit_js_1.readResponseWithLimit)(response, params.maxBytes);
        const contentType = response.headers.get("content-type") || undefined;
        const parsed = parseContentType(contentType);
        const mimeType = parsed.mimeType ?? "application/octet-stream";
        return { buffer, mimeType, contentType };
    }
    finally {
        await release();
    }
}
function decodeTextContent(buffer, charset) {
    const encoding = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(charset) || "utf-8";
    try {
        return new TextDecoder(encoding).decode(buffer);
    }
    catch {
        return new TextDecoder("utf-8").decode(buffer);
    }
}
function clampText(text, maxChars) {
    if (text.length <= maxChars) {
        return text;
    }
    return text.slice(0, maxChars);
}
async function normalizeInputImage(params) {
    const declaredMime = normalizeMimeType(params.mimeType) ?? "application/octet-stream";
    const detectedMime = normalizeMimeType(await (0, mime_js_1.detectMime)({ buffer: params.buffer, headerMime: params.mimeType }));
    if (declaredMime.startsWith("image/") && detectedMime && !detectedMime.startsWith("image/")) {
        throw new Error(`Unsupported image MIME type: ${detectedMime}`);
    }
    const sourceMime = (detectedMime && HEIC_INPUT_IMAGE_MIMES.has(detectedMime)) ||
        (HEIC_INPUT_IMAGE_MIMES.has(declaredMime) && !detectedMime)
        ? (detectedMime ?? declaredMime)
        : declaredMime;
    if (!params.limits.allowedMimes.has(sourceMime)) {
        throw new Error(`Unsupported image MIME type: ${sourceMime}`);
    }
    if (!HEIC_INPUT_IMAGE_MIMES.has(sourceMime)) {
        return {
            type: "image",
            data: params.buffer.toString("base64"),
            mimeType: sourceMime,
        };
    }
    const normalizedBuffer = await (0, image_ops_js_1.convertHeicToJpeg)(params.buffer);
    if (normalizedBuffer.byteLength > params.limits.maxBytes) {
        throw new Error(`Image too large after HEIC conversion: ${normalizedBuffer.byteLength} bytes (limit: ${params.limits.maxBytes} bytes)`);
    }
    return {
        type: "image",
        data: normalizedBuffer.toString("base64"),
        mimeType: NORMALIZED_INPUT_IMAGE_MIME,
    };
}
async function extractImageContentFromSource(source, limits) {
    if (source.type === "base64") {
        rejectOversizedBase64Payload({ data: source.data, maxBytes: limits.maxBytes, label: "Image" });
        const canonicalData = (0, base64_js_1.canonicalizeBase64)(source.data);
        if (!canonicalData) {
            throw new Error("input_image base64 source has invalid 'data' field");
        }
        const buffer = Buffer.from(canonicalData, "base64");
        if (buffer.byteLength > limits.maxBytes) {
            throw new Error(`Image too large: ${buffer.byteLength} bytes (limit: ${limits.maxBytes} bytes)`);
        }
        return await normalizeInputImage({
            buffer,
            mimeType: normalizeMimeType(source.mediaType) ?? "image/png",
            limits,
        });
    }
    if (source.type === "url") {
        if (!limits.allowUrl) {
            throw new Error("input_image URL sources are disabled by config");
        }
        const result = await fetchWithGuard({
            url: source.url,
            maxBytes: limits.maxBytes,
            timeoutMs: limits.timeoutMs,
            maxRedirects: limits.maxRedirects,
            policy: {
                allowPrivateNetwork: false,
                hostnameAllowlist: limits.urlAllowlist,
            },
            auditContext: "openresponses.input_image",
        });
        return await normalizeInputImage({
            buffer: result.buffer,
            mimeType: result.mimeType,
            limits,
        });
    }
    throw new Error(`Unsupported input_image source type: ${source.type}`);
}
async function extractFileContentFromSource(params) {
    const { source, limits } = params;
    const filename = source.filename || "file";
    let buffer;
    let mimeType;
    let charset;
    if (source.type === "base64") {
        rejectOversizedBase64Payload({ data: source.data, maxBytes: limits.maxBytes, label: "File" });
        const canonicalData = (0, base64_js_1.canonicalizeBase64)(source.data);
        if (!canonicalData) {
            throw new Error("input_file base64 source has invalid 'data' field");
        }
        const parsed = parseContentType(source.mediaType);
        mimeType = parsed.mimeType;
        charset = parsed.charset;
        buffer = Buffer.from(canonicalData, "base64");
    }
    else {
        if (!limits.allowUrl) {
            throw new Error("input_file URL sources are disabled by config");
        }
        const result = await fetchWithGuard({
            url: source.url,
            maxBytes: limits.maxBytes,
            timeoutMs: limits.timeoutMs,
            maxRedirects: limits.maxRedirects,
            policy: {
                allowPrivateNetwork: false,
                hostnameAllowlist: limits.urlAllowlist,
            },
            auditContext: "openresponses.input_file",
        });
        const parsed = parseContentType(result.contentType);
        mimeType = parsed.mimeType ?? normalizeMimeType(result.mimeType);
        charset = parsed.charset;
        buffer = result.buffer;
    }
    if (buffer.byteLength > limits.maxBytes) {
        throw new Error(`File too large: ${buffer.byteLength} bytes (limit: ${limits.maxBytes} bytes)`);
    }
    if (!mimeType) {
        throw new Error("input_file missing media type");
    }
    if (!limits.allowedMimes.has(mimeType)) {
        throw new Error(`Unsupported file MIME type: ${mimeType}`);
    }
    if (mimeType === "application/pdf") {
        const extracted = await (0, pdf_extract_js_1.extractPdfContent)({
            buffer,
            maxPages: limits.pdf.maxPages,
            maxPixels: limits.pdf.maxPixels,
            minTextChars: limits.pdf.minTextChars,
            onImageExtractionError: (err) => {
                (0, logger_js_1.logWarn)(`media: PDF image extraction skipped, ${String(err)}`);
            },
        });
        const text = extracted.text ? clampText(extracted.text, limits.maxChars) : "";
        return {
            filename,
            text,
            images: extracted.images.length > 0 ? extracted.images : undefined,
        };
    }
    const text = clampText(decodeTextContent(buffer, charset), limits.maxChars);
    return { filename, text };
}
