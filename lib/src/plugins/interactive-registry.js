"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginInteractiveNamespaceMatch = resolvePluginInteractiveNamespaceMatch;
exports.registerPluginInteractiveHandler = registerPluginInteractiveHandler;
exports.clearPluginInteractiveHandlers = clearPluginInteractiveHandlers;
exports.clearPluginInteractiveHandlersForPlugin = clearPluginInteractiveHandlersForPlugin;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const interactive_shared_js_1 = require("./interactive-shared.js");
const interactive_state_js_1 = require("./interactive-state.js");
function resolvePluginInteractiveNamespaceMatch(channel, data) {
    return (0, interactive_shared_js_1.resolvePluginInteractiveMatch)({
        interactiveHandlers: (0, interactive_state_js_1.getPluginInteractiveHandlersState)(),
        channel,
        data,
    });
}
function registerPluginInteractiveHandler(pluginId, registration, opts) {
    const interactiveHandlers = (0, interactive_state_js_1.getPluginInteractiveHandlersState)();
    const namespace = (0, interactive_shared_js_1.normalizePluginInteractiveNamespace)(registration.namespace);
    const validationError = (0, interactive_shared_js_1.validatePluginInteractiveNamespace)(namespace);
    if (validationError) {
        return { ok: false, error: validationError };
    }
    const key = (0, interactive_shared_js_1.toPluginInteractiveRegistryKey)(registration.channel, namespace);
    const existing = interactiveHandlers.get(key);
    if (existing) {
        return {
            ok: false,
            error: `Interactive handler namespace "${namespace}" already registered by plugin "${existing.pluginId}"`,
        };
    }
    interactiveHandlers.set(key, {
        ...registration,
        namespace,
        channel: (0, string_coerce_js_1.normalizeOptionalLowercaseString)(registration.channel) ?? "",
        pluginId,
        pluginName: opts?.pluginName,
        pluginRoot: opts?.pluginRoot,
    });
    return { ok: true };
}
function clearPluginInteractiveHandlers() {
    (0, interactive_state_js_1.clearPluginInteractiveHandlersState)();
}
function clearPluginInteractiveHandlersForPlugin(pluginId) {
    const interactiveHandlers = (0, interactive_state_js_1.getPluginInteractiveHandlersState)();
    for (const [key, value] of interactiveHandlers.entries()) {
        if (value.pluginId === pluginId) {
            interactiveHandlers.delete(key);
        }
    }
}
