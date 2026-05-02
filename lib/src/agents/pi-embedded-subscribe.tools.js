"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeToolResult = sanitizeToolResult;
exports.extractToolResultText = extractToolResultText;
exports.isToolResultMediaTrusted = isToolResultMediaTrusted;
exports.filterToolResultMediaUrls = filterToolResultMediaUrls;
exports.extractToolResultMediaArtifact = extractToolResultMediaArtifact;
exports.extractToolResultMediaPaths = extractToolResultMediaPaths;
exports.isToolResultError = isToolResultError;
exports.isToolResultTimedOut = isToolResultTimedOut;
exports.extractToolErrorMessage = extractToolErrorMessage;
exports.extractMessagingToolSend = extractMessagingToolSend;
const index_js_1 = require("../channels/plugins/index.js");
const target_normalization_js_1 = require("../infra/outbound/target-normalization.js");
const parse_js_1 = require("../media/parse.js");
const registry_js_1 = require("../plugins/contracts/registry.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const content_blocks_js_1 = require("./content-blocks.js");
const tool_policy_js_1 = require("./tool-policy.js");
const TOOL_RESULT_MAX_CHARS = 8000;
const TOOL_ERROR_MAX_CHARS = 400;
function truncateToolText(text) {
    if (text.length <= TOOL_RESULT_MAX_CHARS) {
        return text;
    }
    return `${(0, utils_js_1.truncateUtf16Safe)(text, TOOL_RESULT_MAX_CHARS)}\n…(truncated)…`;
}
function normalizeToolErrorText(text) {
    const trimmed = text.trim();
    if (!trimmed) {
        return undefined;
    }
    const firstLine = trimmed.split(/\r?\n/)[0]?.trim() ?? "";
    if (!firstLine) {
        return undefined;
    }
    return firstLine.length > TOOL_ERROR_MAX_CHARS
        ? `${(0, utils_js_1.truncateUtf16Safe)(firstLine, TOOL_ERROR_MAX_CHARS)}…`
        : firstLine;
}
function isErrorLikeStatus(status) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(status);
    if (!normalized) {
        return false;
    }
    if (normalized === "0" ||
        normalized === "ok" ||
        normalized === "success" ||
        normalized === "completed" ||
        normalized === "running") {
        return false;
    }
    return /error|fail|timeout|timed[_\s-]?out|denied|cancel|invalid|forbidden/.test(normalized);
}
function readErrorCandidate(value) {
    if (typeof value === "string") {
        return normalizeToolErrorText(value);
    }
    if (!value || typeof value !== "object") {
        return undefined;
    }
    const record = value;
    if (typeof record.message === "string") {
        return normalizeToolErrorText(record.message);
    }
    if (typeof record.error === "string") {
        return normalizeToolErrorText(record.error);
    }
    return undefined;
}
function extractErrorField(value) {
    if (!value || typeof value !== "object") {
        return undefined;
    }
    const record = value;
    const direct = readErrorCandidate(record.error) ??
        readErrorCandidate(record.message) ??
        readErrorCandidate(record.reason);
    if (direct) {
        return direct;
    }
    const status = (0, string_coerce_js_1.normalizeOptionalString)(record.status) ?? "";
    if (!status || !isErrorLikeStatus(status)) {
        return undefined;
    }
    return normalizeToolErrorText(status);
}
function sanitizeToolResult(result) {
    if (!result || typeof result !== "object") {
        return result;
    }
    const record = result;
    const content = Array.isArray(record.content) ? record.content : null;
    if (!content) {
        return record;
    }
    const sanitized = content.map((item) => {
        if (!item || typeof item !== "object") {
            return item;
        }
        const entry = item;
        const type = (0, string_coerce_js_1.readStringValue)(entry.type);
        if (type === "text" && typeof entry.text === "string") {
            return { ...entry, text: truncateToolText(entry.text) };
        }
        if (type === "image") {
            const data = (0, string_coerce_js_1.readStringValue)(entry.data);
            const bytes = data ? data.length : undefined;
            const cleaned = { ...entry };
            delete cleaned.data;
            return { ...cleaned, bytes, omitted: true };
        }
        return entry;
    });
    return { ...record, content: sanitized };
}
function extractToolResultText(result) {
    if (!result || typeof result !== "object") {
        return undefined;
    }
    const record = result;
    const texts = (0, content_blocks_js_1.collectTextContentBlocks)(record.content)
        .map((item) => {
        const trimmed = item.trim();
        return trimmed ? trimmed : undefined;
    })
        .filter((value) => Boolean(value));
    if (texts.length === 0) {
        return undefined;
    }
    return texts.join("\n");
}
// Core tool names that are allowed to emit local MEDIA: paths.
// Plugin/MCP tools are intentionally excluded to prevent untrusted file reads.
const TRUSTED_TOOL_RESULT_MEDIA = new Set([
    "agents_list",
    "apply_patch",
    "browser",
    "canvas",
    "cron",
    "edit",
    "exec",
    "gateway",
    "image",
    "image_generate",
    "memory_get",
    "memory_search",
    "message",
    "music_generate",
    "nodes",
    "process",
    "read",
    "session_status",
    "sessions_history",
    "sessions_list",
    "sessions_send",
    "sessions_spawn",
    "subagents",
    "tts",
    "video_generate",
    "web_fetch",
    "web_search",
    "x_search",
    "write",
]);
const TRUSTED_BUNDLED_PLUGIN_MEDIA_TOOLS = new Set(registry_js_1.pluginRegistrationContractRegistry.flatMap((entry) => entry.toolNames));
const HTTP_URL_RE = /^https?:\/\//i;
function readToolResultDetails(result) {
    if (!result || typeof result !== "object") {
        return undefined;
    }
    const record = result;
    return record.details && typeof record.details === "object" && !Array.isArray(record.details)
        ? record.details
        : undefined;
}
function readToolResultStatus(result) {
    const status = readToolResultDetails(result)?.status;
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(status);
}
function isExternalToolResult(result) {
    const details = readToolResultDetails(result);
    if (!details) {
        return false;
    }
    return typeof details.mcpServer === "string" || typeof details.mcpTool === "string";
}
function isToolResultMediaTrusted(toolName, result) {
    if (!toolName || isExternalToolResult(result)) {
        return false;
    }
    const normalized = (0, tool_policy_js_1.normalizeToolName)(toolName);
    return (TRUSTED_TOOL_RESULT_MEDIA.has(normalized) || TRUSTED_BUNDLED_PLUGIN_MEDIA_TOOLS.has(normalized));
}
function filterToolResultMediaUrls(toolName, mediaUrls, result, builtinToolNames) {
    if (mediaUrls.length === 0) {
        return mediaUrls;
    }
    if (isToolResultMediaTrusted(toolName, result)) {
        // When the current run provides its exact registered tool names (core
        // built-ins plus bundled/trusted plugin tools), require the raw emitted
        // tool name to match one of them before allowing local MEDIA: paths.
        // This blocks normalized aliases and case-variant collisions such as
        // "Bash" -> "bash" or "Web_Search" -> "web_search" from inheriting a
        // registered tool's media trust.
        if (builtinToolNames !== undefined) {
            const registeredName = toolName?.trim();
            if (!registeredName || !builtinToolNames.has(registeredName)) {
                return mediaUrls.filter((url) => HTTP_URL_RE.test(url.trim()));
            }
        }
        return mediaUrls;
    }
    return mediaUrls.filter((url) => HTTP_URL_RE.test(url.trim()));
}
function readToolResultDetailsMedia(result) {
    const details = readToolResultDetails(result);
    const media = details?.media && typeof details.media === "object" && !Array.isArray(details.media)
        ? details.media
        : undefined;
    return media;
}
function collectStructuredMediaUrls(media) {
    const urls = [];
    if (typeof media.mediaUrl === "string" && media.mediaUrl.trim()) {
        urls.push(media.mediaUrl.trim());
    }
    if (Array.isArray(media.mediaUrls)) {
        urls.push(...media.mediaUrls
            .filter((value) => typeof value === "string")
            .map((value) => value.trim())
            .filter(Boolean));
    }
    return Array.from(new Set(urls));
}
function extractToolResultMediaArtifact(result) {
    if (!result || typeof result !== "object") {
        return undefined;
    }
    const record = result;
    const detailsMedia = readToolResultDetailsMedia(record);
    if (detailsMedia) {
        const mediaUrls = collectStructuredMediaUrls(detailsMedia);
        if (mediaUrls.length > 0) {
            return {
                mediaUrls,
                ...(detailsMedia.audioAsVoice === true ? { audioAsVoice: true } : {}),
            };
        }
    }
    const content = Array.isArray(record.content) ? record.content : null;
    if (!content) {
        return undefined;
    }
    // Extract legacy MEDIA: paths from text content blocks using the shared
    // parser so directive matching and validation stay in sync with outbound
    // reply parsing.
    const paths = [];
    let hasImageContent = false;
    for (const item of content) {
        if (!item || typeof item !== "object") {
            continue;
        }
        const entry = item;
        if (entry.type === "image") {
            hasImageContent = true;
            continue;
        }
        if (entry.type === "text" && typeof entry.text === "string") {
            const parsed = (0, parse_js_1.splitMediaFromOutput)(entry.text);
            if (parsed.mediaUrls?.length) {
                paths.push(...parsed.mediaUrls);
            }
        }
    }
    if (paths.length > 0) {
        return { mediaUrls: paths };
    }
    // Fall back to legacy details.path when image content exists but no
    // structured media details or MEDIA: text.
    if (hasImageContent) {
        const details = record.details;
        const p = (0, string_coerce_js_1.normalizeOptionalString)(details?.path) ?? "";
        if (p) {
            return { mediaUrls: [p] };
        }
    }
    return undefined;
}
function extractToolResultMediaPaths(result) {
    return extractToolResultMediaArtifact(result)?.mediaUrls ?? [];
}
function isToolResultError(result) {
    const normalized = readToolResultStatus(result);
    if (!normalized) {
        return false;
    }
    return normalized === "error" || normalized === "timeout";
}
function isToolResultTimedOut(result) {
    const normalizedStatus = readToolResultStatus(result);
    if (normalizedStatus === "timeout") {
        return true;
    }
    return readToolResultDetails(result)?.timedOut === true;
}
function extractToolErrorMessage(result) {
    if (!result || typeof result !== "object") {
        return undefined;
    }
    const record = result;
    const fromDetails = extractErrorField(record.details);
    if (fromDetails) {
        return fromDetails;
    }
    const fromRoot = extractErrorField(record);
    if (fromRoot) {
        return fromRoot;
    }
    const text = extractToolResultText(result);
    if (!text) {
        return undefined;
    }
    try {
        const parsed = JSON.parse(text);
        const fromJson = extractErrorField(parsed);
        if (fromJson) {
            return fromJson;
        }
    }
    catch {
        // Fall through to first-line text fallback.
    }
    return normalizeToolErrorText(text);
}
function resolveMessageToolTarget(args) {
    const toRaw = (0, string_coerce_js_1.readStringValue)(args.to);
    if (toRaw) {
        return toRaw;
    }
    return (0, string_coerce_js_1.readStringValue)(args.target);
}
function extractMessagingToolSend(toolName, args) {
    // Provider docking: new provider tools must implement plugin.actions.extractToolSend.
    const action = (0, string_coerce_js_1.normalizeOptionalString)(args.action) ?? "";
    const accountId = (0, string_coerce_js_1.normalizeOptionalString)(args.accountId);
    if (toolName === "message") {
        if (action !== "send" && action !== "thread-reply") {
            return undefined;
        }
        const toRaw = resolveMessageToolTarget(args);
        if (!toRaw) {
            return undefined;
        }
        const providerRaw = (0, string_coerce_js_1.normalizeOptionalString)(args.provider) ?? "";
        const channelRaw = (0, string_coerce_js_1.normalizeOptionalString)(args.channel) ?? "";
        const providerHint = providerRaw || channelRaw;
        const providerId = providerHint ? (0, index_js_1.normalizeChannelId)(providerHint) : null;
        const provider = providerId ?? (0, string_coerce_js_1.normalizeOptionalLowercaseString)(providerHint) ?? "message";
        const to = (0, target_normalization_js_1.normalizeTargetForProvider)(provider, toRaw);
        return to ? { tool: toolName, provider, accountId, to } : undefined;
    }
    const providerId = (0, index_js_1.normalizeChannelId)(toolName);
    if (!providerId) {
        return undefined;
    }
    const plugin = (0, index_js_1.getChannelPlugin)(providerId);
    const extracted = plugin?.actions?.extractToolSend?.({ args });
    if (!extracted?.to) {
        return undefined;
    }
    const to = (0, target_normalization_js_1.normalizeTargetForProvider)(providerId, extracted.to);
    return to
        ? {
            tool: toolName,
            provider: providerId,
            accountId: extracted.accountId ?? accountId,
            to,
        }
        : undefined;
}
