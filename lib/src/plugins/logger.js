"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPluginLoaderLogger = createPluginLoaderLogger;
function createPluginLoaderLogger(logger) {
    return {
        info: (msg) => logger.info(msg),
        warn: (msg) => logger.warn(msg),
        error: (msg) => logger.error(msg),
        debug: (msg) => logger.debug?.(msg),
    };
}
