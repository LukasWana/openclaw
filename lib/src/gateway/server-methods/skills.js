"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.skillsHandlers = void 0;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const exec_defaults_js_1 = require("../../agents/exec-defaults.js");
const skills_clawhub_js_1 = require("../../agents/skills-clawhub.js");
const skills_install_js_1 = require("../../agents/skills-install.js");
const skills_status_js_1 = require("../../agents/skills-status.js");
const skills_js_1 = require("../../agents/skills.js");
const workspace_dirs_js_1 = require("../../agents/workspace-dirs.js");
const config_js_1 = require("../../config/config.js");
const clawhub_js_1 = require("../../infra/clawhub.js");
const errors_js_1 = require("../../infra/errors.js");
const skills_remote_js_1 = require("../../infra/skills-remote.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const normalize_secret_input_js_1 = require("../../utils/normalize-secret-input.js");
const index_js_1 = require("../protocol/index.js");
function collectSkillBins(entries) {
    const bins = new Set();
    for (const entry of entries) {
        const required = entry.metadata?.requires?.bins ?? [];
        const anyBins = entry.metadata?.requires?.anyBins ?? [];
        const install = entry.metadata?.install ?? [];
        for (const bin of required) {
            const trimmed = bin.trim();
            if (trimmed) {
                bins.add(trimmed);
            }
        }
        for (const bin of anyBins) {
            const trimmed = bin.trim();
            if (trimmed) {
                bins.add(trimmed);
            }
        }
        for (const spec of install) {
            const specBins = spec?.bins ?? [];
            for (const bin of specBins) {
                const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(bin) ?? "";
                if (trimmed) {
                    bins.add(trimmed);
                }
            }
        }
    }
    return [...bins].toSorted();
}
exports.skillsHandlers = {
    "skills.status": ({ params, respond }) => {
        if (!(0, index_js_1.validateSkillsStatusParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid skills.status params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateSkillsStatusParams.errors)}`));
            return;
        }
        const cfg = (0, config_js_1.loadConfig)();
        const agentIdRaw = (0, string_coerce_js_1.normalizeOptionalString)(params?.agentId) ?? "";
        const agentId = agentIdRaw ? (0, session_key_js_1.normalizeAgentId)(agentIdRaw) : (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
        if (agentIdRaw) {
            const knownAgents = (0, agent_scope_js_1.listAgentIds)(cfg);
            if (!knownAgents.includes(agentId)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `unknown agent id "${agentIdRaw}"`));
                return;
            }
        }
        const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
        const report = (0, skills_status_js_1.buildWorkspaceSkillStatus)(workspaceDir, {
            config: cfg,
            eligibility: {
                remote: (0, skills_remote_js_1.getRemoteSkillEligibility)({
                    advertiseExecNode: (0, exec_defaults_js_1.canExecRequestNode)({
                        cfg,
                        agentId,
                    }),
                }),
            },
        });
        respond(true, report, undefined);
    },
    "skills.bins": ({ params, respond }) => {
        if (!(0, index_js_1.validateSkillsBinsParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid skills.bins params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateSkillsBinsParams.errors)}`));
            return;
        }
        const cfg = (0, config_js_1.loadConfig)();
        const workspaceDirs = (0, workspace_dirs_js_1.listAgentWorkspaceDirs)(cfg);
        const bins = new Set();
        for (const workspaceDir of workspaceDirs) {
            const entries = (0, skills_js_1.loadWorkspaceSkillEntries)(workspaceDir, { config: cfg });
            for (const bin of collectSkillBins(entries)) {
                bins.add(bin);
            }
        }
        respond(true, { bins: [...bins].toSorted() }, undefined);
    },
    "skills.search": async ({ params, respond }) => {
        if (!(0, index_js_1.validateSkillsSearchParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid skills.search params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateSkillsSearchParams.errors)}`));
            return;
        }
        try {
            const results = await (0, skills_clawhub_js_1.searchSkillsFromClawHub)({
                query: params.query,
                limit: params.limit,
            });
            respond(true, { results }, undefined);
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, errors_js_1.formatErrorMessage)(err)));
        }
    },
    "skills.detail": async ({ params, respond }) => {
        if (!(0, index_js_1.validateSkillsDetailParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid skills.detail params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateSkillsDetailParams.errors)}`));
            return;
        }
        try {
            const detail = await (0, clawhub_js_1.fetchClawHubSkillDetail)({
                slug: params.slug,
            });
            respond(true, detail, undefined);
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, errors_js_1.formatErrorMessage)(err)));
        }
    },
    "skills.install": async ({ params, respond }) => {
        if (!(0, index_js_1.validateSkillsInstallParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid skills.install params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateSkillsInstallParams.errors)}`));
            return;
        }
        const cfg = (0, config_js_1.loadConfig)();
        const workspaceDirRaw = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
        if (params && typeof params === "object" && "source" in params && params.source === "clawhub") {
            const p = params;
            const result = await (0, skills_clawhub_js_1.installSkillFromClawHub)({
                workspaceDir: workspaceDirRaw,
                slug: p.slug,
                version: p.version,
                force: Boolean(p.force),
            });
            respond(result.ok, result.ok
                ? {
                    ok: true,
                    message: `Installed ${result.slug}@${result.version}`,
                    stdout: "",
                    stderr: "",
                    code: 0,
                    slug: result.slug,
                    version: result.version,
                    targetDir: result.targetDir,
                }
                : result, result.ok ? undefined : (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, result.error));
            return;
        }
        const p = params;
        const result = await (0, skills_install_js_1.installSkill)({
            workspaceDir: workspaceDirRaw,
            skillName: p.name,
            installId: p.installId,
            dangerouslyForceUnsafeInstall: p.dangerouslyForceUnsafeInstall,
            timeoutMs: p.timeoutMs,
            config: cfg,
        });
        respond(result.ok, result, result.ok ? undefined : (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, result.message));
    },
    "skills.update": async ({ params, respond }) => {
        if (!(0, index_js_1.validateSkillsUpdateParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid skills.update params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateSkillsUpdateParams.errors)}`));
            return;
        }
        if (params && typeof params === "object" && "source" in params && params.source === "clawhub") {
            const p = params;
            if (!p.slug && !p.all) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, 'clawhub skills.update requires "slug" or "all"'));
                return;
            }
            if (p.slug && p.all) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, 'clawhub skills.update accepts either "slug" or "all", not both'));
                return;
            }
            const cfg = (0, config_js_1.loadConfig)();
            const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
            const results = await (0, skills_clawhub_js_1.updateSkillsFromClawHub)({
                workspaceDir,
                slug: p.slug,
            });
            const errors = results.filter((result) => !result.ok);
            respond(errors.length === 0, {
                ok: errors.length === 0,
                skillKey: p.slug ?? "*",
                config: {
                    source: "clawhub",
                    results,
                },
            }, errors.length === 0
                ? undefined
                : (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, errors.map((result) => result.error).join("; ")));
            return;
        }
        const p = params;
        const cfg = (0, config_js_1.loadConfig)();
        const skills = cfg.skills ? { ...cfg.skills } : {};
        const entries = skills.entries ? { ...skills.entries } : {};
        const current = entries[p.skillKey] ? { ...entries[p.skillKey] } : {};
        if (typeof p.enabled === "boolean") {
            current.enabled = p.enabled;
        }
        if (typeof p.apiKey === "string") {
            const trimmed = (0, normalize_secret_input_js_1.normalizeSecretInput)(p.apiKey);
            if (trimmed) {
                current.apiKey = trimmed;
            }
            else {
                delete current.apiKey;
            }
        }
        if (p.env && typeof p.env === "object") {
            const nextEnv = current.env ? { ...current.env } : {};
            for (const [key, value] of Object.entries(p.env)) {
                const trimmedKey = key.trim();
                if (!trimmedKey) {
                    continue;
                }
                const trimmedVal = value.trim();
                if (!trimmedVal) {
                    delete nextEnv[trimmedKey];
                }
                else {
                    nextEnv[trimmedKey] = trimmedVal;
                }
            }
            current.env = nextEnv;
        }
        entries[p.skillKey] = current;
        skills.entries = entries;
        const nextConfig = {
            ...cfg,
            skills,
        };
        await (0, config_js_1.writeConfigFile)(nextConfig);
        respond(true, { ok: true, skillKey: p.skillKey, config: current }, undefined);
    },
};
