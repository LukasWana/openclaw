"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.resolveSkillCommandInvocation = exports.listReservedChatSlashCommandNames = void 0;
exports.listSkillCommandsForWorkspace = listSkillCommandsForWorkspace;
exports.listSkillCommandsForAgents = listSkillCommandsForAgents;
const node_fs_1 = __importDefault(require("node:fs"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const exec_defaults_js_1 = require("../agents/exec-defaults.js");
const skills_js_1 = require("../agents/skills.js");
const globals_js_1 = require("../globals.js");
const skills_remote_js_1 = require("../infra/skills-remote.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const skill_commands_base_js_1 = require("./skill-commands-base.js");
var skill_commands_base_js_2 = require("./skill-commands-base.js");
Object.defineProperty(exports, "listReservedChatSlashCommandNames", { enumerable: true, get: function () { return skill_commands_base_js_2.listReservedChatSlashCommandNames; } });
Object.defineProperty(exports, "resolveSkillCommandInvocation", { enumerable: true, get: function () { return skill_commands_base_js_2.resolveSkillCommandInvocation; } });
function listSkillCommandsForWorkspace(params) {
    return (0, skills_js_1.buildWorkspaceSkillCommandSpecs)(params.workspaceDir, {
        config: params.cfg,
        agentId: params.agentId,
        skillFilter: params.skillFilter,
        eligibility: {
            remote: (0, skills_remote_js_1.getRemoteSkillEligibility)({
                advertiseExecNode: (0, exec_defaults_js_1.canExecRequestNode)({
                    cfg: params.cfg,
                    agentId: params.agentId,
                }),
            }),
        },
        reservedNames: (0, skill_commands_base_js_1.listReservedChatSlashCommandNames)(),
    });
}
function dedupeBySkillName(commands) {
    const seen = new Set();
    const out = [];
    for (const cmd of commands) {
        const key = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(cmd.skillName);
        if (key && seen.has(key)) {
            continue;
        }
        if (key) {
            seen.add(key);
        }
        out.push(cmd);
    }
    return out;
}
function listSkillCommandsForAgents(params) {
    const mergeSkillFilters = (existing, incoming) => {
        // undefined = no allowlist (unrestricted); [] = explicit empty allowlist (no skills).
        // If any agent is unrestricted for this workspace, keep command discovery unrestricted.
        if (existing === undefined || incoming === undefined) {
            return undefined;
        }
        // An empty allowlist contributes no skills but does not widen the merge to unrestricted.
        if (existing.length === 0) {
            return Array.from(new Set(incoming));
        }
        if (incoming.length === 0) {
            return Array.from(new Set(existing));
        }
        return Array.from(new Set([...existing, ...incoming]));
    };
    const agentIds = params.agentIds ?? (0, agent_scope_js_1.listAgentIds)(params.cfg);
    const used = (0, skill_commands_base_js_1.listReservedChatSlashCommandNames)();
    const entries = [];
    // Group by canonical workspace to avoid duplicate registration when multiple
    // agents share the same directory (#5717), while still honoring per-agent filters.
    const workspaceFilters = new Map();
    for (const agentId of agentIds) {
        const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, agentId);
        if (!node_fs_1.default.existsSync(workspaceDir)) {
            (0, globals_js_1.logVerbose)(`Skipping agent "${agentId}": workspace does not exist: ${workspaceDir}`);
            continue;
        }
        let canonicalDir;
        try {
            canonicalDir = node_fs_1.default.realpathSync(workspaceDir);
        }
        catch {
            (0, globals_js_1.logVerbose)(`Skipping agent "${agentId}": cannot resolve workspace: ${workspaceDir}`);
            continue;
        }
        const skillFilter = (0, agent_scope_js_1.resolveAgentSkillsFilter)(params.cfg, agentId);
        const existing = workspaceFilters.get(canonicalDir);
        if (existing) {
            existing.skillFilter = mergeSkillFilters(existing.skillFilter, skillFilter);
            continue;
        }
        workspaceFilters.set(canonicalDir, {
            workspaceDir,
            skillFilter,
        });
    }
    for (const { workspaceDir, skillFilter } of workspaceFilters.values()) {
        const commands = (0, skills_js_1.buildWorkspaceSkillCommandSpecs)(workspaceDir, {
            config: params.cfg,
            skillFilter,
            eligibility: {
                remote: (0, skills_remote_js_1.getRemoteSkillEligibility)({
                    advertiseExecNode: (0, exec_defaults_js_1.canExecRequestNode)({
                        cfg: params.cfg,
                    }),
                }),
            },
            reservedNames: used,
        });
        for (const command of commands) {
            used.add((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(command.name));
            entries.push(command);
        }
    }
    return dedupeBySkillName(entries);
}
exports.__testing = {
    dedupeBySkillName,
};
