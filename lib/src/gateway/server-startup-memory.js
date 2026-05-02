"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGatewayMemoryBackend = startGatewayMemoryBackend;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const memory_search_js_1 = require("../agents/memory-search.js");
const memory_runtime_js_1 = require("../plugins/memory-runtime.js");
async function startGatewayMemoryBackend(params) {
    const agentIds = (0, agent_scope_js_1.listAgentIds)(params.cfg);
    for (const agentId of agentIds) {
        if (!(0, memory_search_js_1.resolveMemorySearchConfig)(params.cfg, agentId)) {
            continue;
        }
        const resolved = (0, memory_runtime_js_1.resolveActiveMemoryBackendConfig)({ cfg: params.cfg, agentId });
        if (!resolved) {
            continue;
        }
        if (resolved.backend !== "qmd" || !resolved.qmd) {
            continue;
        }
        const { manager, error } = await (0, memory_runtime_js_1.getActiveMemorySearchManager)({ cfg: params.cfg, agentId });
        if (!manager) {
            params.log.warn(`qmd memory startup initialization failed for agent "${agentId}": ${error ?? "unknown error"}`);
            continue;
        }
        params.log.info?.(`qmd memory startup initialization armed for agent "${agentId}"`);
    }
}
