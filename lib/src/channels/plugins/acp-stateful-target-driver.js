"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.acpStatefulBindingTargetDriver = void 0;
const persistent_bindings_lifecycle_js_1 = require("../../acp/persistent-bindings.lifecycle.js");
const persistent_bindings_resolve_js_1 = require("../../acp/persistent-bindings.resolve.js");
const persistent_bindings_types_js_1 = require("../../acp/persistent-bindings.types.js");
const session_meta_js_1 = require("../../acp/runtime/session-meta.js");
const session_key_js_1 = require("../../routing/session-key.js");
const acp_stateful_target_reset_runtime_js_1 = require("./acp-stateful-target-reset.runtime.js");
function toAcpStatefulBindingTargetDescriptor(params) {
    const sessionKey = params.sessionKey.trim();
    if (!sessionKey) {
        return null;
    }
    const meta = (0, session_meta_js_1.readAcpSessionEntry)({
        ...params,
        sessionKey,
    })?.acp;
    const metaAgentId = meta?.agent?.trim();
    if (metaAgentId) {
        return {
            kind: "stateful",
            driverId: "acp",
            sessionKey,
            agentId: metaAgentId,
        };
    }
    const spec = (0, persistent_bindings_resolve_js_1.resolveConfiguredAcpBindingSpecBySessionKey)({
        ...params,
        sessionKey,
    });
    if (!spec) {
        if (!(0, session_key_js_1.isAcpSessionKey)(sessionKey)) {
            return null;
        }
        // Bound ACP sessions can intentionally clear their ACP metadata after a
        // reset. The native /reset path still needs to recognize the ACP session
        // key as resettable while that metadata is absent.
        return {
            kind: "stateful",
            driverId: "acp",
            sessionKey,
            agentId: (0, session_key_js_1.resolveAgentIdFromSessionKey)(sessionKey),
        };
    }
    return {
        kind: "stateful",
        driverId: "acp",
        sessionKey,
        agentId: spec.agentId,
        ...(spec.label ? { label: spec.label } : {}),
    };
}
async function ensureAcpTargetReady(params) {
    const configuredBinding = (0, persistent_bindings_types_js_1.resolveConfiguredAcpBindingSpecFromRecord)(params.bindingResolution.record);
    if (!configuredBinding) {
        return {
            ok: false,
            error: "Configured ACP binding unavailable",
        };
    }
    return await (0, persistent_bindings_lifecycle_js_1.ensureConfiguredAcpBindingReady)({
        cfg: params.cfg,
        configuredBinding: {
            spec: configuredBinding,
            record: params.bindingResolution.record,
        },
    });
}
async function ensureAcpTargetSession(params) {
    const spec = (0, persistent_bindings_types_js_1.resolveConfiguredAcpBindingSpecFromRecord)(params.bindingResolution.record);
    if (!spec) {
        return {
            ok: false,
            sessionKey: params.bindingResolution.statefulTarget.sessionKey,
            error: "Configured ACP binding unavailable",
        };
    }
    return await (0, persistent_bindings_lifecycle_js_1.ensureConfiguredAcpBindingSession)({
        cfg: params.cfg,
        spec,
    });
}
async function resetAcpTargetInPlace(params) {
    const result = await (0, acp_stateful_target_reset_runtime_js_1.performGatewaySessionReset)({
        key: params.sessionKey,
        reason: params.reason,
        commandSource: params.commandSource ?? "stateful-target:acp-reset-in-place",
    });
    if (result.ok) {
        return { ok: true };
    }
    return {
        ok: false,
        error: result.error.message,
    };
}
exports.acpStatefulBindingTargetDriver = {
    id: "acp",
    ensureReady: ensureAcpTargetReady,
    ensureSession: ensureAcpTargetSession,
    resolveTargetBySessionKey: toAcpStatefulBindingTargetDescriptor,
    resetInPlace: resetAcpTargetInPlace,
};
