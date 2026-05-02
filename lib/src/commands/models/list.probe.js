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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mapFailoverReasonToProbeStatus = mapFailoverReasonToProbeStatus;
exports.buildProbeTargets = buildProbeTargets;
exports.runAuthProbes = runAuthProbes;
exports.formatProbeLatency = formatProbeLatency;
exports.groupProbeResults = groupProbeResults;
exports.sortProbeResults = sortProbeResults;
exports.describeProbeSummary = describeProbeSummary;
const node_crypto_1 = __importDefault(require("node:crypto"));
const promises_1 = __importDefault(require("node:fs/promises"));
const agent_paths_js_1 = require("../../agents/agent-paths.js");
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const auth_profiles_js_1 = require("../../agents/auth-profiles.js");
const failover_error_js_1 = require("../../agents/failover-error.js");
const model_auth_js_1 = require("../../agents/model-auth.js");
const model_catalog_js_1 = require("../../agents/model-catalog.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const workspace_js_1 = require("../../agents/workspace.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const types_secrets_js_1 = require("../../config/types.secrets.js");
const resolve_js_1 = require("../../secrets/resolve.js");
const format_js_1 = require("../status-all/format.js");
const shared_js_1 = require("./shared.js");
const PROBE_PROMPT = "Reply with OK. Do not use tools.";
let embeddedRunnerModulePromise;
function loadEmbeddedRunnerModule() {
    embeddedRunnerModulePromise ?? (embeddedRunnerModulePromise = Promise.resolve().then(() => __importStar(require("../../agents/pi-embedded.js"))));
    return embeddedRunnerModulePromise;
}
function mapFailoverReasonToProbeStatus(reason) {
    if (!reason) {
        return "unknown";
    }
    if (reason === "auth" || reason === "auth_permanent") {
        // Keep probe output backward-compatible: permanent auth failures still
        // surface in the auth bucket instead of showing as unknown.
        return "auth";
    }
    if (reason === "rate_limit" || reason === "overloaded") {
        return "rate_limit";
    }
    if (reason === "billing") {
        return "billing";
    }
    if (reason === "timeout") {
        return "timeout";
    }
    if (reason === "model_not_found") {
        return "format";
    }
    if (reason === "format") {
        return "format";
    }
    return "unknown";
}
function buildCandidateMap(modelCandidates) {
    const map = new Map();
    for (const raw of modelCandidates) {
        const parsed = (0, model_selection_js_1.parseModelRef)(raw ?? "", shared_js_1.DEFAULT_PROVIDER);
        if (!parsed) {
            continue;
        }
        const list = map.get(parsed.provider) ?? [];
        if (!list.includes(parsed.model)) {
            list.push(parsed.model);
        }
        map.set(parsed.provider, list);
    }
    return map;
}
function selectProbeModel(params) {
    const { provider, candidates, catalog } = params;
    const direct = candidates.get(provider);
    if (direct && direct.length > 0) {
        return { provider, model: direct[0] };
    }
    const fromCatalog = catalog.find((entry) => (0, model_selection_js_1.normalizeProviderId)(entry.provider) === provider);
    if (fromCatalog) {
        return { provider, model: fromCatalog.id };
    }
    return null;
}
function mapEligibilityReasonToProbeReasonCode(reasonCode) {
    if (reasonCode === "missing_credential") {
        return "missing_credential";
    }
    if (reasonCode === "expired") {
        return "expired";
    }
    if (reasonCode === "invalid_expires") {
        return "invalid_expires";
    }
    if (reasonCode === "unresolved_ref") {
        return "unresolved_ref";
    }
    return "ineligible_profile";
}
function formatMissingCredentialProbeError(reasonCode) {
    const legacyLine = "Auth profile credentials are missing or expired.";
    if (reasonCode === "expired") {
        return `${legacyLine}\n↳ Auth reason [expired]: token credentials are expired.`;
    }
    if (reasonCode === "invalid_expires") {
        return `${legacyLine}\n↳ Auth reason [invalid_expires]: token expires must be a positive Unix ms timestamp.`;
    }
    if (reasonCode === "missing_credential") {
        return `${legacyLine}\n↳ Auth reason [missing_credential]: no inline credential or SecretRef is configured.`;
    }
    if (reasonCode === "unresolved_ref") {
        return `${legacyLine}\n↳ Auth reason [unresolved_ref]: configured SecretRef could not be resolved.`;
    }
    return `${legacyLine}\n↳ Auth reason [ineligible_profile]: profile is incompatible with provider config.`;
}
function resolveProbeSecretRef(profile, cfg) {
    const defaults = cfg.secrets?.defaults;
    if (profile.type === "api_key") {
        if ((0, types_secrets_js_1.normalizeSecretInputString)(profile.key) !== undefined) {
            return null;
        }
        return (0, types_secrets_js_1.coerceSecretRef)(profile.keyRef, defaults);
    }
    if (profile.type === "token") {
        if ((0, types_secrets_js_1.normalizeSecretInputString)(profile.token) !== undefined) {
            return null;
        }
        return (0, types_secrets_js_1.coerceSecretRef)(profile.tokenRef, defaults);
    }
    return null;
}
function formatUnresolvedRefProbeError(refLabel) {
    const legacyLine = "Auth profile credentials are missing or expired.";
    return `${legacyLine}\n↳ Auth reason [unresolved_ref]: could not resolve SecretRef "${refLabel}".`;
}
async function maybeResolveUnresolvedRefIssue(params) {
    if (!params.profile) {
        return null;
    }
    const ref = resolveProbeSecretRef(params.profile, params.cfg);
    if (!ref) {
        return null;
    }
    try {
        await (0, resolve_js_1.resolveSecretRefString)(ref, {
            config: params.cfg,
            env: process.env,
            cache: params.cache,
        });
        return null;
    }
    catch {
        return {
            reasonCode: "unresolved_ref",
            error: formatUnresolvedRefProbeError(`${ref.source}:${ref.provider}:${ref.id}`),
        };
    }
}
async function buildProbeTargets(params) {
    const { cfg, providers, modelCandidates, options } = params;
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)();
    const providerFilter = options.provider?.trim();
    const providerFilterKey = providerFilter ? (0, model_selection_js_1.normalizeProviderId)(providerFilter) : null;
    const profileFilter = new Set((options.profileIds ?? []).map((id) => id.trim()).filter(Boolean));
    const refResolveCache = {};
    const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: cfg });
    const candidates = buildCandidateMap(modelCandidates);
    const targets = [];
    const results = [];
    for (const provider of providers) {
        const providerKey = (0, model_selection_js_1.normalizeProviderId)(provider);
        if (providerFilterKey && providerKey !== providerFilterKey) {
            continue;
        }
        const model = selectProbeModel({
            provider: providerKey,
            candidates,
            catalog,
        });
        const profileIds = (0, auth_profiles_js_1.listProfilesForProvider)(store, providerKey);
        const explicitOrder = (() => {
            return ((0, model_selection_js_1.findNormalizedProviderValue)(store.order, providerKey) ??
                (0, model_selection_js_1.findNormalizedProviderValue)(cfg?.auth?.order, providerKey));
        })();
        const allowedProfiles = explicitOrder && explicitOrder.length > 0
            ? new Set((0, auth_profiles_js_1.resolveAuthProfileOrder)({ cfg, store, provider: providerKey }))
            : null;
        const filteredProfiles = profileFilter.size
            ? profileIds.filter((id) => profileFilter.has(id))
            : profileIds;
        if (filteredProfiles.length > 0) {
            for (const profileId of filteredProfiles) {
                const profile = store.profiles[profileId];
                const mode = profile?.type;
                const label = (0, auth_profiles_js_1.resolveAuthProfileDisplayLabel)({ cfg, store, profileId });
                if (explicitOrder && !explicitOrder.includes(profileId)) {
                    results.push({
                        provider: providerKey,
                        profileId,
                        model: model ? `${model.provider}/${model.model}` : undefined,
                        label,
                        source: "profile",
                        mode,
                        status: "unknown",
                        reasonCode: "excluded_by_auth_order",
                        error: "Excluded by auth.order for this provider.",
                    });
                    continue;
                }
                if (allowedProfiles && !allowedProfiles.has(profileId)) {
                    const eligibility = (0, auth_profiles_js_1.resolveAuthProfileEligibility)({
                        cfg,
                        store,
                        provider: providerKey,
                        profileId,
                    });
                    const reasonCode = mapEligibilityReasonToProbeReasonCode(eligibility.reasonCode);
                    results.push({
                        provider: providerKey,
                        model: model ? `${model.provider}/${model.model}` : undefined,
                        profileId,
                        label,
                        source: "profile",
                        mode,
                        status: "unknown",
                        reasonCode,
                        error: formatMissingCredentialProbeError(reasonCode),
                    });
                    continue;
                }
                const unresolvedRefIssue = await maybeResolveUnresolvedRefIssue({
                    cfg,
                    profile,
                    cache: refResolveCache,
                });
                if (unresolvedRefIssue) {
                    results.push({
                        provider: providerKey,
                        model: model ? `${model.provider}/${model.model}` : undefined,
                        profileId,
                        label,
                        source: "profile",
                        mode,
                        status: "unknown",
                        reasonCode: unresolvedRefIssue.reasonCode,
                        error: unresolvedRefIssue.error,
                    });
                    continue;
                }
                if (!model) {
                    results.push({
                        provider: providerKey,
                        model: undefined,
                        profileId,
                        label,
                        source: "profile",
                        mode,
                        status: "no_model",
                        reasonCode: "no_model",
                        error: "No model available for probe",
                    });
                    continue;
                }
                targets.push({
                    provider: providerKey,
                    model,
                    profileId,
                    label,
                    source: "profile",
                    mode,
                });
            }
            continue;
        }
        if (profileFilter.size > 0) {
            continue;
        }
        const envKey = (0, model_auth_js_1.resolveEnvApiKey)(providerKey);
        const hasUsableModelsJsonKey = (0, model_auth_js_1.hasUsableCustomProviderApiKey)(cfg, providerKey);
        if (!envKey && !hasUsableModelsJsonKey) {
            continue;
        }
        const label = envKey ? "env" : "models.json";
        const source = envKey ? "env" : "models.json";
        const mode = envKey?.source.includes("OAUTH_TOKEN") ? "oauth" : "api_key";
        if (!model) {
            results.push({
                provider: providerKey,
                model: undefined,
                label,
                source,
                mode,
                status: "no_model",
                reasonCode: "no_model",
                error: "No model available for probe",
            });
            continue;
        }
        targets.push({
            provider: providerKey,
            model,
            label,
            source,
            mode,
        });
    }
    return { targets, results };
}
async function probeTarget(params) {
    const { cfg, agentId, agentDir, workspaceDir, sessionDir, target, timeoutMs, maxTokens } = params;
    if (!target.model) {
        return {
            provider: target.provider,
            model: undefined,
            profileId: target.profileId,
            label: target.label,
            source: target.source,
            mode: target.mode,
            status: "no_model",
            reasonCode: "no_model",
            error: "No model available for probe",
        };
    }
    const model = target.model;
    const sessionId = `probe-${target.provider}-${node_crypto_1.default.randomUUID()}`;
    const sessionFile = (0, paths_js_1.resolveSessionTranscriptPath)(sessionId, agentId);
    await promises_1.default.mkdir(sessionDir, { recursive: true });
    const start = Date.now();
    const buildResult = (status, error) => ({
        provider: target.provider,
        model: `${model.provider}/${model.model}`,
        profileId: target.profileId,
        label: target.label,
        source: target.source,
        mode: target.mode,
        status,
        ...(error ? { error } : {}),
        latencyMs: Date.now() - start,
    });
    try {
        const { runEmbeddedPiAgent } = await loadEmbeddedRunnerModule();
        await runEmbeddedPiAgent({
            sessionId,
            sessionFile,
            agentId,
            workspaceDir,
            agentDir,
            config: cfg,
            prompt: PROBE_PROMPT,
            provider: target.model.provider,
            model: target.model.model,
            authProfileId: target.profileId,
            authProfileIdSource: target.profileId ? "user" : undefined,
            timeoutMs,
            runId: `probe-${node_crypto_1.default.randomUUID()}`,
            lane: `auth-probe:${target.provider}:${target.profileId ?? target.source}`,
            thinkLevel: "off",
            reasoningLevel: "off",
            verboseLevel: "off",
            streamParams: { maxTokens },
        });
        return buildResult("ok");
    }
    catch (err) {
        const described = (0, failover_error_js_1.describeFailoverError)(err);
        return buildResult(mapFailoverReasonToProbeStatus(described.reason), (0, format_js_1.redactSecrets)(described.message));
    }
}
async function runTargetsWithConcurrency(params) {
    const { cfg, targets, timeoutMs, maxTokens, onProgress } = params;
    const concurrency = Math.max(1, Math.min(targets.length || 1, params.concurrency));
    const agentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const agentDir = (0, agent_paths_js_1.resolveOpenClawAgentDir)();
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId) ?? (0, workspace_js_1.resolveDefaultAgentWorkspaceDir)();
    const sessionDir = (0, paths_js_1.resolveSessionTranscriptsDirForAgent)(agentId);
    await promises_1.default.mkdir(workspaceDir, { recursive: true });
    let completed = 0;
    const results = Array.from({ length: targets.length });
    let cursor = 0;
    const worker = async () => {
        while (true) {
            const index = cursor;
            cursor += 1;
            if (index >= targets.length) {
                return;
            }
            const target = targets[index];
            onProgress?.({
                completed,
                total: targets.length,
                label: `Probing ${target.provider}${target.profileId ? ` (${target.label})` : ""}`,
            });
            const result = await probeTarget({
                cfg,
                agentId,
                agentDir,
                workspaceDir,
                sessionDir,
                target,
                timeoutMs,
                maxTokens,
            });
            results[index] = result;
            completed += 1;
            onProgress?.({ completed, total: targets.length });
        }
    };
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    return results.filter((entry) => Boolean(entry));
}
async function runAuthProbes(params) {
    const startedAt = Date.now();
    const plan = await buildProbeTargets({
        cfg: params.cfg,
        providers: params.providers,
        modelCandidates: params.modelCandidates,
        options: params.options,
    });
    const totalTargets = plan.targets.length;
    params.onProgress?.({ completed: 0, total: totalTargets });
    const results = totalTargets
        ? await runTargetsWithConcurrency({
            cfg: params.cfg,
            targets: plan.targets,
            timeoutMs: params.options.timeoutMs,
            maxTokens: params.options.maxTokens,
            concurrency: params.options.concurrency,
            onProgress: params.onProgress,
        })
        : [];
    const finishedAt = Date.now();
    return {
        startedAt,
        finishedAt,
        durationMs: finishedAt - startedAt,
        totalTargets,
        options: params.options,
        results: [...plan.results, ...results],
    };
}
function formatProbeLatency(latencyMs) {
    if (!latencyMs && latencyMs !== 0) {
        return "-";
    }
    return (0, shared_js_1.formatMs)(latencyMs);
}
function groupProbeResults(results) {
    const map = new Map();
    for (const result of results) {
        const list = map.get(result.provider) ?? [];
        list.push(result);
        map.set(result.provider, list);
    }
    return map;
}
function sortProbeResults(results) {
    return results.slice().toSorted((a, b) => {
        const provider = a.provider.localeCompare(b.provider);
        if (provider !== 0) {
            return provider;
        }
        const aLabel = a.label || a.profileId || "";
        const bLabel = b.label || b.profileId || "";
        return aLabel.localeCompare(bLabel);
    });
}
function describeProbeSummary(summary) {
    if (summary.totalTargets === 0) {
        return "No probe targets.";
    }
    return `Probed ${summary.totalTargets} target${summary.totalTargets === 1 ? "" : "s"} in ${(0, shared_js_1.formatMs)(summary.durationMs)}`;
}
