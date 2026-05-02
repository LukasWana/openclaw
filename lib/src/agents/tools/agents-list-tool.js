"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAgentsListTool = createAgentsListTool;
const typebox_1 = require("@sinclair/typebox");
const config_js_1 = require("../../config/config.js");
const session_key_js_1 = require("../../routing/session-key.js");
const agent_scope_js_1 = require("../agent-scope.js");
const common_js_1 = require("./common.js");
const sessions_helpers_js_1 = require("./sessions-helpers.js");
const AgentsListToolSchema = typebox_1.Type.Object({});
function createAgentsListTool(opts) {
    return {
        label: "Agents",
        name: "agents_list",
        description: 'List OpenClaw agent ids you can target with `sessions_spawn` when `runtime="subagent"` (based on subagent allowlists).',
        parameters: AgentsListToolSchema,
        execute: async () => {
            const cfg = (0, config_js_1.loadConfig)();
            const { mainKey, alias } = (0, sessions_helpers_js_1.resolveMainSessionAlias)(cfg);
            const requesterInternalKey = typeof opts?.agentSessionKey === "string" && opts.agentSessionKey.trim()
                ? (0, sessions_helpers_js_1.resolveInternalSessionKey)({
                    key: opts.agentSessionKey,
                    alias,
                    mainKey,
                })
                : alias;
            const requesterAgentId = (0, session_key_js_1.normalizeAgentId)(opts?.requesterAgentIdOverride ??
                (0, session_key_js_1.parseAgentSessionKey)(requesterInternalKey)?.agentId ??
                session_key_js_1.DEFAULT_AGENT_ID);
            const allowAgents = (0, agent_scope_js_1.resolveAgentConfig)(cfg, requesterAgentId)?.subagents?.allowAgents ??
                cfg?.agents?.defaults?.subagents?.allowAgents ??
                [];
            const allowAny = allowAgents.some((value) => value.trim() === "*");
            const allowSet = new Set(allowAgents
                .filter((value) => value.trim() && value.trim() !== "*")
                .map((value) => (0, session_key_js_1.normalizeAgentId)(value)));
            const configuredAgents = Array.isArray(cfg.agents?.list) ? cfg.agents?.list : [];
            const configuredIds = configuredAgents.map((entry) => (0, session_key_js_1.normalizeAgentId)(entry.id));
            const configuredNameMap = new Map();
            for (const entry of configuredAgents) {
                const name = entry?.name?.trim() ?? "";
                if (!name) {
                    continue;
                }
                configuredNameMap.set((0, session_key_js_1.normalizeAgentId)(entry.id), name);
            }
            const allowed = new Set();
            allowed.add(requesterAgentId);
            if (allowAny) {
                for (const id of configuredIds) {
                    allowed.add(id);
                }
            }
            else {
                for (const id of allowSet) {
                    allowed.add(id);
                }
            }
            const all = Array.from(allowed);
            const rest = all
                .filter((id) => id !== requesterAgentId)
                .toSorted((a, b) => a.localeCompare(b));
            const ordered = [requesterAgentId, ...rest];
            const agents = ordered.map((id) => ({
                id,
                name: configuredNameMap.get(id),
                configured: configuredIds.includes(id),
            }));
            return (0, common_js_1.jsonResult)({
                requester: requesterAgentId,
                allowAny,
                agents,
            });
        },
    };
}
