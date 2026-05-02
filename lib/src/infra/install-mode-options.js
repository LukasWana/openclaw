"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveInstallModeOptions = resolveInstallModeOptions;
exports.resolveTimedInstallModeOptions = resolveTimedInstallModeOptions;
function resolveInstallModeOptions(params, defaultLogger) {
    return {
        logger: params.logger ?? defaultLogger,
        mode: params.mode ?? "install",
        dryRun: params.dryRun ?? false,
    };
}
function resolveTimedInstallModeOptions(params, defaultLogger, defaultTimeoutMs = 120000) {
    return {
        ...resolveInstallModeOptions(params, defaultLogger),
        timeoutMs: params.timeoutMs ?? defaultTimeoutMs,
    };
}
