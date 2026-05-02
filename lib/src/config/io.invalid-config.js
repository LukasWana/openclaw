"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatInvalidConfigDetails = formatInvalidConfigDetails;
exports.formatInvalidConfigLogMessage = formatInvalidConfigLogMessage;
exports.logInvalidConfigOnce = logInvalidConfigOnce;
exports.createInvalidConfigError = createInvalidConfigError;
exports.throwInvalidConfig = throwInvalidConfig;
const safe_text_js_1 = require("../terminal/safe-text.js");
function formatInvalidConfigDetails(issues) {
    return issues
        .map((issue) => `- ${(0, safe_text_js_1.sanitizeTerminalText)(issue.path || "<root>")}: ${(0, safe_text_js_1.sanitizeTerminalText)(issue.message)}`)
        .join("\n");
}
function formatInvalidConfigLogMessage(configPath, details) {
    return `Invalid config at ${configPath}:\\n${details}`;
}
function logInvalidConfigOnce(params) {
    if (params.loggedConfigPaths.has(params.configPath)) {
        return;
    }
    params.loggedConfigPaths.add(params.configPath);
    params.logger.error(formatInvalidConfigLogMessage(params.configPath, params.details));
}
function createInvalidConfigError(configPath, details) {
    const error = new Error(`Invalid config at ${configPath}:\n${details}`);
    error.code = "INVALID_CONFIG";
    error.details = details;
    return error;
}
function throwInvalidConfig(params) {
    const details = formatInvalidConfigDetails(params.issues);
    logInvalidConfigOnce({
        configPath: params.configPath,
        details,
        logger: params.logger,
        loggedConfigPaths: params.loggedConfigPaths,
    });
    throw createInvalidConfigError(params.configPath, details);
}
