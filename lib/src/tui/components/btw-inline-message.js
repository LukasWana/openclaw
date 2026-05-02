"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BtwInlineMessage = void 0;
const pi_tui_1 = require("@mariozechner/pi-tui");
const theme_js_1 = require("../theme/theme.js");
const assistant_message_js_1 = require("./assistant-message.js");
class BtwInlineMessage extends pi_tui_1.Container {
    constructor(params) {
        super();
        this.setResult(params);
    }
    setResult(params) {
        this.clear();
        this.addChild(new pi_tui_1.Spacer(1));
        this.addChild(new pi_tui_1.Text(theme_js_1.theme.header(`BTW: ${params.question}`), 1, 0));
        if (params.isError) {
            this.addChild(new pi_tui_1.Text(theme_js_1.theme.error(params.text), 1, 0));
        }
        else {
            this.addChild(new assistant_message_js_1.AssistantMessageComponent(params.text));
        }
        this.addChild(new pi_tui_1.Text(theme_js_1.theme.dim("Press Enter or Esc to dismiss"), 1, 0));
    }
}
exports.BtwInlineMessage = BtwInlineMessage;
