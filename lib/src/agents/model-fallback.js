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
exports._probeThrottleInternals = exports.FallbackSummaryError = void 0;
exports.isFallbackSummaryError = isFallbackSummaryError;
exports.runWithModelFallback = runWithModelFallback;
exports.runWithImageModelFallback = runWithImageModelFallback;
const model_input_js_1 = require("../config/model-input.js");
const errors_js_1 = require("../infra/errors.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ansi_js_1 = require("../terminal/ansi.js");
const source_check_js_1 = require("./auth-profiles/source-check.js");
const defaults_js_1 = require("./defaults.js");
const failover_error_js_1 = require("./failover-error.js");
const failover_policy_js_1 = require("./failover-policy.js");
const live_model_switch_error_js_1 = require("./live-model-switch-error.js");
const model_fallback_observation_js_1 = require("./model-fallback-observation.js");
const model_selection_normalize_js_1 = require("./model-selection-normalize.js");
const model_selection_resolve_js_1 = require("./model-selection-resolve.js");
const errors_js_2 = require("./pi-embedded-helpers/errors.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("model-fallback");
/**
 * Structured error thrown when all model fallback candidates have been
 * exhausted. Carries per-attempt details so callers can build informative
 * user-facing messages (e.g. "rate-limited, retry in 30 s").
 */
class FallbackSummaryError extends Error {
    constructor(message, attempts, soonestCooldownExpiry, cause) {
        super(message, { cause });
        this.name = "FallbackSummaryError";
        this.attempts = attempts;
        this.soonestCooldownExpiry = soonestCooldownExpiry;
    }
}
exports.FallbackSummaryError = FallbackSummaryError;
function isFallbackSummaryError(err) {
    return err instanceof FallbackSummaryError;
}
/**
 * Fallback abort check. Only treats explicit AbortError names as user aborts.
 * Message-based checks (e.g., "aborted") can mask timeouts and skip fallback.
 */
function isFallbackAbortError(err) {
    if (!err || typeof err !== "object") {
        return false;
    }
    if ((0, failover_error_js_1.isFailoverError)(err)) {
        return false;
    }
    const name = "name" in err ? String(err.name) : "";
    return name === "AbortError";
}
function shouldRethrowAbort(err) {
    return isFallbackAbortError(err) && !(0, failover_error_js_1.isTimeoutError)(err);
}
function createModelCandidateCollector(allowlist) {
    const seen = new Set();
    const candidates = [];
    const addCandidate = (candidate, enforceAllowlist) => {
        if (!candidate.provider || !candidate.model) {
            return;
        }
        const key = (0, model_selection_normalize_js_1.modelKey)(candidate.provider, candidate.model);
        if (seen.has(key)) {
            return;
        }
        if (enforceAllowlist && allowlist && !allowlist.has(key)) {
            return;
        }
        seen.add(key);
        candidates.push(candidate);
    };
    const addExplicitCandidate = (candidate) => {
        addCandidate(candidate, false);
    };
    const addAllowlistedCandidate = (candidate) => {
        addCandidate(candidate, true);
    };
    return { candidates, addExplicitCandidate, addAllowlistedCandidate };
}
let modelFallbackAuthRuntimePromise;
async function loadModelFallbackAuthRuntime() {
    modelFallbackAuthRuntimePromise ?? (modelFallbackAuthRuntimePromise = Promise.resolve().then(() => __importStar(require("./model-fallback-auth.runtime.js"))));
    return await modelFallbackAuthRuntimePromise;
}
function buildFallbackSuccess(params) {
    return {
        result: params.result,
        provider: params.provider,
        model: params.model,
        attempts: params.attempts,
    };
}
async function runFallbackCandidate(params) {
    try {
        const result = params.options
            ? await params.run(params.provider, params.model, params.options)
            : await params.run(params.provider, params.model);
        return {
            ok: true,
            result,
        };
    }
    catch (err) {
        // Normalize abort-wrapped rate-limit errors (e.g. Google Vertex RESOURCE_EXHAUSTED)
        // so they become FailoverErrors and continue the fallback loop instead of aborting.
        const normalizedFailover = (0, failover_error_js_1.coerceToFailoverError)(err, {
            provider: params.provider,
            model: params.model,
        });
        if (shouldRethrowAbort(err) && !normalizedFailover) {
            throw err;
        }
        return { ok: false, error: normalizedFailover ?? err };
    }
}
async function runFallbackAttempt(params) {
    const runResult = await runFallbackCandidate({
        run: params.run,
        provider: params.provider,
        model: params.model,
        options: params.options,
    });
    if (runResult.ok) {
        return {
            success: buildFallbackSuccess({
                result: runResult.result,
                provider: params.provider,
                model: params.model,
                attempts: params.attempts,
            }),
        };
    }
    return { error: runResult.error };
}
function sameModelCandidate(a, b) {
    return a.provider === b.provider && a.model === b.model;
}
function recordFailedCandidateAttempt(params) {
    const described = (0, failover_error_js_1.describeFailoverError)(params.error);
    params.attempts.push({
        provider: params.candidate.provider,
        model: params.candidate.model,
        error: described.message,
        reason: described.reason ?? "unknown",
        status: described.status,
        code: described.code,
    });
    (0, model_fallback_observation_js_1.logModelFallbackDecision)({
        decision: "candidate_failed",
        runId: params.runId,
        requestedProvider: params.requestedProvider ?? params.candidate.provider,
        requestedModel: params.requestedModel ?? params.candidate.model,
        candidate: params.candidate,
        attempt: params.attempt,
        total: params.total,
        reason: described.reason,
        status: described.status,
        code: described.code,
        error: described.message,
        nextCandidate: params.nextCandidate,
        isPrimary: params.isPrimary,
        requestedModelMatched: params.requestedModelMatched,
        fallbackConfigured: params.fallbackConfigured,
    });
}
function throwFallbackFailureSummary(params) {
    if (params.attempts.length <= 1 && params.lastError) {
        throw params.lastError;
    }
    const summary = params.attempts.length > 0 ? params.attempts.map(params.formatAttempt).join(" | ") : "unknown";
    throw new FallbackSummaryError(`All ${params.label} failed (${params.attempts.length || params.candidates.length}): ${summary}`, params.attempts, params.soonestCooldownExpiry ?? null, params.lastError instanceof Error ? params.lastError : undefined);
}
function resolveFallbackSoonestCooldownExpiry(params) {
    if (!params.authRuntime || !params.authStore) {
        return null;
    }
    // Refresh from persisted state because embedded attempts can update auth
    // cooldowns through a separate store instance while the fallback loop runs.
    const refreshedStore = params.authRuntime.loadAuthProfileStoreForRuntime(params.agentDir, {
        readOnly: true,
        allowKeychainPrompt: false,
    });
    let soonest = null;
    for (const candidate of params.candidates) {
        const ids = params.authRuntime.resolveAuthProfileOrder({
            cfg: params.cfg,
            store: refreshedStore,
            provider: candidate.provider,
        });
        const candidateSoonest = params.authRuntime.getSoonestCooldownExpiry(refreshedStore, ids, {
            forModel: candidate.model,
        });
        if (typeof candidateSoonest === "number" &&
            Number.isFinite(candidateSoonest) &&
            (soonest === null || candidateSoonest < soonest)) {
            soonest = candidateSoonest;
        }
    }
    return soonest;
}
function resolveImageFallbackCandidates(params) {
    const aliasIndex = (0, model_selection_resolve_js_1.buildModelAliasIndex)({
        cfg: params.cfg ?? {},
        defaultProvider: params.defaultProvider,
    });
    const allowlist = (0, model_selection_resolve_js_1.buildConfiguredAllowlistKeys)({
        cfg: params.cfg,
        defaultProvider: params.defaultProvider,
    });
    const { candidates, addExplicitCandidate, addAllowlistedCandidate } = createModelCandidateCollector(allowlist);
    const addRaw = (raw, opts) => {
        const resolved = (0, model_selection_resolve_js_1.resolveModelRefFromString)({
            raw,
            defaultProvider: params.defaultProvider,
            aliasIndex,
        });
        if (!resolved) {
            return;
        }
        if (opts?.allowlist) {
            addAllowlistedCandidate(resolved.ref);
            return;
        }
        addExplicitCandidate(resolved.ref);
    };
    if (params.modelOverride?.trim()) {
        addRaw(params.modelOverride);
    }
    else {
        const primary = (0, model_input_js_1.resolveAgentModelPrimaryValue)(params.cfg?.agents?.defaults?.imageModel);
        if (primary?.trim()) {
            addRaw(primary);
        }
    }
    const imageFallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(params.cfg?.agents?.defaults?.imageModel);
    for (const raw of imageFallbacks) {
        // Explicitly configured image fallbacks should remain reachable even when a
        // model allowlist is present.
        addRaw(raw);
    }
    return candidates;
}
function resolveFallbackCandidates(params) {
    const primary = params.cfg
        ? (0, model_selection_resolve_js_1.resolveConfiguredModelRef)({
            cfg: params.cfg,
            defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
            defaultModel: defaults_js_1.DEFAULT_MODEL,
        })
        : null;
    const defaultProvider = primary?.provider ?? defaults_js_1.DEFAULT_PROVIDER;
    const defaultModel = primary?.model ?? defaults_js_1.DEFAULT_MODEL;
    const providerRaw = (0, string_coerce_js_1.normalizeOptionalString)(params.provider) || defaultProvider;
    const modelRaw = (0, string_coerce_js_1.normalizeOptionalString)(params.model) || defaultModel;
    const normalizedPrimary = (0, model_selection_normalize_js_1.normalizeModelRef)(providerRaw, modelRaw);
    const configuredPrimary = (0, model_selection_normalize_js_1.normalizeModelRef)(defaultProvider, defaultModel);
    const aliasIndex = (0, model_selection_resolve_js_1.buildModelAliasIndex)({
        cfg: params.cfg ?? {},
        defaultProvider,
    });
    const allowlist = (0, model_selection_resolve_js_1.buildConfiguredAllowlistKeys)({
        cfg: params.cfg,
        defaultProvider,
    });
    const { candidates, addExplicitCandidate } = createModelCandidateCollector(allowlist);
    addExplicitCandidate(normalizedPrimary);
    const modelFallbacks = (() => {
        if (params.fallbacksOverride !== undefined) {
            return params.fallbacksOverride;
        }
        const configuredFallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(params.cfg?.agents?.defaults?.model);
        // When user runs a different provider than config, only use configured fallbacks
        // if the current model is already in that chain (e.g. session on first fallback).
        if (normalizedPrimary.provider !== configuredPrimary.provider) {
            const isConfiguredFallback = configuredFallbacks.some((raw) => {
                const resolved = (0, model_selection_resolve_js_1.resolveModelRefFromString)({
                    raw,
                    defaultProvider,
                    aliasIndex,
                });
                return resolved ? sameModelCandidate(resolved.ref, normalizedPrimary) : false;
            });
            return isConfiguredFallback ? configuredFallbacks : [];
        }
        // Same provider: always use full fallback chain (model version differences within provider).
        return configuredFallbacks;
    })();
    for (const raw of modelFallbacks) {
        const resolved = (0, model_selection_resolve_js_1.resolveModelRefFromString)({
            raw,
            defaultProvider,
            aliasIndex,
        });
        if (!resolved) {
            continue;
        }
        // Fallbacks are explicit user intent; do not silently filter them by the
        // model allowlist.
        addExplicitCandidate(resolved.ref);
    }
    if (params.fallbacksOverride === undefined && primary?.provider && primary.model) {
        addExplicitCandidate({ provider: primary.provider, model: primary.model });
    }
    return candidates;
}
const lastProbeAttempt = new Map();
const MIN_PROBE_INTERVAL_MS = 30000; // 30 seconds between probes per key
const PROBE_MARGIN_MS = 2 * 60 * 1000;
const PROBE_SCOPE_DELIMITER = "::";
const PROBE_STATE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PROBE_KEYS = 256;
function resolveProbeThrottleKey(provider, agentDir) {
    const scope = (0, string_coerce_js_1.normalizeOptionalString)(agentDir) ?? "";
    return scope ? `${scope}${PROBE_SCOPE_DELIMITER}${provider}` : provider;
}
function pruneProbeState(now) {
    for (const [key, ts] of lastProbeAttempt) {
        if (!Number.isFinite(ts) || ts <= 0 || now - ts > PROBE_STATE_TTL_MS) {
            lastProbeAttempt.delete(key);
        }
    }
}
function enforceProbeStateCap() {
    while (lastProbeAttempt.size > MAX_PROBE_KEYS) {
        let oldestKey = null;
        let oldestTs = Number.POSITIVE_INFINITY;
        for (const [key, ts] of lastProbeAttempt) {
            if (ts < oldestTs) {
                oldestKey = key;
                oldestTs = ts;
            }
        }
        if (!oldestKey) {
            break;
        }
        lastProbeAttempt.delete(oldestKey);
    }
}
function isProbeThrottleOpen(now, throttleKey) {
    pruneProbeState(now);
    const lastProbe = lastProbeAttempt.get(throttleKey) ?? 0;
    return now - lastProbe >= MIN_PROBE_INTERVAL_MS;
}
function markProbeAttempt(now, throttleKey) {
    pruneProbeState(now);
    lastProbeAttempt.set(throttleKey, now);
    enforceProbeStateCap();
}
function shouldProbePrimaryDuringCooldown(params) {
    if (!params.isPrimary || !params.hasFallbackCandidates) {
        return false;
    }
    if (!isProbeThrottleOpen(params.now, params.throttleKey)) {
        return false;
    }
    const soonest = params.authRuntime.getSoonestCooldownExpiry(params.authStore, params.profileIds, {
        now: params.now,
        forModel: params.model,
    });
    if (soonest === null || !Number.isFinite(soonest)) {
        return true;
    }
    // Probe when cooldown already expired or within the configured margin.
    return params.now >= soonest - PROBE_MARGIN_MS;
}
/** @internal – exposed for unit tests only */
exports._probeThrottleInternals = {
    lastProbeAttempt,
    MIN_PROBE_INTERVAL_MS,
    PROBE_MARGIN_MS,
    PROBE_STATE_TTL_MS,
    MAX_PROBE_KEYS,
    resolveProbeThrottleKey,
    isProbeThrottleOpen,
    pruneProbeState,
    markProbeAttempt,
};
function resolveCooldownDecision(params) {
    const shouldProbe = shouldProbePrimaryDuringCooldown({
        isPrimary: params.isPrimary,
        hasFallbackCandidates: params.hasFallbackCandidates,
        now: params.now,
        throttleKey: params.probeThrottleKey,
        authRuntime: params.authRuntime,
        authStore: params.authStore,
        profileIds: params.profileIds,
        model: params.candidate.model,
    });
    const inferredReason = params.authRuntime.resolveProfilesUnavailableReason({
        store: params.authStore,
        profileIds: params.profileIds,
        now: params.now,
    }) ?? "unknown";
    const isPersistentAuthIssue = inferredReason === "auth" || inferredReason === "auth_permanent";
    if (isPersistentAuthIssue) {
        return {
            type: "skip",
            reason: inferredReason,
            error: `Provider ${params.candidate.provider} has ${inferredReason} issue (skipping all models)`,
        };
    }
    // Billing is semi-persistent: the user may fix their balance, or a transient
    // 402 might have been misclassified. Probe single-provider setups on the
    // standard throttle so they can recover without a restart; when fallbacks
    // exist, only probe near cooldown expiry so the fallback chain stays preferred.
    if (inferredReason === "billing") {
        const shouldProbeSingleProviderBilling = params.isPrimary &&
            !params.hasFallbackCandidates &&
            isProbeThrottleOpen(params.now, params.probeThrottleKey);
        if (params.isPrimary && (shouldProbe || shouldProbeSingleProviderBilling)) {
            return { type: "attempt", reason: inferredReason, markProbe: true };
        }
        return {
            type: "skip",
            reason: inferredReason,
            error: `Provider ${params.candidate.provider} has ${inferredReason} issue (skipping all models)`,
        };
    }
    const shouldAttemptDespiteCooldown = (params.isPrimary && (!params.requestedModel || shouldProbe)) ||
        (!params.isPrimary && (0, failover_policy_js_1.shouldUseTransientCooldownProbeSlot)(inferredReason));
    if (!shouldAttemptDespiteCooldown) {
        return {
            type: "skip",
            reason: inferredReason,
            error: `Provider ${params.candidate.provider} is in cooldown (all profiles unavailable)`,
        };
    }
    return {
        type: "attempt",
        reason: inferredReason,
        markProbe: params.isPrimary && shouldProbe,
    };
}
async function runWithModelFallback(params) {
    const candidates = resolveFallbackCandidates({
        cfg: params.cfg,
        provider: params.provider,
        model: params.model,
        fallbacksOverride: params.fallbacksOverride,
    });
    const authRuntime = params.cfg && (0, source_check_js_1.hasAnyAuthProfileStoreSource)(params.agentDir)
        ? await loadModelFallbackAuthRuntime()
        : null;
    const authStore = authRuntime
        ? authRuntime.ensureAuthProfileStore(params.agentDir, { allowKeychainPrompt: false })
        : null;
    const attempts = [];
    let lastError;
    const cooldownProbeUsedProviders = new Set();
    const hasFallbackCandidates = candidates.length > 1;
    for (let i = 0; i < candidates.length; i += 1) {
        const candidate = candidates[i];
        const isPrimary = i === 0;
        const requestedModel = params.provider === candidate.provider && params.model === candidate.model;
        let runOptions;
        let attemptedDuringCooldown = false;
        let transientProbeProviderForAttempt = null;
        if (authRuntime && authStore) {
            const profileIds = authRuntime.resolveAuthProfileOrder({
                cfg: params.cfg,
                store: authStore,
                provider: candidate.provider,
            });
            const isAnyProfileAvailable = profileIds.some((id) => !authRuntime.isProfileInCooldown(authStore, id, undefined, candidate.model));
            if (profileIds.length > 0 && !isAnyProfileAvailable) {
                // All profiles for this provider are in cooldown.
                const now = Date.now();
                const probeThrottleKey = resolveProbeThrottleKey(candidate.provider, params.agentDir);
                const decision = resolveCooldownDecision({
                    candidate,
                    isPrimary,
                    requestedModel,
                    hasFallbackCandidates,
                    now,
                    probeThrottleKey,
                    authRuntime,
                    authStore,
                    profileIds,
                });
                if (decision.type === "skip") {
                    attempts.push({
                        provider: candidate.provider,
                        model: candidate.model,
                        error: decision.error,
                        reason: decision.reason,
                    });
                    (0, model_fallback_observation_js_1.logModelFallbackDecision)({
                        decision: "skip_candidate",
                        runId: params.runId,
                        requestedProvider: params.provider,
                        requestedModel: params.model,
                        candidate,
                        attempt: i + 1,
                        total: candidates.length,
                        reason: decision.reason,
                        error: decision.error,
                        nextCandidate: candidates[i + 1],
                        isPrimary,
                        requestedModelMatched: requestedModel,
                        fallbackConfigured: hasFallbackCandidates,
                        profileCount: profileIds.length,
                    });
                    continue;
                }
                if (decision.markProbe) {
                    markProbeAttempt(now, probeThrottleKey);
                }
                if ((0, failover_policy_js_1.shouldAllowCooldownProbeForReason)(decision.reason)) {
                    // Probe at most once per provider per fallback run when all profiles
                    // are cooldowned. Re-probing every same-provider candidate can stall
                    // cross-provider fallback on providers with long internal retries.
                    const isTransientCooldownReason = (0, failover_policy_js_1.shouldUseTransientCooldownProbeSlot)(decision.reason);
                    if (isTransientCooldownReason && cooldownProbeUsedProviders.has(candidate.provider)) {
                        const error = `Provider ${candidate.provider} is in cooldown (probe already attempted this run)`;
                        attempts.push({
                            provider: candidate.provider,
                            model: candidate.model,
                            error,
                            reason: decision.reason,
                        });
                        (0, model_fallback_observation_js_1.logModelFallbackDecision)({
                            decision: "skip_candidate",
                            runId: params.runId,
                            requestedProvider: params.provider,
                            requestedModel: params.model,
                            candidate,
                            attempt: i + 1,
                            total: candidates.length,
                            reason: decision.reason,
                            error,
                            nextCandidate: candidates[i + 1],
                            isPrimary,
                            requestedModelMatched: requestedModel,
                            fallbackConfigured: hasFallbackCandidates,
                            profileCount: profileIds.length,
                        });
                        continue;
                    }
                    runOptions = { allowTransientCooldownProbe: true };
                    if (isTransientCooldownReason) {
                        transientProbeProviderForAttempt = candidate.provider;
                    }
                }
                attemptedDuringCooldown = true;
                (0, model_fallback_observation_js_1.logModelFallbackDecision)({
                    decision: "probe_cooldown_candidate",
                    runId: params.runId,
                    requestedProvider: params.provider,
                    requestedModel: params.model,
                    candidate,
                    attempt: i + 1,
                    total: candidates.length,
                    reason: decision.reason,
                    nextCandidate: candidates[i + 1],
                    isPrimary,
                    requestedModelMatched: requestedModel,
                    fallbackConfigured: hasFallbackCandidates,
                    allowTransientCooldownProbe: runOptions?.allowTransientCooldownProbe,
                    profileCount: profileIds.length,
                });
            }
        }
        const attemptRun = await runFallbackAttempt({
            run: params.run,
            ...candidate,
            attempts,
            options: runOptions,
        });
        if ("success" in attemptRun) {
            if (i > 0 || attempts.length > 0 || attemptedDuringCooldown) {
                (0, model_fallback_observation_js_1.logModelFallbackDecision)({
                    decision: "candidate_succeeded",
                    runId: params.runId,
                    requestedProvider: params.provider,
                    requestedModel: params.model,
                    candidate,
                    attempt: i + 1,
                    total: candidates.length,
                    previousAttempts: attempts,
                    isPrimary,
                    requestedModelMatched: requestedModel,
                    fallbackConfigured: hasFallbackCandidates,
                });
            }
            const notFoundAttempt = i > 0 ? attempts.find((a) => a.reason === "model_not_found") : undefined;
            if (notFoundAttempt) {
                log.warn(`Model "${(0, ansi_js_1.sanitizeForLog)(notFoundAttempt.provider)}/${(0, ansi_js_1.sanitizeForLog)(notFoundAttempt.model)}" not found. Fell back to "${(0, ansi_js_1.sanitizeForLog)(candidate.provider)}/${(0, ansi_js_1.sanitizeForLog)(candidate.model)}".`);
            }
            return attemptRun.success;
        }
        const err = attemptRun.error;
        {
            if (transientProbeProviderForAttempt) {
                const probeFailureReason = (0, failover_error_js_1.describeFailoverError)(err).reason;
                if (!(0, failover_policy_js_1.shouldPreserveTransientCooldownProbeSlot)(probeFailureReason)) {
                    cooldownProbeUsedProviders.add(transientProbeProviderForAttempt);
                }
            }
            // Context overflow errors should be handled by the inner runner's
            // compaction/retry logic, not by model fallback.  If one escapes as a
            // throw, rethrow it immediately rather than trying a different model
            // that may have a smaller context window and fail worse.
            const errMessage = (0, errors_js_1.formatErrorMessage)(err);
            if ((0, errors_js_2.isLikelyContextOverflowError)(errMessage)) {
                throw err;
            }
            const normalized = (0, failover_error_js_1.coerceToFailoverError)(err, {
                provider: candidate.provider,
                model: candidate.model,
            }) ?? err;
            // LiveSessionModelSwitchError during fallback means the session's
            // persisted model conflicts with this fallback candidate.  Treat it
            // as a known failover so the chain continues to the next candidate
            // instead of re-throwing and triggering infinite retry loops in the
            // outer runner.  (#58466)
            if (err instanceof live_model_switch_error_js_1.LiveSessionModelSwitchError) {
                const switchMsg = err.message;
                const switchNormalized = new failover_error_js_1.FailoverError(switchMsg, {
                    reason: "overloaded",
                    provider: candidate.provider,
                    model: candidate.model,
                });
                lastError = switchNormalized;
                recordFailedCandidateAttempt({
                    attempts,
                    candidate,
                    error: switchNormalized,
                    runId: params.runId,
                    requestedProvider: params.provider,
                    requestedModel: params.model,
                    attempt: i + 1,
                    total: candidates.length,
                    nextCandidate: candidates[i + 1],
                    isPrimary,
                    requestedModelMatched: requestedModel,
                    fallbackConfigured: hasFallbackCandidates,
                });
                continue;
            }
            // Even unrecognized errors should not abort the fallback loop when
            // there are remaining candidates.  Only abort/context-overflow errors
            // (handled above) are truly non-retryable.
            const isKnownFailover = (0, failover_error_js_1.isFailoverError)(normalized);
            if (!isKnownFailover && i === candidates.length - 1) {
                throw err;
            }
            lastError = isKnownFailover ? normalized : err;
            recordFailedCandidateAttempt({
                attempts,
                candidate,
                error: normalized,
                runId: params.runId,
                requestedProvider: params.provider,
                requestedModel: params.model,
                attempt: i + 1,
                total: candidates.length,
                nextCandidate: candidates[i + 1],
                isPrimary,
                requestedModelMatched: requestedModel,
                fallbackConfigured: hasFallbackCandidates,
            });
            await params.onError?.({
                provider: candidate.provider,
                model: candidate.model,
                error: isKnownFailover ? normalized : err,
                attempt: i + 1,
                total: candidates.length,
            });
        }
    }
    return throwFallbackFailureSummary({
        attempts,
        candidates,
        lastError,
        label: "models",
        formatAttempt: (attempt) => `${attempt.provider}/${attempt.model}: ${attempt.error}${attempt.reason ? ` (${attempt.reason})` : ""}`,
        soonestCooldownExpiry: resolveFallbackSoonestCooldownExpiry({
            authRuntime,
            authStore,
            agentDir: params.agentDir,
            cfg: params.cfg,
            candidates,
        }),
    });
}
async function runWithImageModelFallback(params) {
    const candidates = resolveImageFallbackCandidates({
        cfg: params.cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        modelOverride: params.modelOverride,
    });
    if (candidates.length === 0) {
        throw new Error("No image model configured. Set agents.defaults.imageModel.primary or agents.defaults.imageModel.fallbacks.");
    }
    const attempts = [];
    let lastError;
    for (let i = 0; i < candidates.length; i += 1) {
        const candidate = candidates[i];
        const attemptRun = await runFallbackAttempt({ run: params.run, ...candidate, attempts });
        if ("success" in attemptRun) {
            return attemptRun.success;
        }
        {
            const err = attemptRun.error;
            lastError = err;
            attempts.push({
                provider: candidate.provider,
                model: candidate.model,
                error: (0, errors_js_1.formatErrorMessage)(err),
            });
            await params.onError?.({
                provider: candidate.provider,
                model: candidate.model,
                error: err,
                attempt: i + 1,
                total: candidates.length,
            });
        }
    }
    return throwFallbackFailureSummary({
        attempts,
        candidates,
        lastError,
        label: "image models",
        formatAttempt: (attempt) => `${attempt.provider}/${attempt.model}: ${attempt.error}`,
    });
}
