"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.configureEmbeddedAttemptHttpRuntime = configureEmbeddedAttemptHttpRuntime;
const undici_global_dispatcher_js_1 = require("../../../infra/net/undici-global-dispatcher.js");
function configureEmbeddedAttemptHttpRuntime(params) {
    // Proxy bootstrap must happen before timeout tuning so the timeouts wrap the
    // active EnvHttpProxyAgent instead of being replaced by a bare proxy dispatcher.
    (0, undici_global_dispatcher_js_1.ensureGlobalUndiciEnvProxyDispatcher)();
    (0, undici_global_dispatcher_js_1.ensureGlobalUndiciStreamTimeouts)({ timeoutMs: params.timeoutMs });
}
