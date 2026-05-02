"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ToolAuthorizationError = exports.ToolInputError = exports.OWNER_ONLY_TOOL_ERROR = void 0;
exports.createActionGate = createActionGate;
exports.readStringParam = readStringParam;
exports.readStringOrNumberParam = readStringOrNumberParam;
exports.readNumberParam = readNumberParam;
exports.readStringArrayParam = readStringArrayParam;
exports.readReactionParams = readReactionParams;
exports.stringifyToolPayload = stringifyToolPayload;
exports.textResult = textResult;
exports.failedTextResult = failedTextResult;
exports.payloadTextResult = payloadTextResult;
exports.jsonResult = jsonResult;
exports.wrapOwnerOnlyToolExecution = wrapOwnerOnlyToolExecution;
exports.imageResult = imageResult;
exports.imageResultFromFile = imageResultFromFile;
exports.parseAvailableTags = parseAvailableTags;
const promises_1 = __importDefault(require("node:fs/promises"));
const mime_js_1 = require("../../media/mime.js");
const param_key_js_1 = require("../../param-key.js");
const tool_images_js_1 = require("../tool-images.js");
exports.OWNER_ONLY_TOOL_ERROR = "Tool restricted to owner senders.";
class ToolInputError extends Error {
    constructor(message) {
        super(message);
        this.status = 400;
        this.name = "ToolInputError";
    }
}
exports.ToolInputError = ToolInputError;
class ToolAuthorizationError extends ToolInputError {
    constructor(message) {
        super(message);
        this.status = 403;
        this.name = "ToolAuthorizationError";
    }
}
exports.ToolAuthorizationError = ToolAuthorizationError;
function createActionGate(actions) {
    return (key, defaultValue = true) => {
        const value = actions?.[key];
        if (value === undefined) {
            return defaultValue;
        }
        return value !== false;
    };
}
function readParamRaw(params, key) {
    return (0, param_key_js_1.readSnakeCaseParamRaw)(params, key);
}
function readStringParam(params, key, options = {}) {
    const { required = false, trim = true, label = key, allowEmpty = false } = options;
    const raw = readParamRaw(params, key);
    if (typeof raw !== "string") {
        if (required) {
            throw new ToolInputError(`${label} required`);
        }
        return undefined;
    }
    const value = trim ? raw.trim() : raw;
    if (!value && !allowEmpty) {
        if (required) {
            throw new ToolInputError(`${label} required`);
        }
        return undefined;
    }
    return value;
}
function readStringOrNumberParam(params, key, options = {}) {
    const { required = false, label = key } = options;
    const raw = readParamRaw(params, key);
    if (typeof raw === "number" && Number.isFinite(raw)) {
        return String(raw);
    }
    if (typeof raw === "string") {
        const value = raw.trim();
        if (value) {
            return value;
        }
    }
    if (required) {
        throw new ToolInputError(`${label} required`);
    }
    return undefined;
}
function readNumberParam(params, key, options = {}) {
    const { required = false, label = key, integer = false, strict = false } = options;
    const raw = readParamRaw(params, key);
    let value;
    if (typeof raw === "number" && Number.isFinite(raw)) {
        value = raw;
    }
    else if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed) {
            const parsed = strict ? Number(trimmed) : Number.parseFloat(trimmed);
            if (Number.isFinite(parsed)) {
                value = parsed;
            }
        }
    }
    if (value === undefined) {
        if (required) {
            throw new ToolInputError(`${label} required`);
        }
        return undefined;
    }
    return integer ? Math.trunc(value) : value;
}
function readStringArrayParam(params, key, options = {}) {
    const { required = false, label = key } = options;
    const raw = readParamRaw(params, key);
    if (Array.isArray(raw)) {
        const values = raw
            .filter((entry) => typeof entry === "string")
            .map((entry) => entry.trim())
            .filter(Boolean);
        if (values.length === 0) {
            if (required) {
                throw new ToolInputError(`${label} required`);
            }
            return undefined;
        }
        return values;
    }
    if (typeof raw === "string") {
        const value = raw.trim();
        if (!value) {
            if (required) {
                throw new ToolInputError(`${label} required`);
            }
            return undefined;
        }
        return [value];
    }
    if (required) {
        throw new ToolInputError(`${label} required`);
    }
    return undefined;
}
function readReactionParams(params, options) {
    const emojiKey = options.emojiKey ?? "emoji";
    const removeKey = options.removeKey ?? "remove";
    const remove = typeof params[removeKey] === "boolean" ? params[removeKey] : false;
    const emoji = readStringParam(params, emojiKey, {
        required: true,
        allowEmpty: true,
    });
    if (remove && !emoji) {
        throw new ToolInputError(options.removeErrorMessage);
    }
    return { emoji, remove, isEmpty: !emoji };
}
function stringifyToolPayload(payload) {
    if (typeof payload === "string") {
        return payload;
    }
    try {
        const encoded = JSON.stringify(payload, null, 2);
        if (typeof encoded === "string") {
            return encoded;
        }
    }
    catch {
        // Fall through to String(payload) for non-serializable values.
    }
    return String(payload);
}
function textResult(text, details) {
    return {
        content: [
            {
                type: "text",
                text,
            },
        ],
        details,
    };
}
function failedTextResult(text, details) {
    return textResult(text, details);
}
function payloadTextResult(payload) {
    return textResult(stringifyToolPayload(payload), payload);
}
function jsonResult(payload) {
    return textResult(JSON.stringify(payload, null, 2), payload);
}
function wrapOwnerOnlyToolExecution(tool, senderIsOwner) {
    if (tool.ownerOnly !== true || senderIsOwner || !tool.execute) {
        return tool;
    }
    return {
        ...tool,
        execute: async () => {
            throw new Error(exports.OWNER_ONLY_TOOL_ERROR);
        },
    };
}
async function imageResult(params) {
    const content = [
        ...(params.extraText ? [{ type: "text", text: params.extraText }] : []),
        {
            type: "image",
            data: params.base64,
            mimeType: params.mimeType,
        },
    ];
    const detailsMedia = params.details?.media &&
        typeof params.details.media === "object" &&
        !Array.isArray(params.details.media)
        ? params.details.media
        : undefined;
    const result = {
        content,
        details: {
            path: params.path,
            ...params.details,
            media: {
                ...detailsMedia,
                mediaUrl: params.path,
            },
        },
    };
    return await (0, tool_images_js_1.sanitizeToolResultImages)(result, params.label, params.imageSanitization);
}
async function imageResultFromFile(params) {
    const buf = await promises_1.default.readFile(params.path);
    const mimeType = (await (0, mime_js_1.detectMime)({ buffer: buf.slice(0, 256) })) ?? "image/png";
    return await imageResult({
        label: params.label,
        path: params.path,
        base64: buf.toString("base64"),
        mimeType,
        extraText: params.extraText,
        details: params.details,
        imageSanitization: params.imageSanitization,
    });
}
/**
 * Validate and parse an `availableTags` parameter from untrusted input.
 * Returns `undefined` when the value is missing or not an array.
 * Entries that lack a string `name` are silently dropped.
 */
function parseAvailableTags(raw) {
    if (raw === undefined || raw === null) {
        return undefined;
    }
    if (!Array.isArray(raw)) {
        return undefined;
    }
    const result = raw
        .filter((t) => typeof t === "object" && t !== null && typeof t.name === "string")
        .map((t) => ({
        ...(t.id !== undefined && typeof t.id === "string" ? { id: t.id } : {}),
        name: t.name,
        ...(typeof t.moderated === "boolean" ? { moderated: t.moderated } : {}),
        ...(t.emoji_id === null || typeof t.emoji_id === "string" ? { emoji_id: t.emoji_id } : {}),
        ...(t.emoji_name === null || typeof t.emoji_name === "string"
            ? { emoji_name: t.emoji_name }
            : {}),
    }));
    // Return undefined instead of empty array to avoid accidentally clearing all tags
    return result.length ? result : undefined;
}
