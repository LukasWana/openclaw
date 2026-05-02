"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.agentsBindingsCommand = agentsBindingsCommand;
exports.agentsBindCommand = agentsBindCommand;
exports.agentsUnbindCommand = agentsUnbindCommand;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const bindings_js_1 = require("../config/bindings.js");
const config_js_1 = require("../config/config.js");
const logging_js_1 = require("../config/logging.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const runtime_js_2 = require("../runtime.js");
const agents_command_shared_js_1 = require("./agents.command-shared.js");
function describeBinding(binding) {
    const match = binding.match;
    const parts = [match.channel];
    if (match.accountId) {
        parts.push(`accountId=${match.accountId}`);
    }
    if (match.peer) {
        parts.push(`peer=${match.peer.kind}:${match.peer.id}`);
    }
    if (match.guildId) {
        parts.push(`guild=${match.guildId}`);
    }
    if (match.teamId) {
        parts.push(`team=${match.teamId}`);
    }
    return parts.join(" ");
}
function resolveAgentId(cfg, agentInput, params) {
    if (!cfg) {
        return null;
    }
    if (agentInput?.trim()) {
        return (0, session_key_js_1.normalizeAgentId)(agentInput);
    }
    if (params?.fallbackToDefault) {
        return (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    }
    return null;
}
function hasAgent(cfg, agentId) {
    if (!cfg) {
        return false;
    }
    const targetAgentId = (0, session_key_js_1.normalizeAgentId)(agentId);
    const agents = (0, agent_scope_js_1.listAgentEntries)(cfg);
    if (agents.length === 0) {
        return targetAgentId === (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    }
    return agents.some((agent) => (0, session_key_js_1.normalizeAgentId)(agent.id) === targetAgentId);
}
function formatBindingOwnerLine(binding) {
    return `${(0, session_key_js_1.normalizeAgentId)(binding.agentId)} <- ${describeBinding(binding)}`;
}
function resolveTargetAgentIdOrExit(params) {
    const agentId = resolveAgentId(params.cfg, params.agentInput?.trim(), {
        fallbackToDefault: true,
    });
    if (!agentId) {
        params.runtime.error("Unable to resolve agent id.");
        params.runtime.exit(1);
        return null;
    }
    if (!hasAgent(params.cfg, agentId)) {
        params.runtime.error(`Agent "${agentId}" not found.`);
        params.runtime.exit(1);
        return null;
    }
    return agentId;
}
function formatBindingConflicts(conflicts) {
    return conflicts.map((conflict) => `${describeBinding(conflict.binding)} (agent=${conflict.existingAgentId})`);
}
async function resolveParsedBindingsOrExit(params) {
    const specs = (params.bindValues ?? []).map((value) => value.trim()).filter(Boolean);
    if (specs.length === 0) {
        params.runtime.error(params.emptyMessage);
        params.runtime.exit(1);
        return null;
    }
    const { parseBindingSpecs } = await Promise.resolve().then(() => __importStar(require("./agents.bindings.js")));
    const parsed = parseBindingSpecs({ agentId: params.agentId, specs, config: params.cfg });
    if (parsed.errors.length > 0) {
        params.runtime.error(parsed.errors.join("\n"));
        params.runtime.exit(1);
        return null;
    }
    return parsed;
}
function emitJsonPayload(params) {
    if (!params.json) {
        return false;
    }
    (0, runtime_js_1.writeRuntimeJson)(params.runtime, params.payload);
    if ((params.conflictCount ?? 0) > 0) {
        params.runtime.exit(1);
    }
    return true;
}
async function resolveConfigAndTargetAgentIdOrExit(params) {
    const configSnapshot = await (0, agents_command_shared_js_1.requireValidConfigFileSnapshot)(params.runtime);
    if (!configSnapshot) {
        return null;
    }
    const cfg = configSnapshot.sourceConfig ?? configSnapshot.config;
    const agentId = resolveTargetAgentIdOrExit({
        cfg,
        runtime: params.runtime,
        agentInput: params.agentInput,
    });
    if (!agentId) {
        return null;
    }
    return { cfg, agentId, baseHash: configSnapshot.hash };
}
async function agentsBindingsCommand(opts, runtime = runtime_js_2.defaultRuntime) {
    const cfg = await (0, agents_command_shared_js_1.requireValidConfig)(runtime);
    if (!cfg) {
        return;
    }
    const filterAgentId = resolveAgentId(cfg, opts.agent?.trim());
    if (opts.agent && !filterAgentId) {
        runtime.error("Agent id is required.");
        runtime.exit(1);
        return;
    }
    if (filterAgentId && !hasAgent(cfg, filterAgentId)) {
        runtime.error(`Agent "${filterAgentId}" not found.`);
        runtime.exit(1);
        return;
    }
    const filtered = (0, bindings_js_1.listRouteBindings)(cfg).filter((binding) => !filterAgentId || (0, session_key_js_1.normalizeAgentId)(binding.agentId) === filterAgentId);
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, filtered.map((binding) => ({
            agentId: (0, session_key_js_1.normalizeAgentId)(binding.agentId),
            match: binding.match,
            description: describeBinding(binding),
        })));
        return;
    }
    if (filtered.length === 0) {
        runtime.log(filterAgentId ? `No routing bindings for agent "${filterAgentId}".` : "No routing bindings.");
        return;
    }
    runtime.log([
        "Routing bindings:",
        ...filtered.map((binding) => `- ${formatBindingOwnerLine(binding)}`),
    ].join("\n"));
}
async function agentsBindCommand(opts, runtime = runtime_js_2.defaultRuntime) {
    const resolved = await resolveConfigAndTargetAgentIdOrExit({
        runtime,
        agentInput: opts.agent,
    });
    if (!resolved) {
        return;
    }
    const { cfg, agentId, baseHash } = resolved;
    const parsed = await resolveParsedBindingsOrExit({
        runtime,
        cfg,
        agentId,
        bindValues: opts.bind,
        emptyMessage: "Provide at least one --bind <channel[:accountId]>.",
    });
    if (!parsed) {
        return;
    }
    const { applyAgentBindings } = await Promise.resolve().then(() => __importStar(require("./agents.bindings.js")));
    const result = applyAgentBindings(cfg, parsed.bindings);
    if (result.added.length > 0 || result.updated.length > 0) {
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: result.config,
            ...(baseHash !== undefined ? { baseHash } : {}),
        });
        if (!opts.json) {
            (0, logging_js_1.logConfigUpdated)(runtime);
        }
    }
    const payload = {
        agentId,
        added: result.added.map(describeBinding),
        updated: result.updated.map(describeBinding),
        skipped: result.skipped.map(describeBinding),
        conflicts: formatBindingConflicts(result.conflicts),
    };
    if (emitJsonPayload({ runtime, json: opts.json, payload, conflictCount: result.conflicts.length })) {
        return;
    }
    if (result.added.length > 0) {
        runtime.log("Added bindings:");
        for (const binding of result.added) {
            runtime.log(`- ${describeBinding(binding)}`);
        }
    }
    else if (result.updated.length === 0) {
        runtime.log("No new bindings added.");
    }
    if (result.updated.length > 0) {
        runtime.log("Updated bindings:");
        for (const binding of result.updated) {
            runtime.log(`- ${describeBinding(binding)}`);
        }
    }
    if (result.skipped.length > 0) {
        runtime.log("Already present:");
        for (const binding of result.skipped) {
            runtime.log(`- ${describeBinding(binding)}`);
        }
    }
    if (result.conflicts.length > 0) {
        runtime.error("Skipped bindings already claimed by another agent:");
        for (const conflict of result.conflicts) {
            runtime.error(`- ${describeBinding(conflict.binding)} (agent=${conflict.existingAgentId})`);
        }
        runtime.exit(1);
    }
}
async function agentsUnbindCommand(opts, runtime = runtime_js_2.defaultRuntime) {
    const resolved = await resolveConfigAndTargetAgentIdOrExit({
        runtime,
        agentInput: opts.agent,
    });
    if (!resolved) {
        return;
    }
    const { cfg, agentId, baseHash } = resolved;
    if (opts.all && (opts.bind?.length ?? 0) > 0) {
        runtime.error("Use either --all or --bind, not both.");
        runtime.exit(1);
        return;
    }
    if (opts.all) {
        const existing = (0, bindings_js_1.listRouteBindings)(cfg);
        const removed = existing.filter((binding) => (0, session_key_js_1.normalizeAgentId)(binding.agentId) === agentId);
        const keptRoutes = existing.filter((binding) => (0, session_key_js_1.normalizeAgentId)(binding.agentId) !== agentId);
        const nonRoutes = (cfg.bindings ?? []).filter((binding) => !(0, bindings_js_1.isRouteBinding)(binding));
        if (removed.length === 0) {
            runtime.log(`No bindings to remove for agent "${agentId}".`);
            return;
        }
        const next = {
            ...cfg,
            bindings: [...keptRoutes, ...nonRoutes].length > 0 ? [...keptRoutes, ...nonRoutes] : undefined,
        };
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: next,
            ...(baseHash !== undefined ? { baseHash } : {}),
        });
        if (!opts.json) {
            (0, logging_js_1.logConfigUpdated)(runtime);
        }
        const payload = {
            agentId,
            removed: removed.map(describeBinding),
            missing: [],
            conflicts: [],
        };
        if (emitJsonPayload({ runtime, json: opts.json, payload })) {
            return;
        }
        runtime.log(`Removed ${removed.length} binding(s) for "${agentId}".`);
        return;
    }
    const parsed = await resolveParsedBindingsOrExit({
        runtime,
        cfg,
        agentId,
        bindValues: opts.bind,
        emptyMessage: "Provide at least one --bind <channel[:accountId]> or use --all.",
    });
    if (!parsed) {
        return;
    }
    const { removeAgentBindings } = await Promise.resolve().then(() => __importStar(require("./agents.bindings.js")));
    const result = removeAgentBindings(cfg, parsed.bindings);
    if (result.removed.length > 0) {
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: result.config,
            ...(baseHash !== undefined ? { baseHash } : {}),
        });
        if (!opts.json) {
            (0, logging_js_1.logConfigUpdated)(runtime);
        }
    }
    const payload = {
        agentId,
        removed: result.removed.map(describeBinding),
        missing: result.missing.map(describeBinding),
        conflicts: formatBindingConflicts(result.conflicts),
    };
    if (emitJsonPayload({ runtime, json: opts.json, payload, conflictCount: result.conflicts.length })) {
        return;
    }
    if (result.removed.length > 0) {
        runtime.log("Removed bindings:");
        for (const binding of result.removed) {
            runtime.log(`- ${describeBinding(binding)}`);
        }
    }
    else {
        runtime.log("No bindings removed.");
    }
    if (result.missing.length > 0) {
        runtime.log("Not found:");
        for (const binding of result.missing) {
            runtime.log(`- ${describeBinding(binding)}`);
        }
    }
    if (result.conflicts.length > 0) {
        runtime.error("Bindings are owned by another agent:");
        for (const conflict of result.conflicts) {
            runtime.error(`- ${describeBinding(conflict.binding)} (agent=${conflict.existingAgentId})`);
        }
        runtime.exit(1);
    }
}
