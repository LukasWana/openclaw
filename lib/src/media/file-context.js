"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderFileContextBlock = renderFileContextBlock;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const XML_ESCAPE_MAP = {
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    '"': "&quot;",
    "'": "&apos;",
};
function xmlEscapeAttr(value) {
    return value.replace(/[<>&"']/g, (char) => XML_ESCAPE_MAP[char] ?? char);
}
function escapeFileBlockContent(value) {
    return value.replace(/<\s*\/\s*file\s*>/gi, "&lt;/file&gt;").replace(/<\s*file\b/gi, "&lt;file");
}
function sanitizeFileName(value, fallbackName) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalString)(typeof value === "string" ? value.replace(/[\r\n\t]+/g, " ") : undefined) ?? "";
    return normalized || fallbackName;
}
function renderFileContextBlock(params) {
    const fallbackName = (0, string_coerce_js_1.normalizeOptionalString)(params.fallbackName) ?? "attachment";
    const safeName = sanitizeFileName(params.filename, fallbackName);
    const safeContent = escapeFileBlockContent(params.content);
    const mimeType = (0, string_coerce_js_1.normalizeOptionalString)(params.mimeType);
    const attrs = [
        `name="${xmlEscapeAttr(safeName)}"`,
        mimeType ? `mime="${xmlEscapeAttr(mimeType)}"` : undefined,
    ]
        .filter(Boolean)
        .join(" ");
    if (params.surroundContentWithNewlines === false) {
        return `<file ${attrs}>${safeContent}</file>`;
    }
    return `<file ${attrs}>\n${safeContent}\n</file>`;
}
