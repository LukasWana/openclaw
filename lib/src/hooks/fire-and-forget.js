"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fireAndForgetHook = fireAndForgetHook;
const globals_js_1 = require("../globals.js");
function fireAndForgetHook(task, label, logger = globals_js_1.logVerbose) {
    void task.catch((err) => {
        logger(`${label}: ${String(err)}`);
    });
}
