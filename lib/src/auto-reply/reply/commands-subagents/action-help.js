"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSubagentsHelpAction = handleSubagentsHelpAction;
const shared_js_1 = require("./shared.js");
function handleSubagentsHelpAction() {
    return (0, shared_js_1.stopWithText)((0, shared_js_1.buildSubagentsHelp)());
}
