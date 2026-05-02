"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureConfiguredAcpBindingSession = ensureConfiguredAcpBindingSession;
exports.ensureConfiguredAcpBindingReady = ensureConfiguredAcpBindingReady;
exports.resetAcpSessionInPlace = resetAcpSessionInPlace;
const globals_js_1 = require("../globals.js");
const errors_js_1 = require("../infra/errors.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const manager_js_1 = require("./control-plane/manager.js");
const persistent_bindings_resolve_js_1 = require("./persistent-bindings.resolve.js");
const persistent_bindings_types_js_1 = require("./persistent-bindings.types.js");
const session_meta_js_1 = require("./runtime/session-meta.js");
function sessionMatchesConfiguredBinding(params) {
    if (params.meta.state === "error") {
        return false;
    }
    const desiredAgent = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.spec.acpAgentId ?? params.spec.agentId);
    const currentAgent = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.meta.agent);
    if (!currentAgent || currentAgent !== desiredAgent) {
        return false;
    }
    if (params.meta.mode !== params.spec.mode) {
        return false;
    }
    const desiredBackend = (0, persistent_bindings_types_js_1.normalizeText)(params.spec.backend) ?? (0, persistent_bindings_types_js_1.normalizeText)(params.cfg.acp?.backend) ?? "";
    if (desiredBackend) {
        const currentBackend = (params.meta.backend ?? "").trim();
        if (!currentBackend || currentBackend !== desiredBackend) {
            return false;
        }
    }
    const desiredCwd = (0, persistent_bindings_types_js_1.normalizeText)(params.spec.cwd);
    if (desiredCwd !== undefined) {
        const currentCwd = (params.meta.runtimeOptions?.cwd ?? params.meta.cwd ?? "").trim();
        if (desiredCwd !== currentCwd) {
            return false;
        }
    }
    return true;
}
async function ensureConfiguredAcpBindingSession(params) {
    const sessionKey = (0, persistent_bindings_types_js_1.buildConfiguredAcpSessionKey)(params.spec);
    const acpManager = (0, manager_js_1.getAcpSessionManager)();
    try {
        const resolution = acpManager.resolveSession({
            cfg: params.cfg,
            sessionKey,
        });
        if (resolution.kind === "ready" &&
            sessionMatchesConfiguredBinding({
                cfg: params.cfg,
                spec: params.spec,
                meta: resolution.meta,
            })) {
            return {
                ok: true,
                sessionKey,
            };
        }
        if (resolution.kind !== "none") {
            await acpManager.closeSession({
                cfg: params.cfg,
                sessionKey,
                reason: "config-binding-reconfigure",
                clearMeta: false,
                allowBackendUnavailable: true,
                requireAcpSession: false,
            });
        }
        await acpManager.initializeSession({
            cfg: params.cfg,
            sessionKey,
            agent: params.spec.acpAgentId ?? params.spec.agentId,
            mode: params.spec.mode,
            cwd: params.spec.cwd,
            backendId: params.spec.backend,
        });
        return {
            ok: true,
            sessionKey,
        };
    }
    catch (error) {
        const message = (0, errors_js_1.formatErrorMessage)(error);
        (0, globals_js_1.logVerbose)(`acp-configured-binding: failed ensuring ${params.spec.channel}:${params.spec.accountId}:${params.spec.conversationId} -> ${sessionKey}: ${message}`);
        return {
            ok: false,
            sessionKey,
            error: message,
        };
    }
}
async function ensureConfiguredAcpBindingReady(params) {
    if (!params.configuredBinding) {
        return { ok: true };
    }
    const ensured = await ensureConfiguredAcpBindingSession({
        cfg: params.cfg,
        spec: params.configuredBinding.spec,
    });
    if (ensured.ok) {
        return { ok: true };
    }
    return {
        ok: false,
        error: ensured.error ?? "unknown error",
    };
}
async function resetAcpSessionInPlace(params) {
    const sessionKey = params.sessionKey.trim();
    if (!sessionKey) {
        return {
            ok: false,
            skipped: true,
        };
    }
    const meta = (0, session_meta_js_1.readAcpSessionEntry)({
        cfg: params.cfg,
        sessionKey,
    })?.acp;
    const configuredBinding = (0, persistent_bindings_resolve_js_1.resolveConfiguredAcpBindingSpecBySessionKey)({
        cfg: params.cfg,
        sessionKey,
    });
    const clearMeta = params.clearMeta ?? Boolean(configuredBinding);
    if (!meta) {
        if (clearMeta) {
            return { ok: true };
        }
        return {
            ok: false,
            skipped: true,
        };
    }
    const acpManager = (0, manager_js_1.getAcpSessionManager)();
    try {
        await acpManager.closeSession({
            cfg: params.cfg,
            sessionKey,
            reason: `${params.reason}-in-place-reset`,
            discardPersistentState: true,
            clearMeta,
            allowBackendUnavailable: true,
            requireAcpSession: false,
        });
        return { ok: true };
    }
    catch (error) {
        const message = (0, errors_js_1.formatErrorMessage)(error);
        (0, globals_js_1.logVerbose)(`acp-configured-binding: failed reset for ${sessionKey}: ${message}`);
        return {
            ok: false,
            error: message,
        };
    }
}
