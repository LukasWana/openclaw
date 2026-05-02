"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.danger = exports.info = exports.warn = exports.success = exports.setYes = exports.setVerbose = exports.isYes = exports.isVerbose = void 0;
exports.shouldLogVerbose = shouldLogVerbose;
exports.logVerbose = logVerbose;
exports.logVerboseConsole = logVerboseConsole;
var global_state_js_1 = require("./global-state.js");
Object.defineProperty(exports, "isVerbose", { enumerable: true, get: function () { return global_state_js_1.isVerbose; } });
Object.defineProperty(exports, "isYes", { enumerable: true, get: function () { return global_state_js_1.isYes; } });
Object.defineProperty(exports, "setVerbose", { enumerable: true, get: function () { return global_state_js_1.setVerbose; } });
Object.defineProperty(exports, "setYes", { enumerable: true, get: function () { return global_state_js_1.setYes; } });
const global_state_js_2 = require("./global-state.js");
const logger_js_1 = require("./logging/logger.js");
const theme_js_1 = require("./terminal/theme.js");
function shouldLogVerbose() {
    return (0, global_state_js_2.isVerbose)() || (0, logger_js_1.isFileLogLevelEnabled)("debug");
}
function logVerbose(message) {
    if (!shouldLogVerbose()) {
        return;
    }
    try {
        (0, logger_js_1.getLogger)().debug({ message }, "verbose");
    }
    catch {
        // ignore logger failures to avoid breaking verbose printing
    }
    if (!(0, global_state_js_2.isVerbose)()) {
        return;
    }
    console.log(theme_js_1.theme.muted(message));
}
function logVerboseConsole(message) {
    if (!(0, global_state_js_2.isVerbose)()) {
        return;
    }
    console.log(theme_js_1.theme.muted(message));
}
exports.success = theme_js_1.theme.success;
exports.warn = theme_js_1.theme.warn;
exports.info = theme_js_1.theme.info;
exports.danger = theme_js_1.theme.error;
