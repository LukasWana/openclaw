"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildMessageCliJson = buildMessageCliJson;
exports.formatMessageCliText = formatMessageCliText;
const index_js_1 = require("../channels/plugins/index.js");
const format_js_1 = require("../infra/outbound/format.js");
const target_resolver_js_1 = require("../infra/outbound/target-resolver.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const table_js_1 = require("../terminal/table.js");
const theme_js_1 = require("../terminal/theme.js");
const text_format_js_1 = require("./text-format.js");
const resolveChannelLabel = (channel) => (0, index_js_1.getChannelPlugin)(channel)?.meta.label ?? channel;
function extractMessageId(payload) {
    if (!payload || typeof payload !== "object") {
        return null;
    }
    const direct = payload.messageId;
    const directId = (0, string_coerce_js_1.normalizeOptionalString)(direct);
    if (directId) {
        return directId;
    }
    const result = payload.result;
    if (result && typeof result === "object") {
        const nested = result.messageId;
        const nestedId = (0, string_coerce_js_1.normalizeOptionalString)(nested);
        if (nestedId) {
            return nestedId;
        }
    }
    return null;
}
function buildMessageCliJson(result) {
    return {
        action: result.action,
        channel: result.channel,
        dryRun: result.dryRun,
        handledBy: result.handledBy,
        payload: result.payload,
    };
}
function renderObjectSummary(payload, opts) {
    if (!payload || typeof payload !== "object") {
        return [String(payload)];
    }
    const obj = payload;
    const keys = Object.keys(obj);
    if (keys.length === 0) {
        return [theme_js_1.theme.muted("(empty)")];
    }
    const rows = keys.slice(0, 20).map((k) => {
        const v = obj[k];
        const value = v == null
            ? "null"
            : Array.isArray(v)
                ? `${v.length} items`
                : typeof v === "object"
                    ? "object"
                    : typeof v === "string"
                        ? v
                        : typeof v === "number"
                            ? String(v)
                            : typeof v === "boolean"
                                ? v
                                    ? "true"
                                    : "false"
                                : typeof v === "bigint"
                                    ? v.toString()
                                    : typeof v === "symbol"
                                        ? v.toString()
                                        : typeof v === "function"
                                            ? "function"
                                            : "unknown";
        return { Key: k, Value: (0, text_format_js_1.shortenText)(value, 96) };
    });
    return [
        (0, table_js_1.renderTable)({
            width: opts.width,
            columns: [
                { key: "Key", header: "Key", minWidth: 16 },
                { key: "Value", header: "Value", flex: true, minWidth: 24 },
            ],
            rows,
        }).trimEnd(),
    ];
}
function renderMessageList(messages, opts, emptyLabel) {
    const rows = messages.slice(0, 25).map((m) => {
        const msg = m;
        const id = (typeof msg.id === "string" && msg.id) ||
            (typeof msg.ts === "string" && msg.ts) ||
            (typeof msg.messageId === "string" && msg.messageId) ||
            "";
        const authorObj = msg.author;
        const author = (typeof msg.authorTag === "string" && msg.authorTag) ||
            (typeof authorObj?.username === "string" && authorObj.username) ||
            (typeof msg.user === "string" && msg.user) ||
            "";
        const time = (typeof msg.timestamp === "string" && msg.timestamp) ||
            (typeof msg.ts === "string" && msg.ts) ||
            "";
        const text = (typeof msg.content === "string" && msg.content) ||
            (typeof msg.text === "string" && msg.text) ||
            "";
        return {
            Time: (0, text_format_js_1.shortenText)(time, 28),
            Author: (0, text_format_js_1.shortenText)(author, 22),
            Text: (0, text_format_js_1.shortenText)(text.replace(/\s+/g, " ").trim(), 90),
            Id: (0, text_format_js_1.shortenText)(id, 22),
        };
    });
    if (rows.length === 0) {
        return [theme_js_1.theme.muted(emptyLabel)];
    }
    return [
        (0, table_js_1.renderTable)({
            width: opts.width,
            columns: [
                { key: "Time", header: "Time", minWidth: 14 },
                { key: "Author", header: "Author", minWidth: 10 },
                { key: "Text", header: "Text", flex: true, minWidth: 24 },
                { key: "Id", header: "Id", minWidth: 10 },
            ],
            rows,
        }).trimEnd(),
    ];
}
function renderMessagesFromPayload(payload, opts) {
    if (!payload || typeof payload !== "object") {
        return null;
    }
    const messages = payload.messages;
    if (!Array.isArray(messages)) {
        return null;
    }
    return renderMessageList(messages, opts, "No messages.");
}
function renderPinsFromPayload(payload, opts) {
    if (!payload || typeof payload !== "object") {
        return null;
    }
    const pins = payload.pins;
    if (!Array.isArray(pins)) {
        return null;
    }
    return renderMessageList(pins, opts, "No pins.");
}
function extractDiscordSearchResultsMessages(results) {
    if (!results || typeof results !== "object") {
        return null;
    }
    const raw = results.messages;
    if (!Array.isArray(raw)) {
        return null;
    }
    // Discord search returns messages as array-of-array; first element is the message.
    const flattened = [];
    for (const entry of raw) {
        if (Array.isArray(entry) && entry.length > 0) {
            flattened.push(entry[0]);
        }
        else if (entry && typeof entry === "object") {
            flattened.push(entry);
        }
    }
    return flattened.length ? flattened : null;
}
function renderReactions(payload, opts) {
    if (!payload || typeof payload !== "object") {
        return null;
    }
    const reactions = payload.reactions;
    if (!Array.isArray(reactions)) {
        return null;
    }
    const rows = reactions.slice(0, 50).map((r) => {
        const entry = r;
        const emojiObj = entry.emoji;
        const emoji = (typeof emojiObj?.raw === "string" && emojiObj.raw) ||
            (typeof entry.name === "string" && entry.name) ||
            (typeof entry.emoji === "string" && entry.emoji) ||
            "";
        const count = typeof entry.count === "number" ? String(entry.count) : "";
        const userList = Array.isArray(entry.users)
            ? entry.users
                .slice(0, 8)
                .map((u) => {
                if (typeof u === "string") {
                    return u;
                }
                if (!u || typeof u !== "object") {
                    return "";
                }
                const user = u;
                return ((typeof user.tag === "string" && user.tag) ||
                    (typeof user.username === "string" && user.username) ||
                    (typeof user.id === "string" && user.id) ||
                    "");
            })
                .filter(Boolean)
            : [];
        return {
            Emoji: emoji,
            Count: count,
            Users: (0, text_format_js_1.shortenText)(userList.join(", "), 72),
        };
    });
    if (rows.length === 0) {
        return [theme_js_1.theme.muted("No reactions.")];
    }
    return [
        (0, table_js_1.renderTable)({
            width: opts.width,
            columns: [
                { key: "Emoji", header: "Emoji", minWidth: 8 },
                { key: "Count", header: "Count", align: "right", minWidth: 6 },
                { key: "Users", header: "Users", flex: true, minWidth: 20 },
            ],
            rows,
        }).trimEnd(),
    ];
}
function formatMessageCliText(result) {
    const rich = (0, theme_js_1.isRich)();
    const ok = (text) => (rich ? theme_js_1.theme.success(text) : text);
    const muted = (text) => (rich ? theme_js_1.theme.muted(text) : text);
    const heading = (text) => (rich ? theme_js_1.theme.heading(text) : text);
    const width = (0, table_js_1.getTerminalTableWidth)();
    const opts = { width };
    if (result.handledBy === "dry-run") {
        return [muted(`[dry-run] would run ${result.action} via ${result.channel}`)];
    }
    if (result.kind === "broadcast") {
        const results = result.payload.results ?? [];
        const rows = results.map((entry) => ({
            Channel: resolveChannelLabel(entry.channel),
            Target: (0, text_format_js_1.shortenText)((0, target_resolver_js_1.formatTargetDisplay)({ channel: entry.channel, target: entry.to }), 36),
            Status: entry.ok ? "ok" : "error",
            Error: entry.ok ? "" : (0, text_format_js_1.shortenText)(entry.error ?? "unknown error", 48),
        }));
        const okCount = results.filter((entry) => entry.ok).length;
        const total = results.length;
        const headingLine = ok(`✅ Broadcast complete (${okCount}/${total} succeeded, ${total - okCount} failed)`);
        return [
            headingLine,
            (0, table_js_1.renderTable)({
                width: opts.width,
                columns: [
                    { key: "Channel", header: "Channel", minWidth: 10 },
                    { key: "Target", header: "Target", minWidth: 12, flex: true },
                    { key: "Status", header: "Status", minWidth: 6 },
                    { key: "Error", header: "Error", minWidth: 20, flex: true },
                ],
                rows: rows.slice(0, 50),
            }).trimEnd(),
        ];
    }
    if (result.kind === "send") {
        if (result.handledBy === "core" && result.sendResult) {
            const send = result.sendResult;
            if (send.via === "direct") {
                const directResult = send.result;
                return [ok((0, format_js_1.formatOutboundDeliverySummary)(send.channel, directResult))];
            }
            const gatewayResult = send.result;
            return [
                ok((0, format_js_1.formatGatewaySummary)({
                    channel: send.channel,
                    messageId: gatewayResult?.messageId ?? null,
                })),
            ];
        }
        const label = resolveChannelLabel(result.channel);
        const msgId = extractMessageId(result.payload);
        return [ok(`✅ Sent via ${label}.${msgId ? ` Message ID: ${msgId}` : ""}`)];
    }
    if (result.kind === "poll") {
        if (result.handledBy === "core" && result.pollResult) {
            const poll = result.pollResult;
            const pollId = poll.result?.pollId;
            const msgId = poll.result?.messageId ?? null;
            const lines = [
                ok((0, format_js_1.formatGatewaySummary)({
                    action: "Poll sent",
                    channel: poll.channel,
                    messageId: msgId,
                })),
            ];
            if (pollId) {
                lines.push(ok(`Poll id: ${pollId}`));
            }
            return lines;
        }
        const label = resolveChannelLabel(result.channel);
        const msgId = extractMessageId(result.payload);
        return [ok(`✅ Poll sent via ${label}.${msgId ? ` Message ID: ${msgId}` : ""}`)];
    }
    // channel actions (non-send/poll)
    const payload = result.payload;
    const lines = [];
    if (result.action === "react") {
        const added = payload.added;
        const removed = payload.removed;
        if (typeof added === "string" && added.trim()) {
            lines.push(ok(`✅ Reaction added: ${added.trim()}`));
            return lines;
        }
        if (typeof removed === "string" && removed.trim()) {
            lines.push(ok(`✅ Reaction removed: ${removed.trim()}`));
            return lines;
        }
        if (Array.isArray(removed)) {
            const list = (0, string_normalization_js_1.normalizeStringEntries)(removed).join(", ");
            lines.push(ok(`✅ Reactions removed${list ? `: ${list}` : ""}`));
            return lines;
        }
        lines.push(ok("✅ Reaction updated."));
        return lines;
    }
    const reactionsTable = renderReactions(payload, opts);
    if (reactionsTable && result.action === "reactions") {
        lines.push(heading("Reactions"));
        lines.push(reactionsTable[0] ?? "");
        return lines;
    }
    if (result.action === "read") {
        const messagesTable = renderMessagesFromPayload(payload, opts);
        if (messagesTable) {
            lines.push(heading("Messages"));
            lines.push(messagesTable[0] ?? "");
            return lines;
        }
    }
    if (result.action === "list-pins") {
        const pinsTable = renderPinsFromPayload(payload, opts);
        if (pinsTable) {
            lines.push(heading("Pinned messages"));
            lines.push(pinsTable[0] ?? "");
            return lines;
        }
    }
    if (result.action === "search") {
        const results = payload.results;
        const list = extractDiscordSearchResultsMessages(results);
        if (list) {
            lines.push(heading("Search results"));
            lines.push(renderMessageList(list, opts, "No results.")[0] ?? "");
            return lines;
        }
    }
    // Generic success + compact details table.
    lines.push(ok(`✅ ${result.action} via ${resolveChannelLabel(result.channel)}.`));
    const summary = renderObjectSummary(payload, opts);
    if (summary.length) {
        lines.push("");
        lines.push(...summary);
        lines.push("");
        lines.push(muted("Tip: use --json for full output."));
    }
    return lines;
}
