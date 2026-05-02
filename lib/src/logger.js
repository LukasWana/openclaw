"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logInfo = logInfo;
exports.logWarn = logWarn;
exports.logSuccess = logSuccess;
exports.logError = logError;
exports.logDebug = logDebug;
const global_state_js_1 = require("./global-state.js");
const logger_js_1 = require("./logging/logger.js");
const subsystem_js_1 = require("./logging/subsystem.js");
const runtime_js_1 = require("./runtime.js");
const theme_js_1 = require("./terminal/theme.js");
const subsystemPrefixRe = /^([a-z][a-z0-9-]{1,20}):\s+(.*)$/i;
function splitSubsystem(message) {
    const match = message.match(subsystemPrefixRe);
    if (!match) {
        return null;
    }
    const [, subsystem, rest] = match;
    return { subsystem, rest };
}
function logWithSubsystem(params) {
    const parsed = params.runtime === runtime_js_1.defaultRuntime ? splitSubsystem(params.message) : null;
    if (parsed) {
        (0, subsystem_js_1.createSubsystemLogger)(parsed.subsystem)[params.subsystemMethod](parsed.rest);
        return;
    }
    params.runtime[params.runtimeMethod](params.runtimeFormatter(params.message));
    (0, logger_js_1.getLogger)()[params.loggerMethod](params.message);
}
const info = theme_js_1.theme.info;
const warn = theme_js_1.theme.warn;
const success = theme_js_1.theme.success;
const danger = theme_js_1.theme.error;
function logInfo(message, runtime = runtime_js_1.defaultRuntime) {
    logWithSubsystem({
        message,
        runtime,
        runtimeMethod: "log",
        runtimeFormatter: info,
        loggerMethod: "info",
        subsystemMethod: "info",
    });
}
function logWarn(message, runtime = runtime_js_1.defaultRuntime) {
    logWithSubsystem({
        message,
        runtime,
        runtimeMethod: "log",
        runtimeFormatter: warn,
        loggerMethod: "warn",
        subsystemMethod: "warn",
    });
}
function logSuccess(message, runtime = runtime_js_1.defaultRuntime) {
    logWithSubsystem({
        message,
        runtime,
        runtimeMethod: "log",
        runtimeFormatter: success,
        loggerMethod: "info",
        subsystemMethod: "info",
    });
}
function logError(message, runtime = runtime_js_1.defaultRuntime) {
    logWithSubsystem({
        message,
        runtime,
        runtimeMethod: "error",
        runtimeFormatter: danger,
        loggerMethod: "error",
        subsystemMethod: "error",
    });
}
function logDebug(message) {
    // Always emit to file logger (level-filtered); console only when verbose.
    (0, logger_js_1.getLogger)().debug(message);
    if ((0, global_state_js_1.isVerbose)()) {
        console.log(theme_js_1.theme.muted(message));
    }
}
