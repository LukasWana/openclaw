"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HyperlinkMarkdown = void 0;
const pi_tui_1 = require("@mariozechner/pi-tui");
const osc8_hyperlinks_js_1 = require("../osc8-hyperlinks.js");
/**
 * Wrapper around pi-tui's Markdown component that adds OSC 8 terminal
 * hyperlinks to rendered output, making URLs clickable even when broken
 * across multiple lines by word wrapping.
 */
class HyperlinkMarkdown {
    constructor(text, paddingX, paddingY, theme, options) {
        this.inner = new pi_tui_1.Markdown(text, paddingX, paddingY, theme, options);
        this.urls = (0, osc8_hyperlinks_js_1.extractUrls)(text);
    }
    render(width) {
        return (0, osc8_hyperlinks_js_1.addOsc8Hyperlinks)(this.inner.render(width), this.urls);
    }
    setText(text) {
        this.inner.setText(text);
        this.urls = (0, osc8_hyperlinks_js_1.extractUrls)(text);
    }
    invalidate() {
        this.inner.invalidate();
    }
}
exports.HyperlinkMarkdown = HyperlinkMarkdown;
