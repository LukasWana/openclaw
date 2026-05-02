"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveToolDisplay = resolveToolDisplay;
exports.formatToolDetail = formatToolDetail;
exports.formatToolSummary = formatToolSummary;
const redact_js_1 = require("../logging/redact.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const tool_display_common_js_1 = require("./tool-display-common.js");
const tool_display_config_js_1 = require("./tool-display-config.js");
const FALLBACK = tool_display_config_js_1.TOOL_DISPLAY_CONFIG.fallback ?? { emoji: "🧩" };
const TOOL_MAP = tool_display_config_js_1.TOOL_DISPLAY_CONFIG.tools ?? {};
const DETAIL_LABEL_OVERRIDES = {
    agentId: "agent",
    sessionKey: "session",
    targetId: "target",
    targetUrl: "url",
    nodeId: "node",
    requestId: "request",
    messageId: "message",
    threadId: "thread",
    channelId: "channel",
    guildId: "guild",
    userId: "user",
    runTimeoutSeconds: "timeout",
    timeoutSeconds: "timeout",
    includeTools: "tools",
    pollQuestion: "poll",
    maxChars: "max chars",
};
const MAX_DETAIL_ENTRIES = 8;
function resolveToolDisplay(params) {
    const name = (0, tool_display_common_js_1.normalizeToolName)(params.name);
    const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(name);
    const spec = TOOL_MAP[key];
    const emoji = spec?.emoji ?? FALLBACK.emoji ?? "🧩";
    const title = spec?.title ?? (0, tool_display_common_js_1.defaultTitle)(name);
    const label = spec?.label ?? title;
    let { verb, detail } = (0, tool_display_common_js_1.resolveToolVerbAndDetailForArgs)({
        toolKey: key,
        args: params.args,
        meta: params.meta,
        spec,
        fallbackDetailKeys: FALLBACK.detailKeys,
        detailMode: "summary",
        detailMaxEntries: MAX_DETAIL_ENTRIES,
        detailFormatKey: (raw) => (0, tool_display_common_js_1.formatDetailKey)(raw, DETAIL_LABEL_OVERRIDES),
    });
    if (detail) {
        detail = (0, utils_js_1.shortenHomeInString)(detail);
    }
    return {
        name,
        emoji,
        title,
        label,
        verb,
        detail,
    };
}
function formatToolDetail(display) {
    const detailRaw = display.detail ? (0, redact_js_1.redactToolDetail)(display.detail) : undefined;
    return (0, tool_display_common_js_1.formatToolDetailText)(detailRaw);
}
function formatToolSummary(display) {
    const detail = formatToolDetail(display);
    return detail
        ? `${display.emoji} ${display.label}: ${detail}`
        : `${display.emoji} ${display.label}`;
}
