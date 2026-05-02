"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserMessageComponent = void 0;
const theme_js_1 = require("../theme/theme.js");
const markdown_message_js_1 = require("./markdown-message.js");
class UserMessageComponent extends markdown_message_js_1.MarkdownMessageComponent {
    constructor(text) {
        super(text, 1, {
            bgColor: (line) => theme_js_1.theme.userBg(line),
            color: (line) => theme_js_1.theme.userText(line),
        });
    }
}
exports.UserMessageComponent = UserMessageComponent;
