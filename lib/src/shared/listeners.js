"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notifyListeners = notifyListeners;
exports.registerListener = registerListener;
function notifyListeners(listeners, event, onError) {
    for (const listener of listeners) {
        try {
            listener(event);
        }
        catch (error) {
            onError?.(error);
        }
    }
}
function registerListener(listeners, listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
