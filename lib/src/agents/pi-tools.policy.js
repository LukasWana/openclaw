"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isToolAllowedByPolicyName = exports.isToolAllowedByPolicies = void 0;
exports.resolveSubagentToolPolicy = resolveSubagentToolPolicy;
exports.resolveSubagentToolPolicyForSession = resolveSubagentToolPolicyForSession;
exports.filterToolsByPolicy = filterToolsByPolicy;
exports.resolveGroupContextFromSessionKey = resolveGroupContextFromSessionKey;
exports.resolveEffectiveToolPolicy = resolveEffectiveToolPolicy;
exports.resolveGroupToolPolicy = resolveGroupToolPolicy;
const index_js_1 = require("../channels/plugins/index.js");
const session_conversation_js_1 = require("../channels/plugins/session-conversation.js");
const agent_limits_js_1 = require("../config/agent-limits.js");
const group_policy_js_1 = require("../config/group-policy.js");
const session_key_js_1 = require("../routing/session-key.js");
const session_key_utils_js_1 = require("../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const agent_scope_js_1 = require("./agent-scope.js");
const sandbox_tool_policy_js_1 = require("./sandbox-tool-policy.js");
const subagent_capabilities_js_1 = require("./subagent-capabilities.js");
const tool_policy_match_js_1 = require("./tool-policy-match.js");
const tool_policy_js_1 = require("./tool-policy.js");
/**
 * Tools always denied for sub-agents regardless of depth.
 * These are system-level or interactive tools that sub-agents should never use.
 */
const SUBAGENT_TOOL_DENY_ALWAYS = [
    // System admin - dangerous from subagent
    "gateway",
    "agents_list",
    // Interactive setup - not a task
    "whatsapp_login",
    // Status/scheduling - main agent coordinates
    "session_status",
    "cron",
    // Direct session sends - subagents communicate through announce chain
    "sessions_send",
];
/**
 * Additional tools denied for leaf sub-agents (depth >= maxSpawnDepth).
 * These are tools that only make sense for orchestrator sub-agents that can spawn children.
 */
const SUBAGENT_TOOL_DENY_LEAF = [
    "subagents",
    "sessions_list",
    "sessions_history",
    "sessions_spawn",
];
/**
 * Build the deny list for a sub-agent at a given depth.
 *
 * - Depth 1 with maxSpawnDepth >= 2 (orchestrator): allowed to use sessions_spawn,
 *   subagents, sessions_list, sessions_history so it can manage its children.
 * - Depth >= maxSpawnDepth (leaf): denied subagents, sessions_spawn, and
 *   session management tools.
 */
function resolveSubagentDenyList(depth, maxSpawnDepth) {
    const isLeaf = depth >= Math.max(1, Math.floor(maxSpawnDepth));
    if (isLeaf) {
        return [...SUBAGENT_TOOL_DENY_ALWAYS, ...SUBAGENT_TOOL_DENY_LEAF];
    }
    // Orchestrator sub-agent: only deny the always-denied tools.
    // sessions_spawn, subagents, sessions_list, sessions_history are allowed.
    return [...SUBAGENT_TOOL_DENY_ALWAYS];
}
function resolveSubagentDenyListForRole(role) {
    if (role === "leaf") {
        return [...SUBAGENT_TOOL_DENY_ALWAYS, ...SUBAGENT_TOOL_DENY_LEAF];
    }
    return [...SUBAGENT_TOOL_DENY_ALWAYS];
}
function resolveSubagentToolPolicy(cfg, depth) {
    const configured = cfg?.tools?.subagents?.tools;
    const maxSpawnDepth = cfg?.agents?.defaults?.subagents?.maxSpawnDepth ?? agent_limits_js_1.DEFAULT_SUBAGENT_MAX_SPAWN_DEPTH;
    const effectiveDepth = typeof depth === "number" && depth >= 0 ? depth : 1;
    const baseDeny = resolveSubagentDenyList(effectiveDepth, maxSpawnDepth);
    const allow = Array.isArray(configured?.allow) ? configured.allow : undefined;
    const alsoAllow = Array.isArray(configured?.alsoAllow) ? configured.alsoAllow : undefined;
    const explicitAllow = new Set([...(allow ?? []), ...(alsoAllow ?? [])].map((toolName) => (0, tool_policy_js_1.normalizeToolName)(toolName)));
    const deny = [
        ...baseDeny.filter((toolName) => !explicitAllow.has((0, tool_policy_js_1.normalizeToolName)(toolName))),
        ...(Array.isArray(configured?.deny) ? configured.deny : []),
    ];
    const mergedAllow = allow && alsoAllow ? Array.from(new Set([...allow, ...alsoAllow])) : allow;
    return { allow: mergedAllow, deny };
}
function resolveSubagentToolPolicyForSession(cfg, sessionKey) {
    const configured = cfg?.tools?.subagents?.tools;
    const capabilities = (0, subagent_capabilities_js_1.resolveStoredSubagentCapabilities)(sessionKey, { cfg });
    const allow = Array.isArray(configured?.allow) ? configured.allow : undefined;
    const alsoAllow = Array.isArray(configured?.alsoAllow) ? configured.alsoAllow : undefined;
    const explicitAllow = new Set([...(allow ?? []), ...(alsoAllow ?? [])].map((toolName) => (0, tool_policy_js_1.normalizeToolName)(toolName)));
    const deny = [
        ...resolveSubagentDenyListForRole(capabilities.role).filter((toolName) => !explicitAllow.has((0, tool_policy_js_1.normalizeToolName)(toolName))),
        ...(Array.isArray(configured?.deny) ? configured.deny : []),
    ];
    const mergedAllow = allow && alsoAllow ? Array.from(new Set([...allow, ...alsoAllow])) : allow;
    return { allow: mergedAllow, deny };
}
function filterToolsByPolicy(tools, policy) {
    if (!policy) {
        return tools;
    }
    return tools.filter((tool) => (0, tool_policy_match_js_1.isToolAllowedByPolicyName)(tool.name, policy));
}
function normalizeProviderKey(value) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
}
function collectUniqueStrings(values) {
    const seen = new Set();
    const resolved = [];
    for (const value of values) {
        const trimmed = value?.trim();
        if (!trimmed || seen.has(trimmed)) {
            continue;
        }
        seen.add(trimmed);
        resolved.push(trimmed);
    }
    return resolved;
}
function buildScopedGroupIdCandidates(groupId) {
    const raw = groupId?.trim();
    if (!raw) {
        return [];
    }
    const topicSenderMatch = raw.match(/^(.+):topic:([^:]+):sender:([^:]+)$/i);
    if (topicSenderMatch) {
        const [, chatId, topicId] = topicSenderMatch;
        // Sender-scoped sessions still inherit topic/base group tool policies.
        return collectUniqueStrings([raw, `${chatId}:topic:${topicId}`, chatId]);
    }
    const topicMatch = raw.match(/^(.+):topic:([^:]+)$/i);
    if (topicMatch) {
        const [, chatId, topicId] = topicMatch;
        return collectUniqueStrings([`${chatId}:topic:${topicId}`, chatId]);
    }
    const senderMatch = raw.match(/^(.+):sender:([^:]+)$/i);
    if (senderMatch) {
        const [, chatId] = senderMatch;
        return collectUniqueStrings([raw, chatId]);
    }
    return [raw];
}
function resolveGroupContextFromSessionKey(sessionKey) {
    const raw = (sessionKey ?? "").trim();
    if (!raw) {
        return {};
    }
    const { baseSessionKey, threadId } = (0, session_key_utils_js_1.parseThreadSessionSuffix)(raw);
    const conversationKey = threadId ? baseSessionKey : raw;
    const conversation = (0, session_key_utils_js_1.parseRawSessionConversationRef)(conversationKey);
    if (conversation) {
        const resolvedConversation = /:(?:sender|thread|topic):/iu.test(conversation.rawId)
            ? (0, session_conversation_js_1.resolveSessionConversation)({
                channel: conversation.channel,
                kind: conversation.kind,
                rawId: conversation.rawId,
            })
            : null;
        return {
            channel: conversation.channel,
            groupIds: collectUniqueStrings([
                ...buildScopedGroupIdCandidates(conversation.rawId),
                resolvedConversation?.id,
                resolvedConversation?.baseConversationId,
                ...(resolvedConversation?.parentConversationCandidates ?? []),
            ]),
        };
    }
    const base = conversationKey ?? raw;
    const parts = base.split(":").filter(Boolean);
    let body = parts[0] === "agent" ? parts.slice(2) : parts;
    if (body[0] === "subagent") {
        body = body.slice(1);
    }
    if (body.length < 3) {
        return {};
    }
    const [channel, kind, ...rest] = body;
    if (kind !== "group" && kind !== "channel") {
        return {};
    }
    const groupId = rest.join(":").trim();
    if (!groupId) {
        return {};
    }
    return {
        channel: (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(channel),
        groupIds: buildScopedGroupIdCandidates(groupId),
    };
}
function resolveProviderToolPolicy(params) {
    const provider = params.modelProvider?.trim();
    if (!provider || !params.byProvider) {
        return undefined;
    }
    const entries = Object.entries(params.byProvider);
    if (entries.length === 0) {
        return undefined;
    }
    const lookup = new Map();
    for (const [key, value] of entries) {
        const normalized = normalizeProviderKey(key);
        if (!normalized) {
            continue;
        }
        lookup.set(normalized, value);
    }
    const normalizedProvider = normalizeProviderKey(provider);
    const rawModelId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.modelId);
    const fullModelId = rawModelId && !rawModelId.includes("/") ? `${normalizedProvider}/${rawModelId}` : rawModelId;
    const candidates = [...(fullModelId ? [fullModelId] : []), normalizedProvider];
    for (const key of candidates) {
        const match = lookup.get(key);
        if (match) {
            return match;
        }
    }
    return undefined;
}
function resolveExplicitProfileAlsoAllow(tools) {
    return Array.isArray(tools?.alsoAllow) ? tools.alsoAllow : undefined;
}
function hasExplicitToolSection(section) {
    return section !== undefined && section !== null;
}
function resolveImplicitProfileAlsoAllow(params) {
    const implicit = new Set();
    if (hasExplicitToolSection(params.agentTools?.exec) ||
        hasExplicitToolSection(params.globalTools?.exec)) {
        implicit.add("exec");
        implicit.add("process");
    }
    if (hasExplicitToolSection(params.agentTools?.fs) ||
        hasExplicitToolSection(params.globalTools?.fs)) {
        implicit.add("read");
        implicit.add("write");
        implicit.add("edit");
    }
    return implicit.size > 0 ? Array.from(implicit) : undefined;
}
function resolveEffectiveToolPolicy(params) {
    const explicitAgentId = typeof params.agentId === "string" && params.agentId.trim()
        ? (0, session_key_js_1.normalizeAgentId)(params.agentId)
        : undefined;
    const agentId = explicitAgentId ??
        (params.sessionKey ? (0, agent_scope_js_1.resolveAgentIdFromSessionKey)(params.sessionKey) : undefined);
    const agentConfig = params.config && agentId ? (0, agent_scope_js_1.resolveAgentConfig)(params.config, agentId) : undefined;
    const agentTools = agentConfig?.tools;
    const globalTools = params.config?.tools;
    const profile = agentTools?.profile ?? globalTools?.profile;
    const providerPolicy = resolveProviderToolPolicy({
        byProvider: globalTools?.byProvider,
        modelProvider: params.modelProvider,
        modelId: params.modelId,
    });
    const agentProviderPolicy = resolveProviderToolPolicy({
        byProvider: agentTools?.byProvider,
        modelProvider: params.modelProvider,
        modelId: params.modelId,
    });
    const explicitProfileAlsoAllow = resolveExplicitProfileAlsoAllow(agentTools) ?? resolveExplicitProfileAlsoAllow(globalTools);
    const implicitProfileAlsoAllow = resolveImplicitProfileAlsoAllow({ globalTools, agentTools });
    const profileAlsoAllow = explicitProfileAlsoAllow || implicitProfileAlsoAllow
        ? Array.from(new Set([...(explicitProfileAlsoAllow ?? []), ...(implicitProfileAlsoAllow ?? [])]))
        : undefined;
    return {
        agentId,
        globalPolicy: (0, sandbox_tool_policy_js_1.pickSandboxToolPolicy)(globalTools),
        globalProviderPolicy: (0, sandbox_tool_policy_js_1.pickSandboxToolPolicy)(providerPolicy),
        agentPolicy: (0, sandbox_tool_policy_js_1.pickSandboxToolPolicy)(agentTools),
        agentProviderPolicy: (0, sandbox_tool_policy_js_1.pickSandboxToolPolicy)(agentProviderPolicy),
        profile,
        providerProfile: agentProviderPolicy?.profile ?? providerPolicy?.profile,
        // alsoAllow is applied at the profile stage (to avoid being filtered out early).
        profileAlsoAllow,
        providerProfileAlsoAllow: Array.isArray(agentProviderPolicy?.alsoAllow)
            ? agentProviderPolicy?.alsoAllow
            : Array.isArray(providerPolicy?.alsoAllow)
                ? providerPolicy?.alsoAllow
                : undefined,
    };
}
function resolveGroupToolPolicy(params) {
    if (!params.config) {
        return undefined;
    }
    const sessionContext = resolveGroupContextFromSessionKey(params.sessionKey);
    const spawnedContext = resolveGroupContextFromSessionKey(params.spawnedBy);
    const groupIds = collectUniqueStrings([
        ...buildScopedGroupIdCandidates(params.groupId),
        ...(sessionContext.groupIds ?? []),
        ...(spawnedContext.groupIds ?? []),
    ]);
    if (groupIds.length === 0) {
        return undefined;
    }
    const channelRaw = params.messageProvider ?? sessionContext.channel ?? spawnedContext.channel;
    const channel = (0, message_channel_js_1.normalizeMessageChannel)(channelRaw);
    if (!channel) {
        return undefined;
    }
    let plugin;
    try {
        plugin = (0, index_js_1.getLoadedChannelPlugin)(channel);
    }
    catch {
        plugin = undefined;
    }
    for (const groupId of groupIds) {
        const toolsConfig = plugin?.groups?.resolveToolPolicy?.({
            cfg: params.config,
            groupId,
            groupChannel: params.groupChannel,
            groupSpace: params.groupSpace,
            accountId: params.accountId,
            senderId: params.senderId,
            senderName: params.senderName,
            senderUsername: params.senderUsername,
            senderE164: params.senderE164,
        });
        const policy = (0, sandbox_tool_policy_js_1.pickSandboxToolPolicy)(toolsConfig);
        if (policy) {
            return policy;
        }
    }
    const configTools = (0, group_policy_js_1.resolveChannelGroupToolsPolicy)({
        cfg: params.config,
        channel,
        groupId: groupIds[0],
        groupIdCandidates: groupIds.slice(1),
        accountId: params.accountId,
        senderId: params.senderId,
        senderName: params.senderName,
        senderUsername: params.senderUsername,
        senderE164: params.senderE164,
    });
    return (0, sandbox_tool_policy_js_1.pickSandboxToolPolicy)(configTools);
}
var tool_policy_match_js_2 = require("./tool-policy-match.js");
Object.defineProperty(exports, "isToolAllowedByPolicies", { enumerable: true, get: function () { return tool_policy_match_js_2.isToolAllowedByPolicies; } });
Object.defineProperty(exports, "isToolAllowedByPolicyName", { enumerable: true, get: function () { return tool_policy_match_js_2.isToolAllowedByPolicyName; } });
