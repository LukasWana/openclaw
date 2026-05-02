"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listAgentEntries = void 0;
exports.findAgentEntryIndex = findAgentEntryIndex;
exports.parseIdentityMarkdown = parseIdentityMarkdown;
exports.loadAgentIdentity = loadAgentIdentity;
exports.buildAgentSummaries = buildAgentSummaries;
exports.applyAgentConfig = applyAgentConfig;
exports.pruneAgentConfig = pruneAgentConfig;
const agent_scope_js_1 = require("../agents/agent-scope.js");
Object.defineProperty(exports, "listAgentEntries", { enumerable: true, get: function () { return agent_scope_js_1.listAgentEntries; } });
const identity_file_js_1 = require("../agents/identity-file.js");
const bindings_js_1 = require("../config/bindings.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function findAgentEntryIndex(list, agentId) {
    const id = (0, session_key_js_1.normalizeAgentId)(agentId);
    return list.findIndex((entry) => (0, session_key_js_1.normalizeAgentId)(entry.id) === id);
}
function resolveAgentModel(cfg, agentId) {
    const entry = (0, agent_scope_js_1.listAgentEntries)(cfg).find((agent) => (0, session_key_js_1.normalizeAgentId)(agent.id) === (0, session_key_js_1.normalizeAgentId)(agentId));
    const entryPrimary = (0, string_coerce_js_1.resolvePrimaryStringValue)(entry?.model);
    if (entryPrimary) {
        return entryPrimary;
    }
    return (0, string_coerce_js_1.resolvePrimaryStringValue)(cfg.agents?.defaults?.model);
}
function parseIdentityMarkdown(content) {
    return (0, identity_file_js_1.parseIdentityMarkdown)(content);
}
function loadAgentIdentity(workspace) {
    const parsed = (0, identity_file_js_1.loadAgentIdentityFromWorkspace)(workspace);
    if (!parsed) {
        return null;
    }
    return (0, identity_file_js_1.identityHasValues)(parsed) ? parsed : null;
}
function buildAgentSummaries(cfg) {
    const defaultAgentId = (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const configuredAgents = (0, agent_scope_js_1.listAgentEntries)(cfg);
    const orderedIds = configuredAgents.length > 0
        ? configuredAgents.map((agent) => (0, session_key_js_1.normalizeAgentId)(agent.id))
        : [defaultAgentId];
    const bindingCounts = new Map();
    for (const binding of (0, bindings_js_1.listRouteBindings)(cfg)) {
        const agentId = (0, session_key_js_1.normalizeAgentId)(binding.agentId);
        bindingCounts.set(agentId, (bindingCounts.get(agentId) ?? 0) + 1);
    }
    const ordered = orderedIds.filter((id, index) => orderedIds.indexOf(id) === index);
    return ordered.map((id) => {
        const workspace = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, id);
        const identity = loadAgentIdentity(workspace);
        const configIdentity = configuredAgents.find((agent) => (0, session_key_js_1.normalizeAgentId)(agent.id) === id)?.identity;
        const identityName = identity?.name ?? configIdentity?.name?.trim();
        const identityEmoji = identity?.emoji ?? configIdentity?.emoji?.trim();
        const identitySource = identity
            ? "identity"
            : configIdentity && (identityName || identityEmoji)
                ? "config"
                : undefined;
        return {
            id,
            name: (0, string_coerce_js_1.normalizeOptionalString)(configuredAgents.find((agent) => (0, session_key_js_1.normalizeAgentId)(agent.id) === id)?.name),
            identityName,
            identityEmoji,
            identitySource,
            workspace,
            agentDir: (0, agent_scope_js_1.resolveAgentDir)(cfg, id),
            model: resolveAgentModel(cfg, id),
            bindings: bindingCounts.get(id) ?? 0,
            isDefault: id === defaultAgentId,
        };
    });
}
function applyAgentConfig(cfg, params) {
    const agentId = (0, session_key_js_1.normalizeAgentId)(params.agentId);
    const name = params.name?.trim();
    const list = (0, agent_scope_js_1.listAgentEntries)(cfg);
    const index = findAgentEntryIndex(list, agentId);
    const base = index >= 0 ? list[index] : { id: agentId };
    const mergedIdentity = params.identity ? { ...base.identity, ...params.identity } : undefined;
    const nextEntry = {
        ...base,
        ...(name ? { name } : {}),
        ...(params.workspace ? { workspace: params.workspace } : {}),
        ...(params.agentDir ? { agentDir: params.agentDir } : {}),
        ...(params.model ? { model: params.model } : {}),
        ...(mergedIdentity ? { identity: mergedIdentity } : {}),
    };
    const nextList = [...list];
    if (index >= 0) {
        nextList[index] = nextEntry;
    }
    else {
        if (nextList.length === 0 && agentId !== (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg))) {
            nextList.push({ id: (0, agent_scope_js_1.resolveDefaultAgentId)(cfg) });
        }
        nextList.push(nextEntry);
    }
    return {
        ...cfg,
        agents: {
            ...cfg.agents,
            list: nextList,
        },
    };
}
function pruneAgentConfig(cfg, agentId) {
    const id = (0, session_key_js_1.normalizeAgentId)(agentId);
    const agents = (0, agent_scope_js_1.listAgentEntries)(cfg);
    const nextAgentsList = agents.filter((entry) => (0, session_key_js_1.normalizeAgentId)(entry.id) !== id);
    const nextAgents = nextAgentsList.length > 0 ? nextAgentsList : undefined;
    const bindings = cfg.bindings ?? [];
    const filteredBindings = bindings.filter((binding) => (0, session_key_js_1.normalizeAgentId)(binding.agentId) !== id);
    const allow = cfg.tools?.agentToAgent?.allow ?? [];
    const filteredAllow = allow.filter((entry) => entry !== id);
    const nextAgentsConfig = cfg.agents
        ? { ...cfg.agents, list: nextAgents }
        : nextAgents
            ? { list: nextAgents }
            : undefined;
    const nextTools = cfg.tools?.agentToAgent
        ? {
            ...cfg.tools,
            agentToAgent: {
                ...cfg.tools.agentToAgent,
                allow: filteredAllow.length > 0 ? filteredAllow : undefined,
            },
        }
        : cfg.tools;
    return {
        config: {
            ...cfg,
            agents: nextAgentsConfig,
            bindings: filteredBindings.length > 0 ? filteredBindings : undefined,
            tools: nextTools,
        },
        removedBindings: bindings.length - filteredBindings.length,
        removedAllow: allow.length - filteredAllow.length,
    };
}
