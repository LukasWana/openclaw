"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCliProvider = isCliProvider;
const cli_backends_runtime_js_1 = require("../plugins/cli-backends.runtime.js");
const setup_registry_runtime_js_1 = require("../plugins/setup-registry.runtime.js");
const model_selection_normalize_js_1 = require("./model-selection-normalize.js");
function isCliProvider(provider, cfg) {
    const normalized = (0, model_selection_normalize_js_1.normalizeProviderId)(provider);
    const backends = cfg?.agents?.defaults?.cliBackends ?? {};
    if (Object.keys(backends).some((key) => (0, model_selection_normalize_js_1.normalizeProviderId)(key) === normalized)) {
        return true;
    }
    const cliBackends = (0, cli_backends_runtime_js_1.resolveRuntimeCliBackends)();
    if (cliBackends.some((backend) => (0, model_selection_normalize_js_1.normalizeProviderId)(backend.id) === normalized)) {
        return true;
    }
    if ((0, setup_registry_runtime_js_1.resolvePluginSetupCliBackendRuntime)({ backend: normalized })) {
        return true;
    }
    return false;
}
