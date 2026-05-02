"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toolsCatalogHandlers = void 0;
exports.buildToolsCatalogResult = buildToolsCatalogResult;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const tool_catalog_js_1 = require("../../agents/tool-catalog.js");
const tool_description_summary_js_1 = require("../../agents/tool-description-summary.js");
const config_js_1 = require("../../config/config.js");
const tools_js_1 = require("../../plugins/tools.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const index_js_1 = require("../protocol/index.js");
function resolveAgentIdOrRespondError(rawAgentId, respond) {
    const cfg = (0, config_js_1.loadConfig)();
    const knownAgents = (0, agent_scope_js_1.listAgentIds)(cfg);
    const requestedAgentId = (0, string_coerce_js_1.normalizeOptionalString)(rawAgentId) ?? "";
    const agentId = requestedAgentId || (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    if (requestedAgentId && !knownAgents.includes(agentId)) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `unknown agent id "${requestedAgentId}"`));
        return null;
    }
    return { cfg, agentId };
}
function buildCoreGroups() {
    return (0, tool_catalog_js_1.listCoreToolSections)().map((section) => ({
        id: section.id,
        label: section.label,
        source: "core",
        tools: section.tools.map((tool) => ({
            id: tool.id,
            label: tool.label,
            description: tool.description,
            source: "core",
            defaultProfiles: (0, tool_catalog_js_1.resolveCoreToolProfiles)(tool.id),
        })),
    }));
}
function buildPluginGroups(params) {
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, params.agentId);
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(params.cfg, params.agentId);
    const pluginTools = (0, tools_js_1.resolvePluginTools)({
        context: {
            config: params.cfg,
            workspaceDir,
            agentDir,
            agentId: params.agentId,
        },
        existingToolNames: params.existingToolNames,
        toolAllowlist: ["group:plugins"],
        suppressNameConflicts: true,
        allowGatewaySubagentBinding: true,
    });
    const groups = new Map();
    for (const tool of pluginTools) {
        const meta = (0, tools_js_1.getPluginToolMeta)(tool);
        const pluginId = meta?.pluginId ?? "plugin";
        const groupId = `plugin:${pluginId}`;
        const existing = groups.get(groupId) ??
            {
                id: groupId,
                label: pluginId,
                source: "plugin",
                pluginId,
                tools: [],
            };
        existing.tools.push({
            id: tool.name,
            label: (0, string_coerce_js_1.normalizeOptionalString)(tool.label) ?? tool.name,
            description: (0, tool_description_summary_js_1.summarizeToolDescriptionText)({
                rawDescription: typeof tool.description === "string" ? tool.description : undefined,
                displaySummary: tool.displaySummary,
            }),
            source: "plugin",
            pluginId,
            optional: meta?.optional,
            defaultProfiles: [],
        });
        groups.set(groupId, existing);
    }
    return [...groups.values()]
        .map((group) => ({
        ...group,
        tools: group.tools.toSorted((a, b) => a.id.localeCompare(b.id)),
    }))
        .toSorted((a, b) => a.label.localeCompare(b.label));
}
function buildToolsCatalogResult(params) {
    const agentId = (0, string_coerce_js_1.normalizeOptionalString)(params.agentId) || (0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg);
    const includePlugins = params.includePlugins !== false;
    const groups = buildCoreGroups();
    if (includePlugins) {
        const existingToolNames = new Set(groups.flatMap((group) => group.tools.map((tool) => tool.id)));
        groups.push(...buildPluginGroups({
            cfg: params.cfg,
            agentId,
            existingToolNames,
        }));
    }
    return {
        agentId,
        profiles: tool_catalog_js_1.PROFILE_OPTIONS.map((profile) => ({ id: profile.id, label: profile.label })),
        groups,
    };
}
exports.toolsCatalogHandlers = {
    "tools.catalog": ({ params, respond }) => {
        if (!(0, index_js_1.validateToolsCatalogParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid tools.catalog params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateToolsCatalogParams.errors)}`));
            return;
        }
        const resolved = resolveAgentIdOrRespondError(params.agentId, respond);
        if (!resolved) {
            return;
        }
        respond(true, buildToolsCatalogResult({
            cfg: resolved.cfg,
            agentId: resolved.agentId,
            includePlugins: params.includePlugins,
        }), undefined);
    },
};
