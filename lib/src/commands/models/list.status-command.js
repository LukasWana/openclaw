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
exports.modelsStatusCommand = modelsStatusCommand;
const node_path_1 = __importDefault(require("node:path"));
const agent_paths_js_1 = require("../../agents/agent-paths.js");
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const auth_health_js_1 = require("../../agents/auth-health.js");
const paths_js_1 = require("../../agents/auth-profiles/paths.js");
const store_js_1 = require("../../agents/auth-profiles/store.js");
const usage_js_1 = require("../../agents/auth-profiles/usage.js");
const model_auth_env_vars_js_1 = require("../../agents/model-auth-env-vars.js");
const model_auth_js_1 = require("../../agents/model-auth.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const config_js_1 = require("../../config/config.js");
const model_input_js_1 = require("../../config/model-input.js");
const shell_env_js_1 = require("../../infra/shell-env.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const theme_js_1 = require("../../terminal/theme.js");
const utils_js_1 = require("../../utils.js");
const list_auth_overview_js_1 = require("./list.auth-overview.js");
const list_format_js_1 = require("./list.format.js");
const load_config_js_1 = require("./load-config.js");
const shared_js_1 = require("./shared.js");
let providerUsageRuntimePromise;
function loadProviderUsageRuntime() {
    providerUsageRuntimePromise ?? (providerUsageRuntimePromise = Promise.resolve().then(() => __importStar(require("../../infra/provider-usage.js"))));
    return providerUsageRuntimePromise;
}
async function modelsStatusCommand(opts, runtime) {
    (0, shared_js_1.ensureFlagCompatibility)(opts);
    if (opts.plain && opts.probe) {
        throw new Error("--probe cannot be used with --plain output.");
    }
    const configPath = (0, config_js_1.createConfigIO)().configPath;
    const cfg = await (0, load_config_js_1.loadModelsConfig)({ commandName: "models status", runtime });
    const agentId = (0, shared_js_1.resolveKnownAgentId)({ cfg, rawAgentId: opts.agent });
    const agentDir = agentId ? (0, agent_scope_js_1.resolveAgentDir)(cfg, agentId) : (0, agent_paths_js_1.resolveOpenClawAgentDir)();
    const agentModelPrimary = agentId ? (0, agent_scope_js_1.resolveAgentExplicitModelPrimary)(cfg, agentId) : undefined;
    const agentFallbacksOverride = agentId
        ? (0, agent_scope_js_1.resolveAgentModelFallbacksOverride)(cfg, agentId)
        : undefined;
    const resolved = agentId
        ? (0, model_selection_js_1.resolveDefaultModelForAgent)({ cfg, agentId })
        : (0, model_selection_js_1.resolveConfiguredModelRef)({
            cfg,
            defaultProvider: shared_js_1.DEFAULT_PROVIDER,
            defaultModel: shared_js_1.DEFAULT_MODEL,
        });
    const rawDefaultsModel = (0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg.agents?.defaults?.model) ?? "";
    const rawModel = agentModelPrimary ?? rawDefaultsModel;
    const resolvedLabel = `${resolved.provider}/${resolved.model}`;
    const defaultLabel = rawModel || resolvedLabel;
    const defaultsFallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(cfg.agents?.defaults?.model);
    const fallbacks = agentFallbacksOverride ?? defaultsFallbacks;
    const imageModel = (0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg.agents?.defaults?.imageModel) ?? "";
    const imageFallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(cfg.agents?.defaults?.imageModel);
    const aliases = Object.entries(cfg.agents?.defaults?.models ?? {}).reduce((acc, [key, entry]) => {
        const alias = (0, string_coerce_js_1.normalizeOptionalString)(entry?.alias);
        if (alias) {
            acc[alias] = key;
        }
        return acc;
    }, {});
    const allowed = Object.keys(cfg.agents?.defaults?.models ?? {});
    const store = (0, store_js_1.ensureAuthProfileStore)(agentDir);
    const modelsPath = node_path_1.default.join(agentDir, "models.json");
    const providersFromStore = new Set(Object.values(store.profiles)
        .map((profile) => (0, model_selection_js_1.normalizeProviderId)(profile.provider))
        .filter((p) => Boolean(p)));
    const providersFromConfig = new Set(Object.keys(cfg.models?.providers ?? {})
        .map((p) => (typeof p === "string" ? (0, model_selection_js_1.normalizeProviderId)(p) : ""))
        .filter(Boolean));
    const providersFromModels = new Set();
    const providersInUse = new Set();
    for (const raw of [defaultLabel, ...fallbacks, imageModel, ...imageFallbacks, ...allowed]) {
        const parsed = (0, model_selection_js_1.parseModelRef)(raw ?? "", shared_js_1.DEFAULT_PROVIDER);
        if (parsed?.provider) {
            providersFromModels.add((0, model_selection_js_1.normalizeProviderId)(parsed.provider));
        }
    }
    for (const raw of [defaultLabel, ...fallbacks, imageModel, ...imageFallbacks]) {
        const parsed = (0, model_selection_js_1.parseModelRef)(raw ?? "", shared_js_1.DEFAULT_PROVIDER);
        if (parsed?.provider) {
            providersInUse.add((0, model_selection_js_1.normalizeProviderId)(parsed.provider));
        }
    }
    const providersFromEnv = new Set();
    // Use the shared provider-env registry so `models status` stays aligned with
    // env-backed providers beyond the text-model defaults (for example image-gen).
    for (const provider of Object.keys((0, model_auth_env_vars_js_1.resolveProviderEnvApiKeyCandidates)()).toSorted()) {
        if ((0, model_auth_js_1.resolveEnvApiKey)(provider)) {
            providersFromEnv.add(provider);
        }
    }
    const providers = Array.from(new Set([
        ...providersFromStore,
        ...providersFromConfig,
        ...providersFromModels,
        ...providersFromEnv,
    ]))
        .map((p) => (0, string_coerce_js_1.normalizeOptionalString)(p) ?? "")
        .filter(Boolean)
        .toSorted((a, b) => a.localeCompare(b));
    const applied = (0, shell_env_js_1.getShellEnvAppliedKeys)();
    const shellFallbackEnabled = (0, shell_env_js_1.shouldEnableShellEnvFallback)(process.env) || cfg.env?.shellEnv?.enabled === true;
    const providerAuth = providers
        .map((provider) => (0, list_auth_overview_js_1.resolveProviderAuthOverview)({ provider, cfg, store, modelsPath }))
        .filter((entry) => {
        const hasAny = entry.profiles.count > 0 || Boolean(entry.env) || Boolean(entry.modelsJson);
        return hasAny;
    });
    const providerAuthMap = new Map(providerAuth.map((entry) => [entry.provider, entry]));
    const missingProvidersInUse = Array.from(providersInUse)
        .filter((provider) => !providerAuthMap.has(provider))
        .filter((provider) => !(0, model_selection_js_1.isCliProvider)(provider, cfg))
        .toSorted((a, b) => a.localeCompare(b));
    const probeProfileIds = (() => {
        if (!opts.probeProfile) {
            return [];
        }
        const raw = Array.isArray(opts.probeProfile) ? opts.probeProfile : [opts.probeProfile];
        return raw
            .flatMap((value) => (value ?? "").split(","))
            .map((value) => value.trim())
            .filter(Boolean);
    })();
    const probeTimeoutMs = opts.probeTimeout ? Number(opts.probeTimeout) : 8000;
    if (!Number.isFinite(probeTimeoutMs) || probeTimeoutMs <= 0) {
        throw new Error("--probe-timeout must be a positive number (ms).");
    }
    const probeConcurrency = opts.probeConcurrency ? Number(opts.probeConcurrency) : 2;
    if (!Number.isFinite(probeConcurrency) || probeConcurrency <= 0) {
        throw new Error("--probe-concurrency must be > 0.");
    }
    const probeMaxTokens = opts.probeMaxTokens ? Number(opts.probeMaxTokens) : 8;
    if (!Number.isFinite(probeMaxTokens) || probeMaxTokens <= 0) {
        throw new Error("--probe-max-tokens must be > 0.");
    }
    const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({ cfg, defaultProvider: shared_js_1.DEFAULT_PROVIDER });
    const rawCandidates = [
        rawModel || resolvedLabel,
        ...fallbacks,
        imageModel,
        ...imageFallbacks,
        ...allowed,
    ].filter(Boolean);
    const resolvedCandidates = rawCandidates
        .map((raw) => (0, model_selection_js_1.resolveModelRefFromString)({
        raw: raw ?? "",
        defaultProvider: shared_js_1.DEFAULT_PROVIDER,
        aliasIndex,
    })?.ref)
        .filter((ref) => Boolean(ref));
    const modelCandidates = resolvedCandidates.map((ref) => `${ref.provider}/${ref.model}`);
    let probeSummary;
    if (opts.probe) {
        const [{ withProgressTotals }, { runAuthProbes }] = await Promise.all([
            Promise.resolve().then(() => __importStar(require("../../cli/progress.js"))),
            Promise.resolve().then(() => __importStar(require("./list.probe.js"))),
        ]);
        probeSummary = await withProgressTotals({ label: "Probing auth profiles…", total: 1 }, async (update) => {
            return await runAuthProbes({
                cfg,
                providers,
                modelCandidates,
                options: {
                    provider: opts.probeProvider,
                    profileIds: probeProfileIds,
                    timeoutMs: probeTimeoutMs,
                    concurrency: probeConcurrency,
                    maxTokens: probeMaxTokens,
                },
                onProgress: update,
            });
        });
    }
    const providersWithOauth = providerAuth
        .filter((entry) => entry.profiles.oauth > 0 || entry.profiles.token > 0 || entry.env?.value === "OAuth (env)")
        .map((entry) => {
        const count = entry.profiles.oauth + entry.profiles.token + (entry.env?.value === "OAuth (env)" ? 1 : 0);
        return `${entry.provider} (${count})`;
    });
    const authHealth = (0, auth_health_js_1.buildAuthHealthSummary)({
        store,
        cfg,
        warnAfterMs: auth_health_js_1.DEFAULT_OAUTH_WARN_MS,
    });
    const oauthProfiles = authHealth.profiles.filter((profile) => profile.type === "oauth" || profile.type === "token");
    const unusableProfiles = (() => {
        const now = Date.now();
        const out = [];
        for (const profileId of Object.keys(store.usageStats ?? {})) {
            const unusableUntil = (0, usage_js_1.resolveProfileUnusableUntilForDisplay)(store, profileId);
            if (!unusableUntil || now >= unusableUntil) {
                continue;
            }
            const stats = store.usageStats?.[profileId];
            const kind = typeof stats?.disabledUntil === "number" && now < stats.disabledUntil
                ? "disabled"
                : "cooldown";
            out.push({
                profileId,
                provider: store.profiles[profileId]?.provider,
                kind,
                reason: stats?.disabledReason,
                until: unusableUntil,
                remainingMs: unusableUntil - now,
            });
        }
        return out.toSorted((a, b) => a.remainingMs - b.remainingMs);
    })();
    const checkStatus = (() => {
        const hasExpiredOrMissing = oauthProfiles.some((profile) => ["expired", "missing"].includes(profile.status)) ||
            missingProvidersInUse.length > 0;
        const hasExpiring = oauthProfiles.some((profile) => profile.status === "expiring");
        if (hasExpiredOrMissing) {
            return 1;
        }
        if (hasExpiring) {
            return 2;
        }
        return 0;
    })();
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, {
            configPath,
            ...(agentId ? { agentId } : {}),
            agentDir,
            defaultModel: defaultLabel,
            resolvedDefault: resolvedLabel,
            fallbacks,
            imageModel: imageModel || null,
            imageFallbacks,
            ...(agentId
                ? {
                    modelConfig: {
                        defaultSource: agentModelPrimary ? "agent" : "defaults",
                        fallbacksSource: agentFallbacksOverride !== undefined ? "agent" : "defaults",
                    },
                }
                : {}),
            aliases,
            allowed,
            auth: {
                storePath: (0, paths_js_1.resolveAuthStorePathForDisplay)(agentDir),
                shellEnvFallback: {
                    enabled: shellFallbackEnabled,
                    appliedKeys: applied,
                },
                providersWithOAuth: providersWithOauth,
                missingProvidersInUse,
                providers: providerAuth,
                unusableProfiles,
                oauth: {
                    warnAfterMs: authHealth.warnAfterMs,
                    profiles: authHealth.profiles,
                    providers: authHealth.providers,
                },
                probes: probeSummary,
            },
        });
        if (opts.check) {
            runtime.exit(checkStatus);
        }
        return;
    }
    if (opts.plain) {
        runtime.log(resolvedLabel);
        if (opts.check) {
            runtime.exit(checkStatus);
        }
        return;
    }
    const rich = (0, list_format_js_1.isRich)(opts);
    const label = (value) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.accent, value.padEnd(14));
    const labelWithSource = (value, source) => label(source ? `${value} (${source})` : value);
    const displayDefault = rawModel && rawModel !== resolvedLabel ? `${resolvedLabel} (from ${rawModel})` : resolvedLabel;
    runtime.log(`${label("Config")}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.info, (0, utils_js_1.shortenHomePath)(configPath))}`);
    runtime.log(`${label("Agent dir")}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.info, (0, utils_js_1.shortenHomePath)(agentDir))}`);
    runtime.log(`${labelWithSource("Default", agentId ? (agentModelPrimary ? "agent" : "defaults") : undefined)}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.success, displayDefault)}`);
    runtime.log(`${labelWithSource(`Fallbacks (${fallbacks.length || 0})`, agentId ? (agentFallbacksOverride !== undefined ? "agent" : "defaults") : undefined)}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, fallbacks.length ? theme_js_1.theme.warn : theme_js_1.theme.muted, fallbacks.length ? fallbacks.join(", ") : "-")}`);
    runtime.log(`${labelWithSource("Image model", agentId ? "defaults" : undefined)}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, imageModel ? theme_js_1.theme.accentBright : theme_js_1.theme.muted, imageModel || "-")}`);
    runtime.log(`${labelWithSource(`Image fallbacks (${imageFallbacks.length || 0})`, agentId ? "defaults" : undefined)}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, imageFallbacks.length ? theme_js_1.theme.accentBright : theme_js_1.theme.muted, imageFallbacks.length ? imageFallbacks.join(", ") : "-")}`);
    runtime.log(`${label(`Aliases (${Object.keys(aliases).length || 0})`)}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, Object.keys(aliases).length ? theme_js_1.theme.accent : theme_js_1.theme.muted, Object.keys(aliases).length
        ? Object.entries(aliases)
            .map(([alias, target]) => rich
            ? `${theme_js_1.theme.accentDim(alias)} ${theme_js_1.theme.muted("->")} ${theme_js_1.theme.info(target)}`
            : `${alias} -> ${target}`)
            .join(", ")
        : "-")}`);
    runtime.log(`${label(`Configured models (${allowed.length || 0})`)}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, allowed.length ? theme_js_1.theme.info : theme_js_1.theme.muted, allowed.length ? allowed.join(", ") : "all")}`);
    runtime.log("");
    runtime.log((0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, "Auth overview"));
    runtime.log(`${label("Auth store")}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.info, (0, utils_js_1.shortenHomePath)((0, paths_js_1.resolveAuthStorePathForDisplay)(agentDir)))}`);
    runtime.log(`${label("Shell env")}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, shellFallbackEnabled ? theme_js_1.theme.success : theme_js_1.theme.muted, shellFallbackEnabled ? "on" : "off")}${applied.length ? (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ` (applied: ${applied.join(", ")})`) : ""}`);
    runtime.log(`${label(`Providers w/ OAuth/tokens (${providersWithOauth.length || 0})`)}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ":")} ${(0, theme_js_1.colorize)(rich, providersWithOauth.length ? theme_js_1.theme.info : theme_js_1.theme.muted, providersWithOauth.length ? providersWithOauth.join(", ") : "-")}`);
    const formatKey = (key) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.warn, key);
    const formatKeyValue = (key, value) => `${formatKey(key)}=${(0, theme_js_1.colorize)(rich, theme_js_1.theme.info, value)}`;
    const formatSeparator = () => (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, " | ");
    for (const entry of providerAuth) {
        const separator = formatSeparator();
        const bits = [];
        bits.push(formatKeyValue("effective", `${(0, theme_js_1.colorize)(rich, theme_js_1.theme.accentBright, entry.effective.kind)}:${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, entry.effective.detail)}`));
        if (entry.profiles.count > 0) {
            bits.push(formatKeyValue("profiles", `${entry.profiles.count} (oauth=${entry.profiles.oauth}, token=${entry.profiles.token}, api_key=${entry.profiles.apiKey})`));
            if (entry.profiles.labels.length > 0) {
                bits.push((0, theme_js_1.colorize)(rich, theme_js_1.theme.info, entry.profiles.labels.join(", ")));
            }
        }
        if (entry.env) {
            bits.push(formatKeyValue("env", `${entry.env.value}${separator}${formatKeyValue("source", entry.env.source)}`));
        }
        if (entry.modelsJson) {
            bits.push(formatKeyValue("models.json", `${entry.modelsJson.value}${separator}${formatKeyValue("source", entry.modelsJson.source)}`));
        }
        runtime.log(`- ${theme_js_1.theme.heading(entry.provider)} ${bits.join(separator)}`);
    }
    if (missingProvidersInUse.length > 0) {
        const { buildProviderAuthRecoveryHint } = await Promise.resolve().then(() => __importStar(require("../provider-auth-guidance.js")));
        runtime.log("");
        runtime.log((0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, "Missing auth"));
        for (const provider of missingProvidersInUse) {
            const hint = buildProviderAuthRecoveryHint({
                provider,
                config: cfg,
                includeEnvVar: true,
            });
            runtime.log(`- ${theme_js_1.theme.heading(provider)} ${hint}`);
        }
    }
    runtime.log("");
    runtime.log((0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, "OAuth/token status"));
    if (oauthProfiles.length === 0) {
        runtime.log((0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "- none"));
    }
    else {
        const { formatUsageWindowSummary, loadProviderUsageSummary, resolveUsageProviderId } = await loadProviderUsageRuntime();
        const usageByProvider = new Map();
        const usageProviders = Array.from(new Set(oauthProfiles
            .map((profile) => resolveUsageProviderId(profile.provider))
            .filter((provider) => Boolean(provider))));
        if (usageProviders.length > 0) {
            try {
                const usageSummary = await loadProviderUsageSummary({
                    providers: usageProviders,
                    agentDir,
                    timeoutMs: 3500,
                });
                for (const snapshot of usageSummary.providers) {
                    const formatted = formatUsageWindowSummary(snapshot, {
                        now: Date.now(),
                        maxWindows: 2,
                        includeResets: true,
                    });
                    if (formatted) {
                        usageByProvider.set(snapshot.provider, formatted);
                    }
                }
            }
            catch {
                // ignore usage failures
            }
        }
        const formatStatus = (status) => {
            if (status === "ok") {
                return (0, theme_js_1.colorize)(rich, theme_js_1.theme.success, "ok");
            }
            if (status === "static") {
                return (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "static");
            }
            if (status === "expiring") {
                return (0, theme_js_1.colorize)(rich, theme_js_1.theme.warn, "expiring");
            }
            if (status === "missing") {
                return (0, theme_js_1.colorize)(rich, theme_js_1.theme.warn, "unknown");
            }
            return (0, theme_js_1.colorize)(rich, theme_js_1.theme.error, "expired");
        };
        const profilesByProvider = new Map();
        for (const profile of oauthProfiles) {
            const current = profilesByProvider.get(profile.provider);
            if (current) {
                current.push(profile);
            }
            else {
                profilesByProvider.set(profile.provider, [profile]);
            }
        }
        for (const [provider, profiles] of profilesByProvider) {
            const usageKey = resolveUsageProviderId(provider);
            const usage = usageKey ? usageByProvider.get(usageKey) : undefined;
            const usageSuffix = usage ? (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ` usage: ${usage}`) : "";
            runtime.log(`- ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, provider)}${usageSuffix}`);
            for (const profile of profiles) {
                const labelText = profile.label || profile.profileId;
                const label = (0, theme_js_1.colorize)(rich, theme_js_1.theme.accent, labelText);
                const status = formatStatus(profile.status);
                const expiry = profile.status === "static"
                    ? ""
                    : profile.expiresAt
                        ? ` expires in ${(0, auth_health_js_1.formatRemainingShort)(profile.remainingMs)}`
                        : " expires unknown";
                runtime.log(`  - ${label} ${status}${expiry}`);
            }
        }
    }
    if (probeSummary) {
        const [{ getTerminalTableWidth, renderTable }, { describeProbeSummary, formatProbeLatency, sortProbeResults },] = await Promise.all([Promise.resolve().then(() => __importStar(require("../../terminal/table.js"))), Promise.resolve().then(() => __importStar(require("./list.probe.js")))]);
        runtime.log("");
        runtime.log((0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, "Auth probes"));
        if (probeSummary.results.length === 0) {
            runtime.log((0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "- none"));
        }
        else {
            const tableWidth = getTerminalTableWidth();
            const sorted = sortProbeResults(probeSummary.results);
            const statusColor = (status) => {
                if (status === "ok") {
                    return theme_js_1.theme.success;
                }
                if (status === "rate_limit") {
                    return theme_js_1.theme.warn;
                }
                if (status === "timeout" || status === "billing") {
                    return theme_js_1.theme.warn;
                }
                if (status === "auth" || status === "format") {
                    return theme_js_1.theme.error;
                }
                if (status === "no_model") {
                    return theme_js_1.theme.muted;
                }
                return theme_js_1.theme.muted;
            };
            const rows = sorted.map((result) => {
                const status = (0, theme_js_1.colorize)(rich, statusColor(result.status), result.status);
                const latency = formatProbeLatency(result.latencyMs);
                const modelLabel = result.model ?? `${result.provider}/-`;
                const modeLabel = result.mode ? ` ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, `(${result.mode})`)}` : "";
                const profile = `${(0, theme_js_1.colorize)(rich, theme_js_1.theme.accent, result.label)}${modeLabel}`;
                const detail = result.error?.trim();
                const detailLabel = detail ? `\n${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, `↳ ${detail}`)}` : "";
                const statusLabel = `${status}${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, ` · ${latency}`)}${detailLabel}`;
                return {
                    Model: (0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, modelLabel),
                    Profile: profile,
                    Status: statusLabel,
                };
            });
            runtime.log(renderTable({
                width: tableWidth,
                columns: [
                    { key: "Model", header: "Model", minWidth: 18 },
                    { key: "Profile", header: "Profile", minWidth: 24 },
                    { key: "Status", header: "Status", minWidth: 12 },
                ],
                rows,
            }).trimEnd());
            runtime.log((0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, describeProbeSummary(probeSummary)));
        }
    }
    if (opts.check) {
        runtime.exit(checkStatus);
    }
}
