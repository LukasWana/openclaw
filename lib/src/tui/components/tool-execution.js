"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ToolExecutionComponent = void 0;
const pi_tui_1 = require("@mariozechner/pi-tui");
const tool_display_js_1 = require("../../agents/tool-display.js");
const theme_js_1 = require("../theme/theme.js");
const tui_formatters_js_1 = require("../tui-formatters.js");
const PREVIEW_LINES = 12;
function formatArgs(toolName, args) {
    const display = (0, tool_display_js_1.resolveToolDisplay)({ name: toolName, args });
    const detail = (0, tool_display_js_1.formatToolDetail)(display);
    if (detail) {
        return (0, tui_formatters_js_1.sanitizeRenderableText)(detail);
    }
    if (!args || typeof args !== "object") {
        return "";
    }
    try {
        return (0, tui_formatters_js_1.sanitizeRenderableText)(JSON.stringify(args));
    }
    catch {
        return "";
    }
}
function extractText(result) {
    if (!result?.content) {
        return "";
    }
    const lines = [];
    for (const entry of result.content) {
        if (entry.type === "text" && entry.text) {
            lines.push((0, tui_formatters_js_1.sanitizeRenderableText)(entry.text));
        }
        else if (entry.type === "image") {
            const mime = entry.mimeType ?? "image";
            const size = entry.bytes ? ` ${Math.round(entry.bytes / 1024)}kb` : "";
            const omitted = entry.omitted ? " (omitted)" : "";
            lines.push(`[${mime}${size}${omitted}]`);
        }
    }
    return lines.join("\n").trim();
}
class ToolExecutionComponent extends pi_tui_1.Container {
    constructor(toolName, args) {
        super();
        this.expanded = false;
        this.isError = false;
        this.isPartial = true;
        this.toolName = toolName;
        this.args = args;
        this.box = new pi_tui_1.Box(1, 1, (line) => theme_js_1.theme.toolPendingBg(line));
        this.header = new pi_tui_1.Text("", 0, 0);
        this.argsLine = new pi_tui_1.Text("", 0, 0);
        this.output = new pi_tui_1.Markdown("", 0, 0, theme_js_1.markdownTheme, {
            color: (line) => theme_js_1.theme.toolOutput(line),
        });
        this.addChild(new pi_tui_1.Spacer(1));
        this.addChild(this.box);
        this.box.addChild(this.header);
        this.box.addChild(this.argsLine);
        this.box.addChild(this.output);
        this.refresh();
    }
    setArgs(args) {
        this.args = args;
        this.refresh();
    }
    setExpanded(expanded) {
        this.expanded = expanded;
        this.refresh();
    }
    setResult(result, opts) {
        this.result = result;
        this.isPartial = false;
        this.isError = Boolean(opts?.isError);
        this.refresh();
    }
    setPartialResult(result) {
        this.result = result;
        this.isPartial = true;
        this.refresh();
    }
    refresh() {
        const bg = this.isPartial
            ? theme_js_1.theme.toolPendingBg
            : this.isError
                ? theme_js_1.theme.toolErrorBg
                : theme_js_1.theme.toolSuccessBg;
        this.box.setBgFn((line) => bg(line));
        const display = (0, tool_display_js_1.resolveToolDisplay)({
            name: this.toolName,
            args: this.args,
        });
        const title = `${display.emoji} ${display.label}${this.isPartial ? " (running)" : ""}`;
        this.header.setText(theme_js_1.theme.toolTitle(theme_js_1.theme.bold(title)));
        const argLine = formatArgs(this.toolName, this.args);
        this.argsLine.setText(argLine ? theme_js_1.theme.dim(argLine) : theme_js_1.theme.dim(" "));
        const raw = extractText(this.result);
        const text = raw || (this.isPartial ? "…" : "");
        if (!this.expanded && text) {
            const lines = text.split("\n");
            const preview = lines.length > PREVIEW_LINES ? `${lines.slice(0, PREVIEW_LINES).join("\n")}\n…` : text;
            this.output.setText(preview);
        }
        else {
            this.output.setText(text);
        }
    }
}
exports.ToolExecutionComponent = ToolExecutionComponent;
