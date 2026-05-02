"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEffectiveToolInventory = resolveEffectiveToolInventory;
const tools_js_1 = require("../plugins/tools.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const agent_scope_js_1 = require("./agent-scope.js");
const channel_tools_js_1 = require("./channel-tools.js");
const model_js_1 = require("./pi-embedded-runner/model.js");
const pi_tools_js_1 = require("./pi-tools.js");
const pi_tools_policy_js_1 = require("./pi-tools.policy.js");
const tool_description_summary_js_1 = require("./tool-description-summary.js");
const tool_display_js_1 = require("./tool-display.js");
function resolveEffectiveToolLabel(tool) {
    const rawLabel = (0, string_coerce_js_1.normalizeOptionalString)(tool.label) ?? "";
    if (rawLabel &&
        (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawLabel) !== (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(tool.name)) {
        return rawLabel;
    }
    return (0, tool_display_js_1.resolveToolDisplay)({ name: tool.name }).title;
}
function resolveRawToolDescription(tool) {
    return (0, string_coerce_js_1.normalizeOptionalString)(tool.description) ?? "";
}
function summarizeToolDescription(tool) {
    return (0, tool_description_summary_js_1.summarizeToolDescriptionText)({
        rawDescription: resolveRawToolDescription(tool),
        displaySummary: tool.displaySummary,
    });
}
function resolveEffectiveToolSource(tool) {
    const pluginMeta = (0, tools_js_1.getPluginToolMeta)(tool);
    if (pluginMeta) {
        return { source: "plugin", pluginId: pluginMeta.pluginId };
    }
    const channelMeta = (0, channel_tools_js_1.getChannelAgentToolMeta)(tool);
    if (channelMeta) {
        return { source: "channel", channelId: channelMeta.channelId };
    }
    return { source: "core" };
}
function groupLabel(source) {
    switch (source) {
        case "plugin":
            return "Connected tools";
        case "channel":
            return "Channel tools";
        default:
            return "Built-in tools";
    }
}
function disambiguateLabels(entries) {
    const counts = new Map();
    for (const entry of entries) {
        counts.set(entry.label, (counts.get(entry.label) ?? 0) + 1);
    }
    return entries.map((entry) => {
        if ((counts.get(entry.label) ?? 0) < 2) {
            return entry;
        }
        const suffix = entry.pluginId ?? entry.channelId ?? entry.id;
        return { ...entry, label: `${entry.label} (${suffix})` };
    });
}
function resolveEffectiveModelCompat(params) {
    const provider = params.modelProvider?.trim();
    const modelId = params.modelId?.trim();
    if (!provider || !modelId) {
        return undefined;
    }
    try {
        return (0, model_js_1.resolveModel)(provider, modelId, params.agentDir, params.cfg).model?.compat;
    }
    catch {
        return undefined;
    }
}
function resolveEffectiveToolInventory(params) {
    const agentId = params.agentId?.trim() ||
        (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: params.sessionKey, config: params.cfg });
    const workspaceDir = params.workspaceDir ?? (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, agentId);
    const agentDir = params.agentDir ?? (0, agent_scope_js_1.resolveAgentDir)(params.cfg, agentId);
    const modelCompat = resolveEffectiveModelCompat({
        cfg: params.cfg,
        agentDir,
        modelProvider: params.modelProvider,
        modelId: params.modelId,
    });
    const effectiveTools = (0, pi_tools_js_1.createOpenClawCodingTools)({
        agentId,
        sessionKey: params.sessionKey,
        workspaceDir,
        agentDir,
        config: params.cfg,
        modelProvider: params.modelProvider,
        modelId: params.modelId,
        modelCompat,
        messageProvider: params.messageProvider,
        senderIsOwner: params.senderIsOwner,
        senderId: params.senderId,
        senderName: params.senderName ?? undefined,
        senderUsername: params.senderUsername ?? undefined,
        senderE164: params.senderE164 ?? undefined,
        agentAccountId: params.accountId ?? undefined,
        currentChannelId: params.currentChannelId,
        currentThreadTs: params.currentThreadTs,
        currentMessageId: params.currentMessageId,
        groupId: params.groupId ?? undefined,
        groupChannel: params.groupChannel ?? undefined,
        groupSpace: params.groupSpace ?? undefined,
        replyToMode: params.replyToMode,
        allowGatewaySubagentBinding: true,
        modelHasVision: params.modelHasVision,
        requireExplicitMessageTarget: params.requireExplicitMessageTarget,
        disableMessageTool: params.disableMessageTool,
    });
    const effectivePolicy = (0, pi_tools_policy_js_1.resolveEffectiveToolPolicy)({
        config: params.cfg,
        agentId,
        sessionKey: params.sessionKey,
        modelProvider: params.modelProvider,
        modelId: params.modelId,
    });
    const profile = effectivePolicy.providerProfile ?? effectivePolicy.profile ?? "full";
    const entries = disambiguateLabels(effectiveTools
        .map((tool) => {
        const source = resolveEffectiveToolSource(tool);
        return {
            id: tool.name,
            label: resolveEffectiveToolLabel(tool),
            description: summarizeToolDescription(tool),
            rawDescription: resolveRawToolDescription(tool) || summarizeToolDescription(tool),
            ...source,
        };
    })
        .toSorted((a, b) => a.label.localeCompare(b.label)));
    const groupsBySource = new Map();
    for (const entry of entries) {
        const tools = groupsBySource.get(entry.source) ?? [];
        tools.push(entry);
        groupsBySource.set(entry.source, tools);
    }
    const groups = ["core", "plugin", "channel"]
        .map((source) => {
        const tools = groupsBySource.get(source);
        if (!tools || tools.length === 0) {
            return null;
        }
        return {
            id: source,
            label: groupLabel(source),
            source,
            tools,
        };
    })
        .filter((group) => group !== null);
    return { agentId, profile, groups };
}
