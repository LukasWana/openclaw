"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionStoreTargets = void 0;
exports.resolveSessionStoreTargetsOrExit = resolveSessionStoreTargetsOrExit;
const sessions_js_1 = require("../config/sessions.js");
Object.defineProperty(exports, "resolveSessionStoreTargets", { enumerable: true, get: function () { return sessions_js_1.resolveSessionStoreTargets; } });
const errors_js_1 = require("../infra/errors.js");
function resolveSessionStoreTargetsOrExit(params) {
    try {
        return (0, sessions_js_1.resolveSessionStoreTargets)(params.cfg, params.opts);
    }
    catch (error) {
        params.runtime.error((0, errors_js_1.formatErrorMessage)(error));
        params.runtime.exit(1);
        return null;
    }
}
