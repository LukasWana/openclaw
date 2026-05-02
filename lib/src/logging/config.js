"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldSkipMutatingLoggingConfigRead = shouldSkipMutatingLoggingConfigRead;
exports.readLoggingConfig = readLoggingConfig;
const argv_js_1 = require("../cli/argv.js");
const node_require_js_1 = require("./node-require.js");
const requireConfig = (0, node_require_js_1.resolveNodeRequireFromMeta)(import.meta.url);
function shouldSkipMutatingLoggingConfigRead(argv = process.argv) {
    const [primary, secondary] = (0, argv_js_1.getCommandPathWithRootOptions)(argv, 2);
    return primary === "config" && (secondary === "schema" || secondary === "validate");
}
function readLoggingConfig() {
    if (shouldSkipMutatingLoggingConfigRead()) {
        return undefined;
    }
    try {
        const loaded = requireConfig?.("../config/config.js");
        const parsed = loaded?.loadConfig?.();
        const logging = parsed?.logging;
        if (!logging || typeof logging !== "object" || Array.isArray(logging)) {
            return undefined;
        }
        return logging;
    }
    catch {
        return undefined;
    }
}
