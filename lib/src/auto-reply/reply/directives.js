"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractExecDirective = void 0;
exports.extractThinkDirective = extractThinkDirective;
exports.extractVerboseDirective = extractVerboseDirective;
exports.extractTraceDirective = extractTraceDirective;
exports.extractFastDirective = extractFastDirective;
exports.extractNoticeDirective = extractNoticeDirective;
exports.extractElevatedDirective = extractElevatedDirective;
exports.extractReasoningDirective = extractReasoningDirective;
exports.extractStatusDirective = extractStatusDirective;
const utils_js_1 = require("../../utils.js");
const thinking_js_1 = require("../thinking.js");
const matchLevelDirective = (body, names) => {
    const namePattern = names.map(utils_js_1.escapeRegExp).join("|");
    const match = body.match(new RegExp(`(?:^|\\s)\\/(?:${namePattern})(?=$|\\s|:)`, "i"));
    if (!match || match.index === undefined) {
        return null;
    }
    const start = match.index;
    let end = match.index + match[0].length;
    let i = end;
    while (i < body.length && /\s/.test(body[i])) {
        i += 1;
    }
    if (body[i] === ":") {
        i += 1;
        while (i < body.length && /\s/.test(body[i])) {
            i += 1;
        }
    }
    const argStart = i;
    while (i < body.length && /[A-Za-z-]/.test(body[i])) {
        i += 1;
    }
    const rawLevel = i > argStart ? body.slice(argStart, i) : undefined;
    end = i;
    return { start, end, rawLevel };
};
const extractLevelDirective = (body, names, normalize) => {
    const match = matchLevelDirective(body, names);
    if (!match) {
        return { cleaned: body.trim(), hasDirective: false };
    }
    const rawLevel = match.rawLevel;
    const level = normalize(rawLevel);
    const cleaned = body
        .slice(0, match.start)
        .concat(" ")
        .concat(body.slice(match.end))
        .replace(/\s+/g, " ")
        .trim();
    return {
        cleaned,
        level,
        rawLevel,
        hasDirective: true,
    };
};
const extractSimpleDirective = (body, names) => {
    const namePattern = names.map(utils_js_1.escapeRegExp).join("|");
    const match = body.match(new RegExp(`(?:^|\\s)\\/(?:${namePattern})(?=$|\\s|:)(?:\\s*:\\s*)?`, "i"));
    const cleaned = match ? body.replace(match[0], " ").replace(/\s+/g, " ").trim() : body.trim();
    return {
        cleaned,
        hasDirective: Boolean(match),
    };
};
function extractThinkDirective(body) {
    if (!body) {
        return { cleaned: "", hasDirective: false };
    }
    const extracted = extractLevelDirective(body, ["thinking", "think", "t"], thinking_js_1.normalizeThinkLevel);
    return {
        cleaned: extracted.cleaned,
        thinkLevel: extracted.level,
        rawLevel: extracted.rawLevel,
        hasDirective: extracted.hasDirective,
    };
}
function extractVerboseDirective(body) {
    if (!body) {
        return { cleaned: "", hasDirective: false };
    }
    const extracted = extractLevelDirective(body, ["verbose", "v"], thinking_js_1.normalizeVerboseLevel);
    return {
        cleaned: extracted.cleaned,
        verboseLevel: extracted.level,
        rawLevel: extracted.rawLevel,
        hasDirective: extracted.hasDirective,
    };
}
function extractTraceDirective(body) {
    if (!body) {
        return { cleaned: "", hasDirective: false };
    }
    const extracted = extractLevelDirective(body, ["trace"], thinking_js_1.normalizeTraceLevel);
    return {
        cleaned: extracted.cleaned,
        traceLevel: extracted.level,
        rawLevel: extracted.rawLevel,
        hasDirective: extracted.hasDirective,
    };
}
function extractFastDirective(body) {
    if (!body) {
        return { cleaned: "", hasDirective: false };
    }
    const extracted = extractLevelDirective(body, ["fast"], thinking_js_1.normalizeFastMode);
    return {
        cleaned: extracted.cleaned,
        fastMode: extracted.level,
        rawLevel: extracted.rawLevel,
        hasDirective: extracted.hasDirective,
    };
}
function extractNoticeDirective(body) {
    if (!body) {
        return { cleaned: "", hasDirective: false };
    }
    const extracted = extractLevelDirective(body, ["notice", "notices"], thinking_js_1.normalizeNoticeLevel);
    return {
        cleaned: extracted.cleaned,
        noticeLevel: extracted.level,
        rawLevel: extracted.rawLevel,
        hasDirective: extracted.hasDirective,
    };
}
function extractElevatedDirective(body) {
    if (!body) {
        return { cleaned: "", hasDirective: false };
    }
    const extracted = extractLevelDirective(body, ["elevated", "elev"], thinking_js_1.normalizeElevatedLevel);
    return {
        cleaned: extracted.cleaned,
        elevatedLevel: extracted.level,
        rawLevel: extracted.rawLevel,
        hasDirective: extracted.hasDirective,
    };
}
function extractReasoningDirective(body) {
    if (!body) {
        return { cleaned: "", hasDirective: false };
    }
    const extracted = extractLevelDirective(body, ["reasoning", "reason"], thinking_js_1.normalizeReasoningLevel);
    return {
        cleaned: extracted.cleaned,
        reasoningLevel: extracted.level,
        rawLevel: extracted.rawLevel,
        hasDirective: extracted.hasDirective,
    };
}
function extractStatusDirective(body) {
    if (!body) {
        return { cleaned: "", hasDirective: false };
    }
    return extractSimpleDirective(body, ["status"]);
}
var directive_js_1 = require("./exec/directive.js");
Object.defineProperty(exports, "extractExecDirective", { enumerable: true, get: function () { return directive_js_1.extractExecDirective; } });
