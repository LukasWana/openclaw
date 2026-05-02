"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveDaemonContainerContext = resolveDaemonContainerContext;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveDaemonContainerContext(env = process.env) {
    return ((0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_CONTAINER_HINT) ||
        (0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_CONTAINER) ||
        null);
}
