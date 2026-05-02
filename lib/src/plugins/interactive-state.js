"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPluginInteractiveHandlersState = getPluginInteractiveHandlersState;
exports.getPluginInteractiveCallbackDedupeState = getPluginInteractiveCallbackDedupeState;
exports.claimPluginInteractiveCallbackDedupe = claimPluginInteractiveCallbackDedupe;
exports.commitPluginInteractiveCallbackDedupe = commitPluginInteractiveCallbackDedupe;
exports.releasePluginInteractiveCallbackDedupe = releasePluginInteractiveCallbackDedupe;
exports.clearPluginInteractiveHandlersState = clearPluginInteractiveHandlersState;
const dedupe_js_1 = require("../infra/dedupe.js");
const global_singleton_js_1 = require("../shared/global-singleton.js");
const PLUGIN_INTERACTIVE_STATE_KEY = Symbol.for("openclaw.pluginInteractiveState");
function getState() {
    return (0, global_singleton_js_1.resolveGlobalSingleton)(PLUGIN_INTERACTIVE_STATE_KEY, () => ({
        interactiveHandlers: new Map(),
        callbackDedupe: (0, dedupe_js_1.resolveGlobalDedupeCache)(Symbol.for("openclaw.pluginInteractiveCallbackDedupe"), {
            ttlMs: 5 * 60000,
            maxSize: 4096,
        }),
        inflightCallbackDedupe: new Set(),
    }));
}
function getPluginInteractiveHandlersState() {
    return getState().interactiveHandlers;
}
function getPluginInteractiveCallbackDedupeState() {
    return getState().callbackDedupe;
}
function claimPluginInteractiveCallbackDedupe(dedupeKey, now = Date.now()) {
    if (!dedupeKey) {
        return true;
    }
    const state = getState();
    if (state.inflightCallbackDedupe.has(dedupeKey) || state.callbackDedupe.peek(dedupeKey, now)) {
        return false;
    }
    state.inflightCallbackDedupe.add(dedupeKey);
    return true;
}
function commitPluginInteractiveCallbackDedupe(dedupeKey, now = Date.now()) {
    if (!dedupeKey) {
        return;
    }
    const state = getState();
    state.inflightCallbackDedupe.delete(dedupeKey);
    state.callbackDedupe.check(dedupeKey, now);
}
function releasePluginInteractiveCallbackDedupe(dedupeKey) {
    if (!dedupeKey) {
        return;
    }
    getState().inflightCallbackDedupe.delete(dedupeKey);
}
function clearPluginInteractiveHandlersState() {
    getPluginInteractiveHandlersState().clear();
    getPluginInteractiveCallbackDedupeState().clear();
    getState().inflightCallbackDedupe.clear();
}
