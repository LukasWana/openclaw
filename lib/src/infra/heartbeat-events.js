"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveIndicatorType = resolveIndicatorType;
exports.emitHeartbeatEvent = emitHeartbeatEvent;
exports.onHeartbeatEvent = onHeartbeatEvent;
exports.getLastHeartbeatEvent = getLastHeartbeatEvent;
exports.resetHeartbeatEventsForTest = resetHeartbeatEventsForTest;
const global_singleton_js_1 = require("../shared/global-singleton.js");
const listeners_js_1 = require("../shared/listeners.js");
function resolveIndicatorType(status) {
    switch (status) {
        case "ok-empty":
        case "ok-token":
            return "ok";
        case "sent":
            return "alert";
        case "failed":
            return "error";
        case "skipped":
            return undefined;
    }
    throw new Error("Unsupported heartbeat status");
}
const HEARTBEAT_EVENT_STATE_KEY = Symbol.for("openclaw.heartbeatEvents.state");
const state = (0, global_singleton_js_1.resolveGlobalSingleton)(HEARTBEAT_EVENT_STATE_KEY, () => ({
    lastHeartbeat: null,
    listeners: new Set(),
}));
function emitHeartbeatEvent(evt) {
    const enriched = { ts: Date.now(), ...evt };
    state.lastHeartbeat = enriched;
    (0, listeners_js_1.notifyListeners)(state.listeners, enriched);
}
function onHeartbeatEvent(listener) {
    return (0, listeners_js_1.registerListener)(state.listeners, listener);
}
function getLastHeartbeatEvent() {
    return state.lastHeartbeat;
}
function resetHeartbeatEventsForTest() {
    state.lastHeartbeat = null;
    state.listeners.clear();
}
