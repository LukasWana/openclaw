"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSubagentsAgentsAction = handleSubagentsAgentsAction;
const subagent_registry_memory_js_1 = require("../../../agents/subagent-registry-memory.js");
const subagent_registry_queries_js_1 = require("../../../agents/subagent-registry-queries.js");
const subagent_registry_state_js_1 = require("../../../agents/subagent-registry-state.js");
const index_js_1 = require("../../../channels/plugins/index.js");
const session_binding_service_js_1 = require("../../../infra/outbound/session-binding-service.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const subagents_utils_js_1 = require("../subagents-utils.js");
const shared_js_1 = require("./shared.js");
function formatConversationBindingText(params) {
    return `binding:${params.conversationId}`;
}
function supportsConversationBindings(channel) {
    const channelId = (0, index_js_1.normalizeChannelId)(channel);
    if (!channelId) {
        return false;
    }
    return ((0, index_js_1.getChannelPlugin)(channelId)?.conversationBindings?.supportsCurrentConversationBinding === true);
}
function handleSubagentsAgentsAction(ctx) {
    const { params, requesterKey, runs } = ctx;
    const runsSnapshot = (0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns);
    const channel = (0, shared_js_1.resolveCommandSurfaceChannel)(params);
    const accountId = (0, shared_js_1.resolveChannelAccountId)(params);
    const currentConversationBindingsSupported = supportsConversationBindings(channel);
    const bindingService = (0, session_binding_service_js_1.getSessionBindingService)();
    const bindingsBySession = new Map();
    const resolveSessionBindings = (sessionKey) => {
        const cached = bindingsBySession.get(sessionKey);
        if (cached) {
            return cached;
        }
        const resolved = bindingService
            .listBySession(sessionKey)
            .filter((entry) => entry.status === "active" &&
            entry.conversation.channel === channel &&
            entry.conversation.accountId === accountId);
        bindingsBySession.set(sessionKey, resolved);
        return resolved;
    };
    const dedupedRuns = [];
    const seenChildSessionKeys = new Set();
    for (const entry of (0, subagents_utils_js_1.sortSubagentRuns)(runs)) {
        if (seenChildSessionKeys.has(entry.childSessionKey)) {
            continue;
        }
        seenChildSessionKeys.add(entry.childSessionKey);
        dedupedRuns.push(entry);
    }
    const recentCutoff = Date.now() - shared_js_1.RECENT_WINDOW_MINUTES * 60000;
    const numericOrder = [
        ...dedupedRuns.filter((entry) => !entry.endedAt ||
            (0, subagent_registry_queries_js_1.countPendingDescendantRunsFromRuns)(runsSnapshot, entry.childSessionKey) > 0),
        ...dedupedRuns.filter((entry) => entry.endedAt &&
            (0, subagent_registry_queries_js_1.countPendingDescendantRunsFromRuns)(runsSnapshot, entry.childSessionKey) === 0 &&
            entry.endedAt >= recentCutoff),
    ];
    const indexByChildSessionKey = new Map(numericOrder.map((entry, idx) => [entry.childSessionKey, idx + 1]));
    const visibleRuns = [];
    for (const entry of dedupedRuns) {
        const visible = !entry.endedAt ||
            (0, subagent_registry_queries_js_1.countPendingDescendantRunsFromRuns)(runsSnapshot, entry.childSessionKey) > 0 ||
            resolveSessionBindings(entry.childSessionKey).length > 0;
        if (!visible) {
            continue;
        }
        visibleRuns.push(entry);
    }
    const lines = ["agents:", "-----"];
    if (visibleRuns.length === 0) {
        lines.push("(none)");
    }
    else {
        for (const entry of visibleRuns) {
            const binding = resolveSessionBindings(entry.childSessionKey)[0];
            const bindingText = binding
                ? formatConversationBindingText({
                    conversationId: binding.conversation.conversationId,
                })
                : currentConversationBindingsSupported
                    ? "unbound"
                    : "bindings unavailable";
            const resolvedIndex = indexByChildSessionKey.get(entry.childSessionKey);
            const prefix = resolvedIndex ? `${resolvedIndex}.` : "-";
            lines.push(`${prefix} ${(0, subagents_utils_js_1.formatRunLabel)(entry)} (${bindingText})`);
        }
    }
    const requesterBindings = resolveSessionBindings(requesterKey).filter((entry) => entry.targetKind === "session");
    if (requesterBindings.length > 0) {
        lines.push("", "acp/session bindings:", "-----");
        for (const binding of requesterBindings) {
            const label = (0, string_coerce_js_1.normalizeOptionalString)(binding.metadata?.label) ?? binding.targetSessionKey;
            lines.push(`- ${label} (${formatConversationBindingText({
                conversationId: binding.conversation.conversationId,
            })}, session:${binding.targetSessionKey})`);
        }
    }
    return (0, shared_js_1.stopWithText)(lines.join("\n"));
}
