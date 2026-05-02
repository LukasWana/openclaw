"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.wrapUntrustedFileContent = wrapUntrustedFileContent;
const external_content_js_1 = require("../security/external-content.js");
function wrapUntrustedFileContent(content) {
    return (0, external_content_js_1.wrapExternalContent)(content, {
        source: "unknown",
        includeWarning: false,
    });
}
