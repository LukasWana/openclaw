"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleAcpDoctorAction = handleAcpDoctorAction;
exports.handleAcpInstallAction = handleAcpInstallAction;
exports.handleAcpSessionsAction = handleAcpSessionsAction;
const manager_js_1 = require("../../../acp/control-plane/manager.js");
const error_text_js_1 = require("../../../acp/runtime/error-text.js");
const errors_js_1 = require("../../../acp/runtime/errors.js");
const registry_js_1 = require("../../../acp/runtime/registry.js");
const session_meta_js_1 = require("../../../acp/runtime/session-meta.js");
const sessions_js_1 = require("../../../config/sessions.js");
const session_binding_service_js_1 = require("../../../infra/outbound/session-binding-service.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const context_js_1 = require("./context.js");
const install_hints_js_1 = require("./install-hints.js");
const shared_js_1 = require("./shared.js");
const targets_js_1 = require("./targets.js");
async function handleAcpDoctorAction(params, restTokens) {
    if (restTokens.length > 0) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${shared_js_1.ACP_DOCTOR_USAGE}`);
    }
    const backendId = (0, string_coerce_js_1.normalizeOptionalString)(params.cfg.acp?.backend) ?? "acpx";
    const installHint = (0, install_hints_js_1.resolveAcpInstallCommandHint)(params.cfg);
    const registeredBackend = (0, registry_js_1.getAcpRuntimeBackend)(backendId);
    const managerSnapshot = (0, manager_js_1.getAcpSessionManager)().getObservabilitySnapshot(params.cfg);
    const lines = ["ACP doctor:", "-----", `configuredBackend: ${backendId}`];
    lines.push(`activeRuntimeSessions: ${managerSnapshot.runtimeCache.activeSessions}`);
    lines.push(`runtimeIdleTtlMs: ${managerSnapshot.runtimeCache.idleTtlMs}`);
    lines.push(`evictedIdleRuntimes: ${managerSnapshot.runtimeCache.evictedTotal}`);
    lines.push(`activeTurns: ${managerSnapshot.turns.active}`);
    lines.push(`queueDepth: ${managerSnapshot.turns.queueDepth}`);
    lines.push(`turnLatencyMs: avg=${managerSnapshot.turns.averageLatencyMs}, max=${managerSnapshot.turns.maxLatencyMs}`);
    lines.push(`turnCounts: completed=${managerSnapshot.turns.completed}, failed=${managerSnapshot.turns.failed}`);
    const errorStatsText = Object.entries(managerSnapshot.errorsByCode)
        .map(([code, count]) => `${code}=${count}`)
        .join(", ") || "(none)";
    lines.push(`errorCodes: ${errorStatsText}`);
    if (registeredBackend) {
        lines.push(`registeredBackend: ${registeredBackend.id}`);
    }
    else {
        lines.push("registeredBackend: (none)");
    }
    if (registeredBackend?.runtime.doctor) {
        try {
            const report = await registeredBackend.runtime.doctor();
            lines.push(`runtimeDoctor: ${report.ok ? "ok" : "error"} (${report.message})`);
            if (report.code) {
                lines.push(`runtimeDoctorCode: ${report.code}`);
            }
            if (report.installCommand) {
                lines.push(`runtimeDoctorInstall: ${report.installCommand}`);
            }
            for (const detail of report.details ?? []) {
                lines.push(`runtimeDoctorDetail: ${detail}`);
            }
        }
        catch (error) {
            lines.push(`runtimeDoctor: error (${(0, errors_js_1.toAcpRuntimeError)({
                error,
                fallbackCode: "ACP_TURN_FAILED",
                fallbackMessage: "Runtime doctor failed.",
            }).message})`);
        }
    }
    try {
        const backend = (0, registry_js_1.requireAcpRuntimeBackend)(backendId);
        const capabilities = backend.runtime.getCapabilities
            ? await backend.runtime.getCapabilities({})
            : { controls: [], configOptionKeys: [] };
        lines.push("healthy: yes");
        lines.push(`capabilities: ${(0, shared_js_1.formatAcpCapabilitiesText)(capabilities.controls ?? [])}`);
        if ((capabilities.configOptionKeys?.length ?? 0) > 0) {
            lines.push(`configKeys: ${capabilities.configOptionKeys?.join(", ")}`);
        }
        return (0, shared_js_1.stopWithText)(lines.join("\n"));
    }
    catch (error) {
        const acpError = (0, errors_js_1.toAcpRuntimeError)({
            error,
            fallbackCode: "ACP_TURN_FAILED",
            fallbackMessage: "ACP backend doctor failed.",
        });
        lines.push("healthy: no");
        lines.push((0, error_text_js_1.formatAcpRuntimeErrorText)(acpError));
        lines.push(`next: ${installHint}`);
        lines.push(`next: openclaw config set plugins.entries.${backendId}.enabled true`);
        if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(backendId) === "acpx") {
            lines.push("next: verify acpx is installed (`acpx --help`).");
        }
        return (0, shared_js_1.stopWithText)(lines.join("\n"));
    }
}
function handleAcpInstallAction(params, restTokens) {
    if (restTokens.length > 0) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${shared_js_1.ACP_INSTALL_USAGE}`);
    }
    const backendId = (0, string_coerce_js_1.normalizeOptionalString)(params.cfg.acp?.backend) ?? "acpx";
    const installHint = (0, install_hints_js_1.resolveAcpInstallCommandHint)(params.cfg);
    const lines = [
        "ACP install:",
        "-----",
        `configuredBackend: ${backendId}`,
        `run: ${installHint}`,
        `then: openclaw config set plugins.entries.${backendId}.enabled true`,
        "then: /acp doctor",
    ];
    return (0, shared_js_1.stopWithText)(lines.join("\n"));
}
function formatAcpSessionLine(params) {
    const acp = params.entry.acp;
    if (!acp) {
        return "";
    }
    const marker = params.currentSessionKey === params.key ? "*" : " ";
    const label = (0, string_coerce_js_1.normalizeOptionalString)(params.entry.label) || acp.agent;
    const threadText = params.threadId ? `, thread:${params.threadId}` : "";
    return `${marker} ${label} (${acp.mode}, ${acp.state}, backend:${acp.backend}${threadText}) -> ${params.key}`;
}
function handleAcpSessionsAction(params, restTokens) {
    if (restTokens.length > 0) {
        return (0, shared_js_1.stopWithText)(shared_js_1.ACP_SESSIONS_USAGE);
    }
    const currentSessionKey = (0, targets_js_1.resolveBoundAcpThreadSessionKey)(params) || params.sessionKey;
    if (!currentSessionKey) {
        return (0, shared_js_1.stopWithText)("⚠️ Missing session key.");
    }
    const { storePath } = (0, session_meta_js_1.resolveSessionStorePathForAcp)({
        cfg: params.cfg,
        sessionKey: currentSessionKey,
    });
    let store;
    try {
        store = (0, sessions_js_1.loadSessionStore)(storePath);
    }
    catch {
        store = {};
    }
    const bindingContext = (0, context_js_1.resolveAcpCommandBindingContext)(params);
    const normalizedChannel = bindingContext.channel;
    const normalizedAccountId = bindingContext.accountId || undefined;
    const bindingService = (0, session_binding_service_js_1.getSessionBindingService)();
    const rows = Object.entries(store)
        .filter(([, entry]) => Boolean(entry?.acp))
        .toSorted(([, a], [, b]) => (b?.updatedAt ?? 0) - (a?.updatedAt ?? 0))
        .slice(0, 20)
        .map(([key, entry]) => {
        const bindingThreadId = bindingService
            .listBySession(key)
            .find((binding) => (!normalizedChannel || binding.conversation.channel === normalizedChannel) &&
            (!normalizedAccountId || binding.conversation.accountId === normalizedAccountId))?.conversation.conversationId;
        return formatAcpSessionLine({
            key,
            entry,
            currentSessionKey,
            threadId: bindingThreadId,
        });
    })
        .filter(Boolean);
    if (rows.length === 0) {
        return (0, shared_js_1.stopWithText)("ACP sessions:\n-----\n(none)");
    }
    return (0, shared_js_1.stopWithText)(["ACP sessions:", "-----", ...rows].join("\n"));
}
