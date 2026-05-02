"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMainSessionKeyFromConfig = resolveMainSessionKeyFromConfig;
const io_js_1 = require("../io.js");
const main_session_js_1 = require("./main-session.js");
function resolveMainSessionKeyFromConfig() {
    return (0, main_session_js_1.resolveMainSessionKey)((0, io_js_1.loadConfig)());
}
