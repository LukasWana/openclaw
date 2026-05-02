"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cleanupFailedAcpSpawn = cleanupFailedAcpSpawn;
const call_js_1 = require("../../gateway/call.js");
const globals_js_1 = require("../../globals.js");
const session_binding_service_js_1 = require("../../infra/outbound/session-binding-service.js");
const manager_js_1 = require("./manager.js");
async function cleanupFailedAcpSpawn(params) {
    if (params.runtimeCloseHandle) {
        await params.runtimeCloseHandle.runtime
            .close({
            handle: params.runtimeCloseHandle.handle,
            reason: "spawn-failed",
        })
            .catch((err) => {
            (0, globals_js_1.logVerbose)(`acp-spawn: runtime cleanup close failed for ${params.sessionKey}: ${String(err)}`);
        });
    }
    const acpManager = (0, manager_js_1.getAcpSessionManager)();
    await acpManager
        .closeSession({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
        reason: "spawn-failed",
        allowBackendUnavailable: true,
        requireAcpSession: false,
    })
        .catch((err) => {
        (0, globals_js_1.logVerbose)(`acp-spawn: manager cleanup close failed for ${params.sessionKey}: ${String(err)}`);
    });
    await (0, session_binding_service_js_1.getSessionBindingService)()
        .unbind({
        targetSessionKey: params.sessionKey,
        reason: "spawn-failed",
    })
        .catch((err) => {
        (0, globals_js_1.logVerbose)(`acp-spawn: binding cleanup unbind failed for ${params.sessionKey}: ${String(err)}`);
    });
    if (!params.shouldDeleteSession) {
        return;
    }
    await (0, call_js_1.callGateway)({
        method: "sessions.delete",
        params: {
            key: params.sessionKey,
            deleteTranscript: params.deleteTranscript,
            emitLifecycleHooks: false,
        },
        timeoutMs: 10000,
    }).catch(() => {
        // Best-effort cleanup only.
    });
}
