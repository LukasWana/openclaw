"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PROVIDER = exports.DEFAULT_MODEL = exports.modelKey = exports.formatMs = exports.formatTokenK = exports.ensureFlagCompatibility = exports.isLocalBaseUrl = exports.normalizeAlias = void 0;
exports.loadValidConfigOrThrow = loadValidConfigOrThrow;
exports.updateConfig = updateConfig;
exports.resolveModelTarget = resolveModelTarget;
exports.resolveModelKeysFromEntries = resolveModelKeysFromEntries;
exports.buildAllowlistSet = buildAllowlistSet;
exports.resolveKnownAgentId = resolveKnownAgentId;
exports.upsertCanonicalModelConfigEntry = upsertCanonicalModelConfigEntry;
exports.mergePrimaryFallbackConfig = mergePrimaryFallbackConfig;
exports.applyDefaultModelPrimaryUpdate = applyDefaultModelPrimaryUpdate;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const defaults_js_1 = require("../../agents/defaults.js");
Object.defineProperty(exports, "DEFAULT_MODEL", { enumerable: true, get: function () { return defaults_js_1.DEFAULT_MODEL; } });
Object.defineProperty(exports, "DEFAULT_PROVIDER", { enumerable: true, get: function () { return defaults_js_1.DEFAULT_PROVIDER; } });
const model_selection_js_1 = require("../../agents/model-selection.js");
Object.defineProperty(exports, "modelKey", { enumerable: true, get: function () { return model_selection_js_1.modelKey; } });
const command_format_js_1 = require("../../cli/command-format.js");
const config_js_1 = require("../../config/config.js");
const issue_format_js_1 = require("../../config/issue-format.js");
const model_input_js_1 = require("../../config/model-input.js");
const session_key_js_1 = require("../../routing/session-key.js");
var alias_name_js_1 = require("./alias-name.js");
Object.defineProperty(exports, "normalizeAlias", { enumerable: true, get: function () { return alias_name_js_1.normalizeAlias; } });
var list_local_url_js_1 = require("./list.local-url.js");
Object.defineProperty(exports, "isLocalBaseUrl", { enumerable: true, get: function () { return list_local_url_js_1.isLocalBaseUrl; } });
const ensureFlagCompatibility = (opts) => {
    if (opts.json && opts.plain) {
        throw new Error("Choose either --json or --plain, not both.");
    }
};
exports.ensureFlagCompatibility = ensureFlagCompatibility;
const formatTokenK = (value) => {
    if (!value || !Number.isFinite(value)) {
        return "-";
    }
    if (value < 1024) {
        return `${Math.round(value)}`;
    }
    return `${Math.round(value / 1024)}k`;
};
exports.formatTokenK = formatTokenK;
const formatMs = (value) => {
    if (value === null || value === undefined) {
        return "-";
    }
    if (!Number.isFinite(value)) {
        return "-";
    }
    if (value < 1000) {
        return `${Math.round(value)}ms`;
    }
    return `${Math.round(value / 100) / 10}s`;
};
exports.formatMs = formatMs;
async function loadValidConfigOrThrow() {
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (!snapshot.valid) {
        const issues = (0, issue_format_js_1.formatConfigIssueLines)(snapshot.issues, "-").join("\n");
        throw new Error(`Invalid config at ${snapshot.path}\n${issues}`);
    }
    return snapshot.runtimeConfig ?? snapshot.config;
}
async function updateConfig(mutator) {
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (!snapshot.valid) {
        const issues = (0, issue_format_js_1.formatConfigIssueLines)(snapshot.issues, "-").join("\n");
        throw new Error(`Invalid config at ${snapshot.path}\n${issues}`);
    }
    const next = mutator(structuredClone(snapshot.sourceConfig ?? snapshot.config));
    await (0, config_js_1.replaceConfigFile)({
        nextConfig: next,
        baseHash: snapshot.hash,
    });
    return next;
}
function resolveModelTarget(params) {
    const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({
        cfg: params.cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
    });
    const resolved = (0, model_selection_js_1.resolveModelRefFromString)({
        raw: params.raw,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        aliasIndex,
    });
    if (!resolved) {
        throw new Error(`Invalid model reference: ${params.raw}`);
    }
    return resolved.ref;
}
function resolveModelKeysFromEntries(params) {
    const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({
        cfg: params.cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
    });
    return params.entries
        .map((entry) => (0, model_selection_js_1.resolveModelRefFromString)({
        raw: entry,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        aliasIndex,
    }))
        .filter((entry) => Boolean(entry))
        .map((entry) => (0, model_selection_js_1.modelKey)(entry.ref.provider, entry.ref.model));
}
function buildAllowlistSet(cfg) {
    const allowed = new Set();
    const models = cfg.agents?.defaults?.models ?? {};
    for (const raw of Object.keys(models)) {
        const parsed = (0, model_selection_js_1.parseModelRef)(raw, defaults_js_1.DEFAULT_PROVIDER);
        if (!parsed) {
            continue;
        }
        allowed.add((0, model_selection_js_1.modelKey)(parsed.provider, parsed.model));
    }
    return allowed;
}
function resolveKnownAgentId(params) {
    const raw = params.rawAgentId?.trim();
    if (!raw) {
        return undefined;
    }
    const agentId = (0, session_key_js_1.normalizeAgentId)(raw);
    const knownAgents = (0, agent_scope_js_1.listAgentIds)(params.cfg);
    if (!knownAgents.includes(agentId)) {
        throw new Error(`Unknown agent id "${raw}". Use "${(0, command_format_js_1.formatCliCommand)("openclaw agents list")}" to see configured agents.`);
    }
    return agentId;
}
function upsertCanonicalModelConfigEntry(models, params) {
    const key = (0, model_selection_js_1.modelKey)(params.provider, params.model);
    const legacyKey = (0, model_selection_js_1.legacyModelKey)(params.provider, params.model);
    if (!models[key]) {
        if (legacyKey && models[legacyKey]) {
            models[key] = models[legacyKey];
        }
        else {
            models[key] = {};
        }
    }
    if (legacyKey) {
        delete models[legacyKey];
    }
    return key;
}
function mergePrimaryFallbackConfig(existing, patch) {
    const base = existing && typeof existing === "object" ? existing : undefined;
    const next = { ...base };
    if (patch.primary !== undefined) {
        next.primary = patch.primary;
    }
    if (patch.fallbacks !== undefined) {
        next.fallbacks = patch.fallbacks;
    }
    return next;
}
function applyDefaultModelPrimaryUpdate(params) {
    const resolved = resolveModelTarget({ raw: params.modelRaw, cfg: params.cfg });
    const nextModels = {
        ...params.cfg.agents?.defaults?.models,
    };
    const key = upsertCanonicalModelConfigEntry(nextModels, resolved);
    const defaults = params.cfg.agents?.defaults ?? {};
    const existing = (0, model_input_js_1.toAgentModelListLike)(defaults[params.field]);
    return {
        ...params.cfg,
        agents: {
            ...params.cfg.agents,
            defaults: {
                ...defaults,
                [params.field]: mergePrimaryFallbackConfig(existing, { primary: key }),
                models: nextModels,
            },
        },
    };
}
/**
 * Model key format: "provider/model"
 *
 * The model key is displayed in `/model status` and used to reference models.
 * When using `/model <key>`, use the exact format shown (e.g., "openrouter/moonshotai/kimi-k2").
 *
 * For providers with hierarchical model IDs (e.g., OpenRouter), the model ID may include
 * sub-providers (e.g., "moonshotai/kimi-k2"), resulting in a key like "openrouter/moonshotai/kimi-k2".
 */
