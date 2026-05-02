"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.htmlToMarkdown = htmlToMarkdown;
exports.markdownToText = markdownToText;
exports.truncateText = truncateText;
exports.extractBasicHtmlContent = extractBasicHtmlContent;
exports.extractReadableContent = extractReadableContent;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const web_fetch_visibility_js_1 = require("./web-fetch-visibility.js");
const READABILITY_MAX_HTML_CHARS = 1000000;
const READABILITY_MAX_ESTIMATED_NESTING_DEPTH = 3000;
let readabilityDepsPromise;
async function loadReadabilityDeps() {
    if (!readabilityDepsPromise) {
        readabilityDepsPromise = Promise.all([Promise.resolve().then(() => __importStar(require("@mozilla/readability"))), Promise.resolve().then(() => __importStar(require("linkedom")))]).then(([readability, linkedom]) => ({
            Readability: readability.Readability,
            parseHTML: linkedom.parseHTML,
        }));
    }
    try {
        return await readabilityDepsPromise;
    }
    catch (error) {
        readabilityDepsPromise = undefined;
        throw error;
    }
}
function decodeEntities(value) {
    return value
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)))
        .replace(/&#(\d+);/gi, (_, dec) => String.fromCharCode(Number.parseInt(dec, 10)));
}
function stripTags(value) {
    return decodeEntities(value.replace(/<[^>]+>/g, ""));
}
function normalizeWhitespace(value) {
    return value
        .replace(/\r/g, "")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .replace(/[ \t]{2,}/g, " ")
        .trim();
}
function htmlToMarkdown(html) {
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? normalizeWhitespace(stripTags(titleMatch[1])) : undefined;
    let text = html
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, "");
    text = text.replace(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, body) => {
        const label = normalizeWhitespace(stripTags(body));
        if (!label) {
            return href;
        }
        return `[${label}](${href})`;
    });
    text = text.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, body) => {
        const prefix = "#".repeat(Math.max(1, Math.min(6, Number.parseInt(level, 10))));
        const label = normalizeWhitespace(stripTags(body));
        return `\n${prefix} ${label}\n`;
    });
    text = text.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, body) => {
        const label = normalizeWhitespace(stripTags(body));
        return label ? `\n- ${label}` : "";
    });
    text = text
        .replace(/<(br|hr)\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|section|article|header|footer|table|tr|ul|ol)>/gi, "\n");
    text = stripTags(text);
    text = normalizeWhitespace(text);
    return { text, title };
}
function markdownToText(markdown) {
    let text = markdown;
    text = text.replace(/!\[[^\]]*]\([^)]+\)/g, "");
    text = text.replace(/\[([^\]]+)]\([^)]+\)/g, "$1");
    text = text.replace(/```[\s\S]*?```/g, (block) => block.replace(/```[^\n]*\n?/g, "").replace(/```/g, ""));
    text = text.replace(/`([^`]+)`/g, "$1");
    text = text.replace(/^#{1,6}\s+/gm, "");
    text = text.replace(/^\s*[-*+]\s+/gm, "");
    text = text.replace(/^\s*\d+\.\s+/gm, "");
    return normalizeWhitespace(text);
}
function truncateText(value, maxChars) {
    if (value.length <= maxChars) {
        return { text: value, truncated: false };
    }
    return { text: value.slice(0, maxChars), truncated: true };
}
function exceedsEstimatedHtmlNestingDepth(html, maxDepth) {
    // Cheap heuristic to skip Readability+DOM parsing on pathological HTML (deep nesting => stack/memory blowups).
    // Not an HTML parser; tuned to catch attacker-controlled "<div><div>..." cases.
    const voidTags = new Set([
        "area",
        "base",
        "br",
        "col",
        "embed",
        "hr",
        "img",
        "input",
        "link",
        "meta",
        "param",
        "source",
        "track",
        "wbr",
    ]);
    let depth = 0;
    const len = html.length;
    for (let i = 0; i < len; i++) {
        if (html.charCodeAt(i) !== 60) {
            continue; // '<'
        }
        const next = html.charCodeAt(i + 1);
        if (next === 33 || next === 63) {
            continue; // <! ...> or <? ...>
        }
        let j = i + 1;
        let closing = false;
        if (html.charCodeAt(j) === 47) {
            closing = true;
            j += 1;
        }
        while (j < len && html.charCodeAt(j) <= 32) {
            j += 1;
        }
        const nameStart = j;
        while (j < len) {
            const c = html.charCodeAt(j);
            const isNameChar = (c >= 65 && c <= 90) || // A-Z
                (c >= 97 && c <= 122) || // a-z
                (c >= 48 && c <= 57) || // 0-9
                c === 58 || // :
                c === 45; // -
            if (!isNameChar) {
                break;
            }
            j += 1;
        }
        const tagName = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(html.slice(nameStart, j));
        if (!tagName) {
            continue;
        }
        if (closing) {
            depth = Math.max(0, depth - 1);
            continue;
        }
        if (voidTags.has(tagName)) {
            continue;
        }
        // Best-effort self-closing detection: scan a short window for "/>".
        let selfClosing = false;
        for (let k = j; k < len && k < j + 200; k++) {
            const c = html.charCodeAt(k);
            if (c === 62) {
                if (html.charCodeAt(k - 1) === 47) {
                    selfClosing = true;
                }
                break;
            }
        }
        if (selfClosing) {
            continue;
        }
        depth += 1;
        if (depth > maxDepth) {
            return true;
        }
    }
    return false;
}
async function extractBasicHtmlContent(params) {
    const cleanHtml = await (0, web_fetch_visibility_js_1.sanitizeHtml)(params.html);
    const rendered = htmlToMarkdown(cleanHtml);
    if (params.extractMode === "text") {
        const text = (0, web_fetch_visibility_js_1.stripInvisibleUnicode)(markdownToText(rendered.text)) ||
            (0, web_fetch_visibility_js_1.stripInvisibleUnicode)(normalizeWhitespace(stripTags(cleanHtml)));
        return text ? { text, title: rendered.title } : null;
    }
    const text = (0, web_fetch_visibility_js_1.stripInvisibleUnicode)(rendered.text);
    return text ? { text, title: rendered.title } : null;
}
async function extractReadableContent(params) {
    const cleanHtml = await (0, web_fetch_visibility_js_1.sanitizeHtml)(params.html);
    if (cleanHtml.length > READABILITY_MAX_HTML_CHARS ||
        exceedsEstimatedHtmlNestingDepth(cleanHtml, READABILITY_MAX_ESTIMATED_NESTING_DEPTH)) {
        return null;
    }
    try {
        const { Readability, parseHTML } = await loadReadabilityDeps();
        const { document } = parseHTML(cleanHtml);
        try {
            document.baseURI = params.url;
        }
        catch {
            // Best-effort base URI for relative links.
        }
        const reader = new Readability(document, { charThreshold: 0 });
        const parsed = reader.parse();
        if (!parsed?.content) {
            return null;
        }
        const title = parsed.title || undefined;
        if (params.extractMode === "text") {
            const text = (0, web_fetch_visibility_js_1.stripInvisibleUnicode)(normalizeWhitespace(parsed.textContent ?? ""));
            return text ? { text, title } : null;
        }
        const rendered = htmlToMarkdown(parsed.content);
        const text = (0, web_fetch_visibility_js_1.stripInvisibleUnicode)(rendered.text);
        return text ? { text, title: title ?? rendered.title } : null;
    }
    catch {
        return null;
    }
}
