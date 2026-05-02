"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatHelpExample = formatHelpExample;
exports.formatHelpExampleLine = formatHelpExampleLine;
exports.formatHelpExamples = formatHelpExamples;
exports.formatHelpExampleGroup = formatHelpExampleGroup;
const theme_js_1 = require("../terminal/theme.js");
function formatHelpExample(command, description) {
    return `  ${theme_js_1.theme.command(command)}\n    ${theme_js_1.theme.muted(description)}`;
}
function formatHelpExampleLine(command, description) {
    if (!description) {
        return `  ${theme_js_1.theme.command(command)}`;
    }
    return `  ${theme_js_1.theme.command(command)} ${theme_js_1.theme.muted(`# ${description}`)}`;
}
function formatHelpExamples(examples, inline = false) {
    const formatter = inline ? formatHelpExampleLine : formatHelpExample;
    return examples.map(([command, description]) => formatter(command, description)).join("\n");
}
function formatHelpExampleGroup(label, examples, inline = false) {
    return `${theme_js_1.theme.muted(label)}\n${formatHelpExamples(examples, inline)}`;
}
