"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_HEARTBEAT_ACK_MAX_CHARS = exports.DEFAULT_HEARTBEAT_EVERY = exports.HEARTBEAT_PROMPT = void 0;
exports.isHeartbeatContentEffectivelyEmpty = isHeartbeatContentEffectivelyEmpty;
exports.resolveHeartbeatPrompt = resolveHeartbeatPrompt;
exports.stripHeartbeatToken = stripHeartbeatToken;
exports.parseHeartbeatTasks = parseHeartbeatTasks;
exports.isTaskDue = isTaskDue;
const parse_duration_js_1 = require("../cli/parse-duration.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const tokens_js_1 = require("./tokens.js");
// Default heartbeat prompt (used when config.agents.defaults.heartbeat.prompt is unset).
// Keep it tight and avoid encouraging the model to invent/rehash "open loops" from prior chat context.
exports.HEARTBEAT_PROMPT = "Read HEARTBEAT.md if it exists (workspace context). Follow it strictly. Do not infer or repeat old tasks from prior chats. If nothing needs attention, reply HEARTBEAT_OK.";
exports.DEFAULT_HEARTBEAT_EVERY = "30m";
exports.DEFAULT_HEARTBEAT_ACK_MAX_CHARS = 300;
/**
 * Check if HEARTBEAT.md content is "effectively empty" - meaning it has no actionable tasks.
 * This allows skipping heartbeat API calls when no tasks are configured.
 *
 * A file is considered effectively empty if it contains only:
 * - Whitespace / empty lines
 * - Markdown ATX headers (`#`, `##`, ...)
 * - Markdown fence markers such as ``` or ```markdown
 * - Empty list item stubs (`- `, `- [ ]`, `* `, `+ `)
 *
 * Note: A missing file returns false (not effectively empty) so the LLM can still
 * decide what to do. This function is only for when the file exists but has no content.
 */
function isHeartbeatContentEffectivelyEmpty(content) {
    if (content === undefined || content === null) {
        return false;
    }
    if (typeof content !== "string") {
        return false;
    }
    const lines = content.split("\n");
    for (const line of lines) {
        const trimmed = line.trim();
        // Skip empty lines
        if (!trimmed) {
            continue;
        }
        // Skip markdown header lines (# followed by space or EOL, ## etc)
        // This intentionally does NOT skip lines like "#TODO" or "#hashtag" which might be content
        // (Those aren't valid markdown headers - ATX headers require space after #)
        if (/^#+(\s|$)/.test(trimmed)) {
            continue;
        }
        // Skip empty markdown list items like "- [ ]" or "* [ ]" or just "- "
        if (/^[-*+]\s*(\[[\sXx]?\]\s*)?$/.test(trimmed)) {
            continue;
        }
        // Ignore markdown fence markers that were added for doc rendering but do
        // not carry task semantics in the workspace template body.
        if (/^```[A-Za-z0-9_-]*$/.test(trimmed)) {
            continue;
        }
        // Found a non-empty, non-comment line - there's actionable content
        return false;
    }
    // All lines were either empty or comments
    return true;
}
function resolveHeartbeatPrompt(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
    return trimmed || exports.HEARTBEAT_PROMPT;
}
function stripTokenAtEdges(raw) {
    let text = raw.trim();
    if (!text) {
        return { text: "", didStrip: false };
    }
    const token = tokens_js_1.HEARTBEAT_TOKEN;
    const tokenAtEndWithOptionalTrailingPunctuation = new RegExp(`${(0, utils_js_1.escapeRegExp)(token)}[^\\w]{0,4}$`);
    if (!text.includes(token)) {
        return { text, didStrip: false };
    }
    let didStrip = false;
    let changed = true;
    while (changed) {
        changed = false;
        const next = text.trim();
        if (next.startsWith(token)) {
            const after = next.slice(token.length).trimStart();
            text = after;
            didStrip = true;
            changed = true;
            continue;
        }
        // Strip the token when it appears at the end of the text.
        // Also strip up to 4 trailing non-word characters the model may have appended
        // (e.g. ".", "!!!", "---"). Keep trailing punctuation only when real
        // sentence text exists before the token.
        if (tokenAtEndWithOptionalTrailingPunctuation.test(next)) {
            const idx = next.lastIndexOf(token);
            const before = next.slice(0, idx).trimEnd();
            if (!before) {
                text = "";
            }
            else {
                const after = next.slice(idx + token.length).trimStart();
                text = `${before}${after}`.trimEnd();
            }
            didStrip = true;
            changed = true;
        }
    }
    const collapsed = text.replace(/\s+/g, " ").trim();
    return { text: collapsed, didStrip };
}
function stripHeartbeatToken(raw, opts = {}) {
    if (!raw) {
        return { shouldSkip: true, text: "", didStrip: false };
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return { shouldSkip: true, text: "", didStrip: false };
    }
    const mode = opts.mode ?? "message";
    const maxAckCharsRaw = opts.maxAckChars;
    const parsedAckChars = typeof maxAckCharsRaw === "string" ? Number(maxAckCharsRaw) : maxAckCharsRaw;
    const maxAckChars = Math.max(0, typeof parsedAckChars === "number" && Number.isFinite(parsedAckChars)
        ? parsedAckChars
        : exports.DEFAULT_HEARTBEAT_ACK_MAX_CHARS);
    // Normalize lightweight markup so HEARTBEAT_OK wrapped in HTML/Markdown
    // (e.g., <b>HEARTBEAT_OK</b> or **HEARTBEAT_OK**) still strips.
    const stripMarkup = (text) => text
        // Drop HTML tags.
        .replace(/<[^>]*>/g, " ")
        // Decode common nbsp variant.
        .replace(/&nbsp;/gi, " ")
        // Remove markdown-ish wrappers at the edges.
        .replace(/^[*`~_]+/, "")
        .replace(/[*`~_]+$/, "");
    const trimmedNormalized = stripMarkup(trimmed);
    const hasToken = trimmed.includes(tokens_js_1.HEARTBEAT_TOKEN) || trimmedNormalized.includes(tokens_js_1.HEARTBEAT_TOKEN);
    if (!hasToken) {
        return { shouldSkip: false, text: trimmed, didStrip: false };
    }
    const strippedOriginal = stripTokenAtEdges(trimmed);
    const strippedNormalized = stripTokenAtEdges(trimmedNormalized);
    const picked = strippedOriginal.didStrip && strippedOriginal.text ? strippedOriginal : strippedNormalized;
    if (!picked.didStrip) {
        return { shouldSkip: false, text: trimmed, didStrip: false };
    }
    if (!picked.text) {
        return { shouldSkip: true, text: "", didStrip: true };
    }
    const rest = picked.text.trim();
    if (mode === "heartbeat") {
        if (rest.length <= maxAckChars) {
            return { shouldSkip: true, text: "", didStrip: true };
        }
    }
    return { shouldSkip: false, text: rest, didStrip: true };
}
/**
 * Parse heartbeat tasks from HEARTBEAT.md content.
 * Supports YAML-like task definitions:
 *
 * tasks:
 *   - name: email-check
 *     interval: 30m
 *     prompt: "Check for urgent unread emails"
 */
function parseHeartbeatTasks(content) {
    const tasks = [];
    const lines = content.split("\n");
    let inTasksBlock = false;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        // Detect tasks block start
        if (trimmed === "tasks:") {
            inTasksBlock = true;
            continue;
        }
        if (!inTasksBlock) {
            continue;
        }
        // End of tasks block (either empty line or new top-level content)
        // Don't exit for task fields (interval:, prompt:, - name:)
        const isTaskField = trimmed.startsWith("interval:") ||
            trimmed.startsWith("prompt:") ||
            trimmed.startsWith("- name:");
        if (!isTaskField &&
            !trimmed.startsWith(" ") &&
            !trimmed.startsWith("\t") &&
            trimmed &&
            !trimmed.startsWith("-")) {
            inTasksBlock = false;
            continue;
        }
        // Parse task entry
        if (trimmed.startsWith("- name:")) {
            const name = trimmed
                .replace("- name:", "")
                .trim()
                .replace(/^["']|["']$/g, "");
            let interval = "";
            let prompt = "";
            // Look ahead for interval and prompt
            for (let j = i + 1; j < lines.length; j++) {
                const nextLine = lines[j];
                const nextTrimmed = nextLine.trim();
                // End of this task
                if (nextTrimmed.startsWith("- name:")) {
                    break;
                }
                // Check for task fields BEFORE checking for end of block
                if (nextTrimmed.startsWith("interval:") &&
                    (nextLine.startsWith(" ") || nextLine.startsWith("\t"))) {
                    interval = nextTrimmed
                        .replace("interval:", "")
                        .trim()
                        .replace(/^["']|["']$/g, "");
                }
                else if (nextTrimmed.startsWith("prompt:") &&
                    (nextLine.startsWith(" ") || nextLine.startsWith("\t"))) {
                    prompt = nextTrimmed
                        .replace("prompt:", "")
                        .trim()
                        .replace(/^["']|["']$/g, "");
                }
                else if (!nextTrimmed.startsWith(" ") && !nextTrimmed.startsWith("\t") && nextTrimmed) {
                    // End of tasks block
                    inTasksBlock = false;
                    break;
                }
            }
            if (name && interval && prompt) {
                tasks.push({ name, interval, prompt });
            }
        }
    }
    return tasks;
}
/**
 * Check if a task is due based on its interval and last run time.
 */
function isTaskDue(lastRunMs, interval, nowMs) {
    if (lastRunMs === undefined) {
        return true; // Never run, always due
    }
    try {
        const intervalMs = (0, parse_duration_js_1.parseDurationMs)(interval, { defaultUnit: "m" });
        return nowMs - lastRunMs >= intervalMs;
    }
    catch {
        return false;
    }
}
