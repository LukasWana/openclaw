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
exports.createFastTestModelSelectionState = createFastTestModelSelectionState;
exports.createModelSelectionState = createModelSelectionState;
exports.resolveModelDirectiveSelection = resolveModelDirectiveSelection;
exports.resolveContextTokens = resolveContextTokens;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const session_override_js_1 = require("../../agents/auth-profiles/session-override.js");
const context_js_1 = require("../../agents/context.js");
const defaults_js_1 = require("../../agents/defaults.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const model_overrides_js_1 = require("../../sessions/model-overrides.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const stored_model_override_js_1 = require("./stored-model-override.js");
function createFastTestModelSelectionState(params) {
    return {
        provider: params.provider,
        model: params.model,
        allowedModelKeys: new Set(),
        allowedModelCatalog: [],
        resetModelOverride: false,
        resolveDefaultThinkingLevel: async () => params.agentCfg?.thinkingDefault,
        resolveDefaultReasoningLevel: async () => "off",
        needsModelCatalog: false,
    };
}
function shouldLogModelSelectionTiming() {
    return process.env.OPENCLAW_DEBUG_INGRESS_TIMING === "1";
}
let modelCatalogRuntimePromise;
let sessionStoreRuntimePromise;
function loadModelCatalogRuntime() {
    modelCatalogRuntimePromise ?? (modelCatalogRuntimePromise = Promise.resolve().then(() => __importStar(require("../../agents/model-catalog.runtime.js"))));
    return modelCatalogRuntimePromise;
}
function loadSessionStoreRuntime() {
    sessionStoreRuntimePromise ?? (sessionStoreRuntimePromise = Promise.resolve().then(() => __importStar(require("../../config/sessions/store.runtime.js"))));
    return sessionStoreRuntimePromise;
}
const FUZZY_VARIANT_TOKENS = [
    "lightning",
    "preview",
    "mini",
    "fast",
    "turbo",
    "lite",
    "beta",
    "small",
    "nano",
];
function boundedLevenshteinDistance(a, b, maxDistance) {
    if (a === b) {
        return 0;
    }
    if (!a || !b) {
        return null;
    }
    const aLen = a.length;
    const bLen = b.length;
    if (Math.abs(aLen - bLen) > maxDistance) {
        return null;
    }
    // Standard DP with early exit. O(maxDistance * minLen) in common cases.
    const prev = Array.from({ length: bLen + 1 }, (_, idx) => idx);
    const curr = Array.from({ length: bLen + 1 }, () => 0);
    for (let i = 1; i <= aLen; i++) {
        curr[0] = i;
        let rowMin = curr[0];
        const aChar = a.charCodeAt(i - 1);
        for (let j = 1; j <= bLen; j++) {
            const cost = aChar === b.charCodeAt(j - 1) ? 0 : 1;
            curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
            if (curr[j] < rowMin) {
                rowMin = curr[j];
            }
        }
        if (rowMin > maxDistance) {
            return null;
        }
        for (let j = 0; j <= bLen; j++) {
            prev[j] = curr[j] ?? 0;
        }
    }
    const dist = prev[bLen] ?? null;
    if (dist == null || dist > maxDistance) {
        return null;
    }
    return dist;
}
function scoreFuzzyMatch(params) {
    const provider = (0, model_selection_js_1.normalizeProviderId)(params.provider);
    const model = params.model;
    const fragment = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.fragment);
    const providerLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(provider);
    const modelLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(model);
    const haystack = `${providerLower}/${modelLower}`;
    const key = (0, model_selection_js_1.modelKey)(provider, model);
    const scoreFragment = (value, weights) => {
        if (!fragment) {
            return 0;
        }
        let score = 0;
        if (value === fragment) {
            score = Math.max(score, weights.exact);
        }
        if (value.startsWith(fragment)) {
            score = Math.max(score, weights.starts);
        }
        if (value.includes(fragment)) {
            score = Math.max(score, weights.includes);
        }
        return score;
    };
    let score = 0;
    score += scoreFragment(haystack, { exact: 220, starts: 140, includes: 110 });
    score += scoreFragment(providerLower, {
        exact: 180,
        starts: 120,
        includes: 90,
    });
    score += scoreFragment(modelLower, {
        exact: 160,
        starts: 110,
        includes: 80,
    });
    // Best-effort typo tolerance for common near-misses like "claud" vs "claude".
    // Bounded to keep this cheap across large model sets.
    const distModel = boundedLevenshteinDistance(fragment, modelLower, 3);
    if (distModel != null) {
        score += (3 - distModel) * 70;
    }
    const aliases = params.aliasIndex.byKey.get(key) ?? [];
    for (const alias of aliases) {
        score += scoreFragment((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(alias), {
            exact: 140,
            starts: 90,
            includes: 60,
        });
    }
    if (modelLower.startsWith(providerLower)) {
        score += 30;
    }
    const fragmentVariants = FUZZY_VARIANT_TOKENS.filter((token) => fragment.includes(token));
    const modelVariants = FUZZY_VARIANT_TOKENS.filter((token) => modelLower.includes(token));
    const variantMatchCount = fragmentVariants.filter((token) => modelLower.includes(token)).length;
    const variantCount = modelVariants.length;
    if (fragmentVariants.length === 0 && variantCount > 0) {
        score -= variantCount * 30;
    }
    else if (fragmentVariants.length > 0) {
        if (variantMatchCount > 0) {
            score += variantMatchCount * 40;
        }
        if (variantMatchCount === 0) {
            score -= 20;
        }
    }
    const defaultProvider = (0, model_selection_js_1.normalizeProviderId)(params.defaultProvider);
    const isDefault = provider === defaultProvider && model === params.defaultModel;
    if (isDefault) {
        score += 20;
    }
    return {
        score,
        isDefault,
        variantCount,
        variantMatchCount,
        modelLength: modelLower.length,
        key,
    };
}
async function createModelSelectionState(params) {
    const timingEnabled = shouldLogModelSelectionTiming();
    const startMs = timingEnabled ? Date.now() : 0;
    const logStage = (stage, extra) => {
        if (!timingEnabled) {
            return;
        }
        const suffix = extra ? ` ${extra}` : "";
        console.log(`[model-selection] session=${params.sessionKey ?? "(no-session)"} stage=${stage} elapsedMs=${Date.now() - startMs}${suffix}`);
    };
    const { cfg, agentCfg, sessionEntry, sessionStore, sessionKey, parentSessionKey, storePath, defaultProvider, defaultModel, } = params;
    let provider = params.provider;
    let model = params.model;
    const hasAllowlist = agentCfg?.models && Object.keys(agentCfg.models).length > 0;
    const configuredModelCatalog = (0, model_selection_js_1.buildConfiguredModelCatalog)({ cfg });
    const needsModelCatalog = params.hasModelDirective;
    let allowedModelKeys = new Set();
    let allowedModelCatalog = configuredModelCatalog;
    let modelCatalog = null;
    let resetModelOverride = false;
    const agentEntry = params.agentId ? (0, agent_scope_js_1.resolveAgentConfig)(cfg, params.agentId) : undefined;
    const directStoredOverride = (0, model_selection_js_1.resolvePersistedOverrideModelRef)({
        defaultProvider,
        overrideProvider: sessionEntry?.providerOverride,
        overrideModel: sessionEntry?.modelOverride,
    });
    if (needsModelCatalog) {
        modelCatalog = await (await loadModelCatalogRuntime()).loadModelCatalog({ config: cfg });
        logStage("catalog-loaded", `entries=${modelCatalog.length}`);
        const allowed = (0, model_selection_js_1.buildAllowedModelSet)({
            cfg,
            catalog: modelCatalog,
            defaultProvider,
            defaultModel,
            agentId: params.agentId,
        });
        allowedModelCatalog = allowed.allowedCatalog;
        allowedModelKeys = allowed.allowedKeys;
        logStage("allowlist-built", `allowed=${allowedModelCatalog.length} keys=${allowedModelKeys.size}`);
    }
    else if (hasAllowlist) {
        const allowed = (0, model_selection_js_1.buildAllowedModelSet)({
            cfg,
            catalog: configuredModelCatalog,
            defaultProvider,
            defaultModel,
            agentId: params.agentId,
        });
        allowedModelCatalog = allowed.allowedCatalog;
        allowedModelKeys = allowed.allowedKeys;
        logStage("configured-allowlist-built", `allowed=${allowedModelCatalog.length} keys=${allowedModelKeys.size}`);
    }
    else if (configuredModelCatalog.length > 0) {
        logStage("configured-catalog-ready", `entries=${configuredModelCatalog.length}`);
    }
    if (sessionEntry && sessionStore && sessionKey && directStoredOverride) {
        const normalizedOverride = (0, model_selection_js_1.normalizeModelRef)(directStoredOverride.provider, directStoredOverride.model);
        const key = (0, model_selection_js_1.modelKey)(normalizedOverride.provider, normalizedOverride.model);
        if (allowedModelKeys.size > 0 && !allowedModelKeys.has(key)) {
            const { updated } = (0, model_overrides_js_1.applyModelOverrideToSessionEntry)({
                entry: sessionEntry,
                selection: { provider: defaultProvider, model: defaultModel, isDefault: true },
            });
            if (updated) {
                sessionStore[sessionKey] = sessionEntry;
                if (storePath) {
                    await (await loadSessionStoreRuntime()).updateSessionStore(storePath, (store) => {
                        store[sessionKey] = sessionEntry;
                    });
                }
            }
            resetModelOverride = updated;
        }
    }
    const storedOverride = (0, stored_model_override_js_1.resolveStoredModelOverride)({
        sessionEntry,
        sessionStore,
        sessionKey,
        parentSessionKey,
        defaultProvider,
    });
    // Skip stored session model override only when an explicit heartbeat.model
    // was resolved. Heartbeat runs without heartbeat.model should still inherit
    // the regular session/parent model override behavior.
    const skipStoredOverride = params.hasResolvedHeartbeatModelOverride === true;
    if (storedOverride?.model && !skipStoredOverride) {
        const normalizedStoredOverride = (0, model_selection_js_1.normalizeModelRef)(storedOverride.provider || defaultProvider, storedOverride.model);
        const key = (0, model_selection_js_1.modelKey)(normalizedStoredOverride.provider, normalizedStoredOverride.model);
        if (allowedModelKeys.size === 0 || allowedModelKeys.has(key)) {
            provider = normalizedStoredOverride.provider;
            model = normalizedStoredOverride.model;
        }
    }
    if (sessionEntry && sessionStore && sessionKey && sessionEntry.authProfileOverride) {
        const { ensureAuthProfileStore } = await Promise.resolve().then(() => __importStar(require("../../agents/auth-profiles.runtime.js")));
        const store = ensureAuthProfileStore(undefined, {
            allowKeychainPrompt: false,
        });
        logStage("auth-profile-store-loaded", `profiles=${Object.keys(store.profiles).length}`);
        const profile = store.profiles[sessionEntry.authProfileOverride];
        const providerKey = (0, model_selection_js_1.normalizeProviderId)(provider);
        if (!profile || (0, model_selection_js_1.normalizeProviderId)(profile.provider) !== providerKey) {
            await (0, session_override_js_1.clearSessionAuthProfileOverride)({
                sessionEntry,
                sessionStore,
                sessionKey,
                storePath,
            });
        }
    }
    let defaultThinkingLevel;
    const resolveDefaultThinkingLevel = async () => {
        if (defaultThinkingLevel) {
            return defaultThinkingLevel;
        }
        let catalogForThinking = modelCatalog ?? allowedModelCatalog;
        if (!catalogForThinking || catalogForThinking.length === 0) {
            modelCatalog = await (await loadModelCatalogRuntime()).loadModelCatalog({ config: cfg });
            logStage("catalog-loaded-for-thinking", `entries=${modelCatalog.length}`);
            catalogForThinking = modelCatalog;
        }
        const resolved = (0, model_selection_js_1.resolveThinkingDefault)({
            cfg,
            provider,
            model,
            catalog: catalogForThinking,
        });
        const agentThinkingDefault = agentEntry?.thinkingDefault;
        defaultThinkingLevel =
            agentThinkingDefault ??
                resolved ??
                agentCfg?.thinkingDefault ??
                "off";
        return defaultThinkingLevel;
    };
    const resolveDefaultReasoningLevel = async () => {
        let catalogForReasoning = modelCatalog ?? allowedModelCatalog;
        if (!catalogForReasoning || catalogForReasoning.length === 0) {
            modelCatalog = await (await loadModelCatalogRuntime()).loadModelCatalog({ config: cfg });
            logStage("catalog-loaded-for-reasoning", `entries=${modelCatalog.length}`);
            catalogForReasoning = modelCatalog;
        }
        return (0, model_selection_js_1.resolveReasoningDefault)({
            provider,
            model,
            catalog: catalogForReasoning,
        });
    };
    return {
        provider,
        model,
        allowedModelKeys,
        allowedModelCatalog,
        resetModelOverride,
        resolveDefaultThinkingLevel,
        resolveDefaultReasoningLevel,
        needsModelCatalog,
    };
}
function resolveModelDirectiveSelection(params) {
    const { raw, defaultProvider, defaultModel, aliasIndex, allowedModelKeys } = params;
    const rawTrimmed = raw.trim();
    const rawLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawTrimmed);
    const pickAliasForKey = (provider, model) => aliasIndex.byKey.get((0, model_selection_js_1.modelKey)(provider, model))?.[0];
    const buildSelection = (provider, model) => {
        const alias = pickAliasForKey(provider, model);
        return {
            provider,
            model,
            isDefault: provider === defaultProvider && model === defaultModel,
            ...(alias ? { alias } : undefined),
        };
    };
    const resolveFuzzy = (params) => {
        const fragment = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.fragment);
        if (!fragment) {
            return {};
        }
        const providerFilter = params.provider ? (0, model_selection_js_1.normalizeProviderId)(params.provider) : undefined;
        const candidates = [];
        for (const key of allowedModelKeys) {
            const slash = key.indexOf("/");
            if (slash <= 0) {
                continue;
            }
            const provider = (0, model_selection_js_1.normalizeProviderId)(key.slice(0, slash));
            const model = key.slice(slash + 1);
            if (providerFilter && provider !== providerFilter) {
                continue;
            }
            candidates.push({ provider, model });
        }
        // Also allow partial alias matches when the user didn't specify a provider.
        if (!params.provider) {
            const aliasMatches = [];
            for (const [aliasKey, entry] of aliasIndex.byAlias.entries()) {
                if (!aliasKey.includes(fragment)) {
                    continue;
                }
                aliasMatches.push({
                    provider: entry.ref.provider,
                    model: entry.ref.model,
                });
            }
            for (const match of aliasMatches) {
                const key = (0, model_selection_js_1.modelKey)(match.provider, match.model);
                if (!allowedModelKeys.has(key)) {
                    continue;
                }
                if (!candidates.some((c) => c.provider === match.provider && c.model === match.model)) {
                    candidates.push(match);
                }
            }
        }
        if (candidates.length === 0) {
            return {};
        }
        const scored = candidates
            .map((candidate) => {
            const details = scoreFuzzyMatch({
                provider: candidate.provider,
                model: candidate.model,
                fragment,
                aliasIndex,
                defaultProvider,
                defaultModel,
            });
            return Object.assign({ candidate }, details);
        })
            .toSorted((a, b) => {
            if (b.score !== a.score) {
                return b.score - a.score;
            }
            if (a.isDefault !== b.isDefault) {
                return a.isDefault ? -1 : 1;
            }
            if (a.variantMatchCount !== b.variantMatchCount) {
                return b.variantMatchCount - a.variantMatchCount;
            }
            if (a.variantCount !== b.variantCount) {
                return a.variantCount - b.variantCount;
            }
            if (a.modelLength !== b.modelLength) {
                return a.modelLength - b.modelLength;
            }
            return a.key.localeCompare(b.key);
        });
        const bestScored = scored[0];
        const best = bestScored?.candidate;
        if (!best || !bestScored) {
            return {};
        }
        const minScore = providerFilter ? 90 : 120;
        if (bestScored.score < minScore) {
            return {};
        }
        return { selection: buildSelection(best.provider, best.model) };
    };
    const resolved = (0, model_selection_js_1.resolveModelRefFromString)({
        raw: rawTrimmed,
        defaultProvider,
        aliasIndex,
    });
    if (!resolved) {
        const fuzzy = resolveFuzzy({ fragment: rawTrimmed });
        if (fuzzy.selection || fuzzy.error) {
            return fuzzy;
        }
        return {
            error: `Unrecognized model "${rawTrimmed}". Use /models to list providers, or /models <provider> to list models.`,
        };
    }
    const resolvedKey = (0, model_selection_js_1.modelKey)(resolved.ref.provider, resolved.ref.model);
    if (allowedModelKeys.size === 0 || allowedModelKeys.has(resolvedKey)) {
        return {
            selection: {
                provider: resolved.ref.provider,
                model: resolved.ref.model,
                isDefault: resolved.ref.provider === defaultProvider && resolved.ref.model === defaultModel,
                alias: resolved.alias,
            },
        };
    }
    // If the user specified a provider/model but the exact model isn't allowed,
    // attempt a fuzzy match within that provider.
    if (rawLower.includes("/")) {
        const slash = rawTrimmed.indexOf("/");
        const provider = (0, model_selection_js_1.normalizeProviderId)(rawTrimmed.slice(0, slash).trim());
        const fragment = rawTrimmed.slice(slash + 1).trim();
        const fuzzy = resolveFuzzy({ provider, fragment });
        if (fuzzy.selection || fuzzy.error) {
            return fuzzy;
        }
    }
    // Otherwise, try fuzzy matching across allowlisted models.
    const fuzzy = resolveFuzzy({ fragment: rawTrimmed });
    if (fuzzy.selection || fuzzy.error) {
        return fuzzy;
    }
    return {
        error: `Model "${resolved.ref.provider}/${resolved.ref.model}" is not allowed. Use /models to list providers, or /models <provider> to list models.`,
    };
}
function resolveContextTokens(params) {
    return (params.agentCfg?.contextTokens ??
        (0, context_js_1.resolveContextTokensForModel)({
            cfg: params.cfg,
            provider: params.provider,
            model: params.model,
            allowAsyncLoad: false,
        }) ??
        defaults_js_1.DEFAULT_CONTEXT_TOKENS);
}
