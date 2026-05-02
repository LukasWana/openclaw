"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActiveMemorySearchManager = getActiveMemorySearchManager;
exports.resolveActiveMemoryBackendConfig = resolveActiveMemoryBackendConfig;
exports.closeActiveMemorySearchManagers = closeActiveMemorySearchManagers;
const loader_js_1 = require("./loader.js");
const memory_state_js_1 = require("./memory-state.js");
const load_context_js_1 = require("./runtime/load-context.js");
function ensureMemoryRuntime(cfg) {
    const current = (0, memory_state_js_1.getMemoryRuntime)();
    if (current || !cfg) {
        return current;
    }
    (0, loader_js_1.resolveRuntimePluginRegistry)((0, load_context_js_1.buildPluginRuntimeLoadOptions)((0, load_context_js_1.resolvePluginRuntimeLoadContext)({ config: cfg })));
    return (0, memory_state_js_1.getMemoryRuntime)();
}
async function getActiveMemorySearchManager(params) {
    const runtime = ensureMemoryRuntime(params.cfg);
    if (!runtime) {
        return { manager: null, error: "memory plugin unavailable" };
    }
    return await runtime.getMemorySearchManager(params);
}
function resolveActiveMemoryBackendConfig(params) {
    return ensureMemoryRuntime(params.cfg)?.resolveMemoryBackendConfig(params) ?? null;
}
async function closeActiveMemorySearchManagers(cfg) {
    void cfg;
    const runtime = (0, memory_state_js_1.getMemoryRuntime)();
    await runtime?.closeAllMemorySearchManagers?.();
}
