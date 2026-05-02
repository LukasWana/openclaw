"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CONTEXT_WINDOW_RUNTIME_STATE = void 0;
exports.resetContextWindowCacheForTest = resetContextWindowCacheForTest;
const context_cache_js_1 = require("./context-cache.js");
const CONTEXT_WINDOW_RUNTIME_STATE_KEY = Symbol.for("openclaw.contextWindowRuntimeState");
exports.CONTEXT_WINDOW_RUNTIME_STATE = (() => {
    const globalState = globalThis;
    if (!globalState[CONTEXT_WINDOW_RUNTIME_STATE_KEY]) {
        globalState[CONTEXT_WINDOW_RUNTIME_STATE_KEY] = {
            loadPromise: null,
            configuredConfig: undefined,
            configLoadFailures: 0,
            nextConfigLoadAttemptAtMs: 0,
            modelsConfigRuntimePromise: undefined,
        };
    }
    return globalState[CONTEXT_WINDOW_RUNTIME_STATE_KEY];
})();
function resetContextWindowCacheForTest() {
    exports.CONTEXT_WINDOW_RUNTIME_STATE.loadPromise = null;
    exports.CONTEXT_WINDOW_RUNTIME_STATE.configuredConfig = undefined;
    exports.CONTEXT_WINDOW_RUNTIME_STATE.configLoadFailures = 0;
    exports.CONTEXT_WINDOW_RUNTIME_STATE.nextConfigLoadAttemptAtMs = 0;
    exports.CONTEXT_WINDOW_RUNTIME_STATE.modelsConfigRuntimePromise = undefined;
    context_cache_js_1.MODEL_CONTEXT_TOKEN_CACHE.clear();
}
