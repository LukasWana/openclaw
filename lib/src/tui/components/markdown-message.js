"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MarkdownMessageComponent = void 0;
const pi_tui_1 = require("@mariozechner/pi-tui");
const theme_js_1 = require("../theme/theme.js");
const hyperlink_markdown_js_1 = require("./hyperlink-markdown.js");
class MarkdownMessageComponent extends pi_tui_1.Container {
    constructor(text, y, options) {
        super();
        this.body = new hyperlink_markdown_js_1.HyperlinkMarkdown(text, 0, y, theme_js_1.markdownTheme, options);
        this.addChild(new pi_tui_1.Spacer(1));
        this.addChild(this.body);
    }
    setText(text) {
        this.body.setText(text);
    }
}
exports.MarkdownMessageComponent = MarkdownMessageComponent;
