"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.convertMarkdownTables = convertMarkdownTables;
const ir_js_1 = require("./ir.js");
const render_js_1 = require("./render.js");
const MARKDOWN_STYLE_MARKERS = {
    bold: { open: "**", close: "**" },
    italic: { open: "_", close: "_" },
    strikethrough: { open: "~~", close: "~~" },
    code: { open: "`", close: "`" },
    code_block: { open: "```\n", close: "```" },
};
function convertMarkdownTables(markdown, mode) {
    if (!markdown || mode === "off") {
        return markdown;
    }
    const effectiveMode = mode === "block" ? "code" : mode;
    const { ir, hasTables } = (0, ir_js_1.markdownToIRWithMeta)(markdown, {
        linkify: false,
        autolink: false,
        headingStyle: "none",
        blockquotePrefix: "",
        tableMode: effectiveMode,
    });
    if (!hasTables) {
        return markdown;
    }
    return (0, render_js_1.renderMarkdownWithMarkers)(ir, {
        styleMarkers: MARKDOWN_STYLE_MARKERS,
        escapeText: (text) => text,
        buildLink: (link, text) => {
            const href = link.href.trim();
            if (!href) {
                return null;
            }
            const label = text.slice(link.start, link.end);
            if (!label) {
                return null;
            }
            return { start: link.start, end: link.end, open: "[", close: `](${href})` };
        },
    });
}
