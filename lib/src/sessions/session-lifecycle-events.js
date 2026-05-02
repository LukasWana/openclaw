"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onSessionLifecycleEvent = onSessionLifecycleEvent;
exports.emitSessionLifecycleEvent = emitSessionLifecycleEvent;
const SESSION_LIFECYCLE_LISTENERS = new Set();
function onSessionLifecycleEvent(listener) {
    SESSION_LIFECYCLE_LISTENERS.add(listener);
    return () => {
        SESSION_LIFECYCLE_LISTENERS.delete(listener);
    };
}
function emitSessionLifecycleEvent(event) {
    for (const listener of SESSION_LIFECYCLE_LISTENERS) {
        try {
            listener(event);
        }
        catch {
            // Best-effort, do not propagate listener errors.
        }
    }
}
