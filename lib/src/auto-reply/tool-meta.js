"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shortenPath = shortenPath;
exports.shortenMeta = shortenMeta;
exports.formatToolAggregate = formatToolAggregate;
exports.formatToolPrefix = formatToolPrefix;
const tool_display_js_1 = require("../agents/tool-display.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
function shortenPath(p) {
    return (0, utils_js_1.shortenHomePath)(p);
}
function shortenMeta(meta) {
    if (!meta) {
        return meta;
    }
    return (0, utils_js_1.shortenHomeInString)(meta);
}
function formatToolAggregate(toolName, metas, options) {
    const filtered = (metas ?? []).filter(Boolean).map(shortenMeta);
    const display = (0, tool_display_js_1.resolveToolDisplay)({ name: toolName });
    const prefix = `${display.emoji} ${display.label}`;
    if (!filtered.length) {
        return prefix;
    }
    const rawSegments = [];
    // Group by directory and brace-collapse filenames
    const grouped = {};
    for (const m of filtered) {
        if (!isPathLike(m)) {
            rawSegments.push(m);
            continue;
        }
        if (m.includes("→")) {
            rawSegments.push(m);
            continue;
        }
        const parts = m.split("/");
        if (parts.length > 1) {
            const dir = parts.slice(0, -1).join("/");
            const base = parts.at(-1) ?? m;
            if (!grouped[dir]) {
                grouped[dir] = [];
            }
            grouped[dir].push(base);
        }
        else {
            if (!grouped["."]) {
                grouped["."] = [];
            }
            grouped["."].push(m);
        }
    }
    const segments = Object.entries(grouped).map(([dir, files]) => {
        const brace = files.length > 1 ? `{${files.join(", ")}}` : files[0];
        if (dir === ".") {
            return brace;
        }
        return `${dir}/${brace}`;
    });
    const allSegments = [...rawSegments, ...segments];
    const meta = allSegments.join("; ");
    return `${prefix}: ${formatMetaForDisplay(toolName, meta, options?.markdown)}`;
}
function formatToolPrefix(toolName, meta) {
    const extra = meta?.trim() ? shortenMeta(meta) : undefined;
    const display = (0, tool_display_js_1.resolveToolDisplay)({ name: toolName, meta: extra });
    return (0, tool_display_js_1.formatToolSummary)(display);
}
function formatMetaForDisplay(toolName, meta, markdown) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(toolName);
    if (normalized === "exec" || normalized === "bash") {
        const { flags, body } = splitExecFlags(meta);
        if (flags.length > 0) {
            if (!body) {
                return flags.join(" · ");
            }
            return `${flags.join(" · ")} · ${maybeWrapMarkdown(body, markdown)}`;
        }
    }
    return maybeWrapMarkdown(meta, markdown);
}
function splitExecFlags(meta) {
    const parts = meta
        .split(" · ")
        .map((part) => part.trim())
        .filter(Boolean);
    if (parts.length === 0) {
        return { flags: [], body: "" };
    }
    const flags = [];
    const bodyParts = [];
    for (const part of parts) {
        if (part === "elevated" || part === "pty") {
            flags.push(part);
            continue;
        }
        bodyParts.push(part);
    }
    return { flags, body: bodyParts.join(" · ") };
}
function isPathLike(value) {
    if (!value) {
        return false;
    }
    if (value.includes(" ")) {
        return false;
    }
    if (value.includes("://")) {
        return false;
    }
    if (value.includes("·")) {
        return false;
    }
    if (value.includes("&&") || value.includes("||")) {
        return false;
    }
    return /^~?(\/[^\s]+)+$/.test(value);
}
function maybeWrapMarkdown(value, markdown) {
    if (!markdown) {
        return value;
    }
    if (value.includes("`")) {
        return value;
    }
    return `\`${value}\``;
}
