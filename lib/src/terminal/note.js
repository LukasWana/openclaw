"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.wrapNoteMessage = wrapNoteMessage;
exports.note = note;
const prompts_1 = require("@clack/prompts");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ansi_js_1 = require("./ansi.js");
const prompt_style_js_1 = require("./prompt-style.js");
const URL_PREFIX_RE = /^(https?:\/\/|file:\/\/)/i;
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:[\\/]/;
const FILE_LIKE_RE = /^[a-zA-Z0-9._-]+$/;
function isSuppressedByEnv(value) {
    if (!value) {
        return false;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
    if (!normalized) {
        return false;
    }
    return normalized !== "0" && normalized !== "false" && normalized !== "off";
}
function splitLongWord(word, maxLen) {
    if (maxLen <= 0) {
        return [word];
    }
    const chars = Array.from(word);
    const parts = [];
    for (let i = 0; i < chars.length; i += maxLen) {
        parts.push(chars.slice(i, i + maxLen).join(""));
    }
    return parts.length > 0 ? parts : [word];
}
function isCopySensitiveToken(word) {
    if (!word) {
        return false;
    }
    if (URL_PREFIX_RE.test(word)) {
        return true;
    }
    if (word.startsWith("/") ||
        word.startsWith("~/") ||
        word.startsWith("./") ||
        word.startsWith("../")) {
        return true;
    }
    if (WINDOWS_DRIVE_RE.test(word) || word.startsWith("\\\\")) {
        return true;
    }
    if (word.includes("/") || word.includes("\\")) {
        return true;
    }
    // Preserve common file-like tokens (for example administrators_authorized_keys).
    return word.includes("_") && FILE_LIKE_RE.test(word);
}
function pushWrappedWordSegments(params) {
    const parts = splitLongWord(params.word, params.available);
    const first = parts.shift() ?? "";
    params.lines.push(params.firstPrefix + first);
    for (const part of parts) {
        params.lines.push(params.continuationPrefix + part);
    }
}
function wrapLine(line, maxWidth) {
    if (line.trim().length === 0) {
        return [line];
    }
    const match = line.match(/^(\s*)([-*\u2022]\s+)?(.*)$/);
    const indent = match?.[1] ?? "";
    const bullet = match?.[2] ?? "";
    const content = match?.[3] ?? "";
    const firstPrefix = `${indent}${bullet}`;
    const nextPrefix = `${indent}${bullet ? " ".repeat(bullet.length) : ""}`;
    const firstWidth = Math.max(10, maxWidth - (0, ansi_js_1.visibleWidth)(firstPrefix));
    const nextWidth = Math.max(10, maxWidth - (0, ansi_js_1.visibleWidth)(nextPrefix));
    const words = content.split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    let prefix = firstPrefix;
    let available = firstWidth;
    for (const word of words) {
        if (!current) {
            if ((0, ansi_js_1.visibleWidth)(word) > available) {
                if (isCopySensitiveToken(word)) {
                    current = word;
                    continue;
                }
                pushWrappedWordSegments({
                    word,
                    available,
                    firstPrefix: prefix,
                    continuationPrefix: nextPrefix,
                    lines,
                });
                prefix = nextPrefix;
                available = nextWidth;
                continue;
            }
            current = word;
            continue;
        }
        const candidate = `${current} ${word}`;
        if ((0, ansi_js_1.visibleWidth)(candidate) <= available) {
            current = candidate;
            continue;
        }
        lines.push(prefix + current);
        prefix = nextPrefix;
        available = nextWidth;
        if ((0, ansi_js_1.visibleWidth)(word) > available) {
            if (isCopySensitiveToken(word)) {
                current = word;
                continue;
            }
            pushWrappedWordSegments({
                word,
                available,
                firstPrefix: prefix,
                continuationPrefix: prefix,
                lines,
            });
            current = "";
            continue;
        }
        current = word;
    }
    if (current || words.length === 0) {
        lines.push(prefix + current);
    }
    return lines;
}
function wrapNoteMessage(message, options = {}) {
    const columns = options.columns ?? process.stdout.columns ?? 80;
    const maxWidth = options.maxWidth ?? Math.max(40, Math.min(88, columns - 10));
    return message
        .split("\n")
        .flatMap((line) => wrapLine(line, maxWidth))
        .join("\n");
}
function note(message, title) {
    if (isSuppressedByEnv(process.env.OPENCLAW_SUPPRESS_NOTES)) {
        return;
    }
    (0, prompts_1.note)(wrapNoteMessage(message), (0, prompt_style_js_1.stylePromptTitle)(title));
}
