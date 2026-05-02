"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRuntimeLogging = createRuntimeLogging;
const globals_js_1 = require("../../globals.js");
const logging_js_1 = require("../../logging.js");
const levels_js_1 = require("../../logging/levels.js");
function createRuntimeLogging() {
    return {
        shouldLogVerbose: globals_js_1.shouldLogVerbose,
        getChildLogger: (bindings, opts) => {
            const logger = (0, logging_js_1.getChildLogger)(bindings, {
                level: opts?.level ? (0, levels_js_1.normalizeLogLevel)(opts.level) : undefined,
            });
            return {
                debug: (message) => logger.debug?.(message),
                info: (message) => logger.info(message),
                warn: (message) => logger.warn(message),
                error: (message) => logger.error(message),
            };
        },
    };
}
