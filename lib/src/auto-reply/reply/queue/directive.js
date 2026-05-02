"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractQueueDirective = extractQueueDirective;
const parse_duration_js_1 = require("../../../cli/parse-duration.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const directive_parsing_js_1 = require("../directive-parsing.js");
const normalize_js_1 = require("./normalize.js");
function parseQueueDebounce(raw) {
    if (!raw) {
        return undefined;
    }
    try {
        const parsed = (0, parse_duration_js_1.parseDurationMs)(raw.trim(), { defaultUnit: "ms" });
        if (!parsed || parsed < 0) {
            return undefined;
        }
        return Math.round(parsed);
    }
    catch {
        return undefined;
    }
}
function parseQueueCap(raw) {
    if (!raw) {
        return undefined;
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) {
        return undefined;
    }
    const cap = Math.floor(num);
    if (cap < 1) {
        return undefined;
    }
    return cap;
}
function parseQueueDirectiveArgs(raw) {
    const len = raw.length;
    let i = (0, directive_parsing_js_1.skipDirectiveArgPrefix)(raw);
    let consumed = i;
    let queueMode;
    let queueReset = false;
    let rawMode;
    let debounceMs;
    let cap;
    let dropPolicy;
    let rawDebounce;
    let rawCap;
    let rawDrop;
    let hasOptions = false;
    const takeToken = () => {
        const res = (0, directive_parsing_js_1.takeDirectiveToken)(raw, i);
        i = res.nextIndex;
        return res.token;
    };
    for (;;) {
        if (i >= len) {
            break;
        }
        const token = takeToken();
        if (!token) {
            break;
        }
        const lowered = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(token);
        if (!lowered) {
            break;
        }
        if (lowered === "default" || lowered === "reset" || lowered === "clear") {
            queueReset = true;
            consumed = i;
            break;
        }
        if (lowered.startsWith("debounce:") || lowered.startsWith("debounce=")) {
            rawDebounce = token.split(/[:=]/)[1] ?? "";
            debounceMs = parseQueueDebounce(rawDebounce);
            hasOptions = true;
            consumed = i;
            continue;
        }
        if (lowered.startsWith("cap:") || lowered.startsWith("cap=")) {
            rawCap = token.split(/[:=]/)[1] ?? "";
            cap = parseQueueCap(rawCap);
            hasOptions = true;
            consumed = i;
            continue;
        }
        if (lowered.startsWith("drop:") || lowered.startsWith("drop=")) {
            rawDrop = token.split(/[:=]/)[1] ?? "";
            dropPolicy = (0, normalize_js_1.normalizeQueueDropPolicy)(rawDrop);
            hasOptions = true;
            consumed = i;
            continue;
        }
        const mode = (0, normalize_js_1.normalizeQueueMode)(token);
        if (mode) {
            queueMode = mode;
            rawMode = token;
            consumed = i;
            continue;
        }
        // Stop at first unrecognized token.
        break;
    }
    return {
        consumed,
        queueMode,
        queueReset,
        rawMode,
        debounceMs,
        cap,
        dropPolicy,
        rawDebounce,
        rawCap,
        rawDrop,
        hasOptions,
    };
}
function extractQueueDirective(body) {
    if (!body) {
        return {
            cleaned: "",
            hasDirective: false,
            queueReset: false,
            hasOptions: false,
        };
    }
    const re = /(?:^|\s)\/queue(?=$|\s|:)/i;
    const match = re.exec(body);
    if (!match) {
        return {
            cleaned: body.trim(),
            hasDirective: false,
            queueReset: false,
            hasOptions: false,
        };
    }
    const start = match.index + match[0].indexOf("/queue");
    const argsStart = start + "/queue".length;
    const args = body.slice(argsStart);
    const parsed = parseQueueDirectiveArgs(args);
    const cleanedRaw = `${body.slice(0, start)} ${body.slice(argsStart + parsed.consumed)}`;
    const cleaned = cleanedRaw.replace(/\s+/g, " ").trim();
    return {
        cleaned,
        queueMode: parsed.queueMode,
        queueReset: parsed.queueReset,
        rawMode: parsed.rawMode,
        debounceMs: parsed.debounceMs,
        cap: parsed.cap,
        dropPolicy: parsed.dropPolicy,
        rawDebounce: parsed.rawDebounce,
        rawCap: parsed.rawCap,
        rawDrop: parsed.rawDrop,
        hasDirective: true,
        hasOptions: parsed.hasOptions,
    };
}
