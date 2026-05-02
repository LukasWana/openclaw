"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AssistantMessageComponent = void 0;
const pi_tui_1 = require("@mariozechner/pi-tui");
const theme_js_1 = require("../theme/theme.js");
const hyperlink_markdown_js_1 = require("./hyperlink-markdown.js");
class AssistantMessageComponent extends pi_tui_1.Container {
    constructor(text) {
        super();
        this.body = new hyperlink_markdown_js_1.HyperlinkMarkdown(text, 0, 0, theme_js_1.markdownTheme, {
            // Keep assistant body text in terminal default foreground so contrast
            // follows the user's terminal theme (dark or light).
            color: (line) => theme_js_1.theme.assistantText(line),
        });
        this.addChild(new pi_tui_1.Spacer(1));
        this.addChild(this.body);
    }
    setText(text) {
        this.body.setText(text);
    }
}
exports.AssistantMessageComponent = AssistantMessageComponent;
