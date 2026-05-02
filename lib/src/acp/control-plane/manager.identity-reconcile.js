"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reconcileManagerRuntimeSessionIdentifiers = reconcileManagerRuntimeSessionIdentifiers;
const globals_js_1 = require("../../globals.js");
const errors_js_1 = require("../runtime/errors.js");
const session_identity_js_1 = require("../runtime/session-identity.js");
const manager_utils_js_1 = require("./manager.utils.js");
async function reconcileManagerRuntimeSessionIdentifiers(params) {
    let runtimeStatus = params.runtimeStatus;
    if (!runtimeStatus && params.runtime.getStatus) {
        try {
            runtimeStatus = await (0, errors_js_1.withAcpRuntimeErrorBoundary)({
                run: async () => await params.runtime.getStatus({
                    handle: params.handle,
                }),
                fallbackCode: "ACP_TURN_FAILED",
                fallbackMessage: "Could not read ACP runtime status.",
            });
        }
        catch (error) {
            if (params.failOnStatusError) {
                throw error;
            }
            (0, globals_js_1.logVerbose)(`acp-manager: failed to refresh ACP runtime status for ${params.sessionKey}: ${String(error)}`);
            return {
                handle: params.handle,
                meta: params.meta,
                runtimeStatus,
            };
        }
    }
    const now = Date.now();
    const currentIdentity = (0, session_identity_js_1.resolveSessionIdentityFromMeta)(params.meta);
    const eventIdentity = (0, session_identity_js_1.createIdentityFromHandleEvent)({
        handle: params.handle,
        now,
    });
    const identityAfterEvent = (0, session_identity_js_1.mergeSessionIdentity)({
        current: currentIdentity,
        incoming: eventIdentity,
        now,
    }) ?? currentIdentity;
    const nextIdentity = (0, session_identity_js_1.mergeSessionIdentity)({
        current: identityAfterEvent,
        incoming: (0, session_identity_js_1.createIdentityFromStatus)({
            status: runtimeStatus,
            now,
        }),
        now,
    }) ?? identityAfterEvent;
    const handleIdentifiers = (0, session_identity_js_1.resolveRuntimeHandleIdentifiersFromIdentity)(nextIdentity);
    const handleChanged = handleIdentifiers.backendSessionId !== params.handle.backendSessionId ||
        handleIdentifiers.agentSessionId !== params.handle.agentSessionId;
    const nextHandle = handleChanged
        ? {
            ...params.handle,
            ...(handleIdentifiers.backendSessionId
                ? { backendSessionId: handleIdentifiers.backendSessionId }
                : {}),
            ...(handleIdentifiers.agentSessionId
                ? { agentSessionId: handleIdentifiers.agentSessionId }
                : {}),
        }
        : params.handle;
    if (handleChanged) {
        params.setCachedHandle(params.sessionKey, nextHandle);
    }
    const metaChanged = !(0, session_identity_js_1.identityEquals)(currentIdentity, nextIdentity) || (0, manager_utils_js_1.hasLegacyAcpIdentityProjection)(params.meta);
    if (!metaChanged) {
        return {
            handle: nextHandle,
            meta: params.meta,
            runtimeStatus,
        };
    }
    const nextMeta = {
        backend: params.meta.backend,
        agent: params.meta.agent,
        runtimeSessionName: params.meta.runtimeSessionName,
        ...(nextIdentity ? { identity: nextIdentity } : {}),
        mode: params.meta.mode,
        ...(params.meta.runtimeOptions ? { runtimeOptions: params.meta.runtimeOptions } : {}),
        ...(params.meta.cwd ? { cwd: params.meta.cwd } : {}),
        lastActivityAt: now,
        state: params.meta.state,
        ...(params.meta.lastError ? { lastError: params.meta.lastError } : {}),
    };
    if (!(0, session_identity_js_1.identityEquals)(currentIdentity, nextIdentity)) {
        const currentAgentSessionId = currentIdentity?.agentSessionId ?? "<none>";
        const nextAgentSessionId = nextIdentity?.agentSessionId ?? "<none>";
        const currentAcpxSessionId = currentIdentity?.acpxSessionId ?? "<none>";
        const nextAcpxSessionId = nextIdentity?.acpxSessionId ?? "<none>";
        const currentAcpxRecordId = currentIdentity?.acpxRecordId ?? "<none>";
        const nextAcpxRecordId = nextIdentity?.acpxRecordId ?? "<none>";
        (0, globals_js_1.logVerbose)(`acp-manager: session identity updated for ${params.sessionKey} ` +
            `(agentSessionId ${currentAgentSessionId} -> ${nextAgentSessionId}, ` +
            `acpxSessionId ${currentAcpxSessionId} -> ${nextAcpxSessionId}, ` +
            `acpxRecordId ${currentAcpxRecordId} -> ${nextAcpxRecordId})`);
    }
    await params.writeSessionMeta({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
        mutate: (current, entry) => {
            if (!entry) {
                return null;
            }
            const base = current ?? entry.acp;
            if (!base) {
                return null;
            }
            return {
                backend: base.backend,
                agent: base.agent,
                runtimeSessionName: base.runtimeSessionName,
                ...(nextIdentity ? { identity: nextIdentity } : {}),
                mode: base.mode,
                ...(base.runtimeOptions ? { runtimeOptions: base.runtimeOptions } : {}),
                ...(base.cwd ? { cwd: base.cwd } : {}),
                state: base.state,
                lastActivityAt: now,
                ...(base.lastError ? { lastError: base.lastError } : {}),
            };
        },
    });
    return {
        handle: nextHandle,
        meta: nextMeta,
        runtimeStatus,
    };
}
