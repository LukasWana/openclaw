"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCompactionSafeguardRuntime = exports.setCompactionSafeguardRuntime = void 0;
exports.setCompactionSafeguardCancelReason = setCompactionSafeguardCancelReason;
exports.consumeCompactionSafeguardCancelReason = consumeCompactionSafeguardCancelReason;
const session_manager_runtime_registry_js_1 = require("./session-manager-runtime-registry.js");
const registry = (0, session_manager_runtime_registry_js_1.createSessionManagerRuntimeRegistry)();
exports.setCompactionSafeguardRuntime = registry.set;
exports.getCompactionSafeguardRuntime = registry.get;
function setCompactionSafeguardCancelReason(sessionManager, reason) {
    const current = (0, exports.getCompactionSafeguardRuntime)(sessionManager);
    const trimmed = reason?.trim();
    if (!current) {
        if (!trimmed) {
            return;
        }
        (0, exports.setCompactionSafeguardRuntime)(sessionManager, { cancelReason: trimmed });
        return;
    }
    const next = { ...current };
    if (trimmed) {
        next.cancelReason = trimmed;
    }
    else {
        delete next.cancelReason;
    }
    (0, exports.setCompactionSafeguardRuntime)(sessionManager, next);
}
function consumeCompactionSafeguardCancelReason(sessionManager) {
    const current = (0, exports.getCompactionSafeguardRuntime)(sessionManager);
    const reason = current?.cancelReason?.trim();
    if (!reason) {
        return null;
    }
    const next = { ...current };
    delete next.cancelReason;
    (0, exports.setCompactionSafeguardRuntime)(sessionManager, Object.keys(next).length > 0 ? next : null);
    return reason;
}
