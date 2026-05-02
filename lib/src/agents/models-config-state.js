"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MODELS_JSON_STATE = void 0;
exports.resetModelsJsonReadyCacheForTest = resetModelsJsonReadyCacheForTest;
const MODELS_JSON_STATE_KEY = Symbol.for("openclaw.modelsJsonState");
exports.MODELS_JSON_STATE = (() => {
    const globalState = globalThis;
    if (!globalState[MODELS_JSON_STATE_KEY]) {
        globalState[MODELS_JSON_STATE_KEY] = {
            writeLocks: new Map(),
            readyCache: new Map(),
        };
    }
    return globalState[MODELS_JSON_STATE_KEY];
})();
function resetModelsJsonReadyCacheForTest() {
    exports.MODELS_JSON_STATE.writeLocks.clear();
    exports.MODELS_JSON_STATE.readyCache.clear();
}
