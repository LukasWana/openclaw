"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.registerAcpRuntimeBackend = registerAcpRuntimeBackend;
exports.unregisterAcpRuntimeBackend = unregisterAcpRuntimeBackend;
exports.getAcpRuntimeBackend = getAcpRuntimeBackend;
exports.requireAcpRuntimeBackend = requireAcpRuntimeBackend;
const global_singleton_js_1 = require("../../shared/global-singleton.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const errors_js_1 = require("./errors.js");
const ACP_RUNTIME_REGISTRY_STATE_KEY = Symbol.for("openclaw.acpRuntimeRegistryState");
function resolveAcpRuntimeRegistryGlobalState() {
    return (0, global_singleton_js_1.resolveGlobalSingleton)(ACP_RUNTIME_REGISTRY_STATE_KEY, () => ({
        backendsById: new Map(),
    }));
}
const ACP_BACKENDS_BY_ID = resolveAcpRuntimeRegistryGlobalState().backendsById;
function isBackendHealthy(backend) {
    if (!backend.healthy) {
        return true;
    }
    try {
        return backend.healthy();
    }
    catch {
        return false;
    }
}
function registerAcpRuntimeBackend(backend) {
    const id = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(backend.id) || "";
    if (!id) {
        throw new Error("ACP runtime backend id is required");
    }
    if (!backend.runtime) {
        throw new Error(`ACP runtime backend "${id}" is missing runtime implementation`);
    }
    ACP_BACKENDS_BY_ID.set(id, {
        ...backend,
        id,
    });
}
function unregisterAcpRuntimeBackend(id) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(id) || "";
    if (!normalized) {
        return;
    }
    ACP_BACKENDS_BY_ID.delete(normalized);
}
function getAcpRuntimeBackend(id) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(id) || "";
    if (normalized) {
        return ACP_BACKENDS_BY_ID.get(normalized) ?? null;
    }
    if (ACP_BACKENDS_BY_ID.size === 0) {
        return null;
    }
    for (const backend of ACP_BACKENDS_BY_ID.values()) {
        if (isBackendHealthy(backend)) {
            return backend;
        }
    }
    return ACP_BACKENDS_BY_ID.values().next().value ?? null;
}
function requireAcpRuntimeBackend(id) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(id) || "";
    const backend = getAcpRuntimeBackend(normalized || undefined);
    if (!backend) {
        throw new errors_js_1.AcpRuntimeError("ACP_BACKEND_MISSING", "ACP runtime backend is not configured. Install and enable the acpx runtime plugin.");
    }
    if (!isBackendHealthy(backend)) {
        throw new errors_js_1.AcpRuntimeError("ACP_BACKEND_UNAVAILABLE", "ACP runtime backend is currently unavailable. Try again in a moment.");
    }
    if (normalized && backend.id !== normalized) {
        throw new errors_js_1.AcpRuntimeError("ACP_BACKEND_MISSING", `ACP runtime backend "${normalized}" is not registered.`);
    }
    return backend;
}
exports.__testing = {
    resetAcpRuntimeBackendsForTests() {
        ACP_BACKENDS_BY_ID.clear();
    },
    getAcpRuntimeRegistryGlobalStateForTests() {
        return resolveAcpRuntimeRegistryGlobalState();
    },
};
