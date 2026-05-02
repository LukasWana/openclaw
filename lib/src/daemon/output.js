"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toPosixPath = void 0;
exports.formatLine = formatLine;
exports.writeFormattedLines = writeFormattedLines;
const theme_js_1 = require("../terminal/theme.js");
const toPosixPath = (value) => value.replace(/\\/g, "/");
exports.toPosixPath = toPosixPath;
function formatLine(label, value) {
    const rich = (0, theme_js_1.isRich)();
    return `${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, `${label}:`)} ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.command, value)}`;
}
function writeFormattedLines(stdout, lines, opts) {
    if (opts?.leadingBlankLine) {
        stdout.write("\n");
    }
    for (const line of lines) {
        stdout.write(`${formatLine(line.label, line.value)}\n`);
    }
}
