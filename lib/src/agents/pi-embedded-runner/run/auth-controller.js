"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createEmbeddedRunAuthController = createEmbeddedRunAuthController;
const errors_js_1 = require("../../../infra/errors.js");
const provider_runtime_js_1 = require("../../../plugins/provider-runtime.js");
const auth_profiles_js_1 = require("../../auth-profiles.js");
const failover_error_js_1 = require("../../failover-error.js");
const failover_policy_js_1 = require("../../failover-policy.js");
const model_auth_js_1 = require("../../model-auth.js");
const pi_embedded_helpers_js_1 = require("../../pi-embedded-helpers.js");
const provider_request_config_js_1 = require("../../provider-request-config.js");
const runtime_auth_refresh_js_1 = require("../../runtime-auth-refresh.js");
const helpers_js_1 = require("./helpers.js");
function createEmbeddedRunAuthController(params) {
    const applyPreparedRuntimeRequestOverrides = (paramsForApply) => {
        if (!paramsForApply.preparedAuth.baseUrl && !paramsForApply.preparedAuth.request) {
            return;
        }
        const runtimeRequestConfig = (0, provider_request_config_js_1.resolveProviderRequestConfig)({
            provider: paramsForApply.runtimeModel.provider,
            api: paramsForApply.runtimeModel.api,
            baseUrl: paramsForApply.preparedAuth.baseUrl ?? paramsForApply.runtimeModel.baseUrl,
            providerHeaders: paramsForApply.runtimeModel.headers &&
                typeof paramsForApply.runtimeModel.headers === "object"
                ? paramsForApply.runtimeModel.headers
                : undefined,
            request: (0, provider_request_config_js_1.sanitizeRuntimeProviderRequestOverrides)(paramsForApply.preparedAuth.request),
            capability: "llm",
            transport: "stream",
        });
        params.setRuntimeModel({
            ...paramsForApply.runtimeModel,
            ...(paramsForApply.preparedAuth.baseUrl
                ? { baseUrl: paramsForApply.preparedAuth.baseUrl }
                : {}),
            ...(runtimeRequestConfig.headers ? { headers: runtimeRequestConfig.headers } : {}),
        });
        params.setEffectiveModel({
            ...params.getEffectiveModel(),
            ...(paramsForApply.preparedAuth.baseUrl
                ? { baseUrl: paramsForApply.preparedAuth.baseUrl }
                : {}),
            ...(runtimeRequestConfig.headers ? { headers: runtimeRequestConfig.headers } : {}),
        });
    };
    const hasRefreshableRuntimeAuth = () => Boolean(params.getRuntimeAuthState()?.sourceApiKey.trim());
    const nextRuntimeAuthGeneration = () => (params.getRuntimeAuthState()?.generation ?? 0) + 1;
    const clearRuntimeAuthRefreshTimer = () => {
        const runtimeAuthState = params.getRuntimeAuthState();
        if (!runtimeAuthState?.refreshTimer) {
            return;
        }
        clearTimeout(runtimeAuthState.refreshTimer);
        runtimeAuthState.refreshTimer = undefined;
    };
    const stopRuntimeAuthRefreshTimer = () => {
        if (!params.getRuntimeAuthState()) {
            return;
        }
        params.setRuntimeAuthRefreshCancelled(true);
        clearRuntimeAuthRefreshTimer();
    };
    const refreshRuntimeAuth = async (reason) => {
        const runtimeAuthState = params.getRuntimeAuthState();
        if (!runtimeAuthState) {
            return;
        }
        if (runtimeAuthState.refreshInFlight) {
            await runtimeAuthState.refreshInFlight;
            return;
        }
        const refreshGeneration = runtimeAuthState.generation;
        const refreshProfileId = runtimeAuthState.profileId;
        let refreshPromise;
        refreshPromise = (async () => {
            const currentRuntimeAuthState = params.getRuntimeAuthState();
            const sourceApiKey = currentRuntimeAuthState?.sourceApiKey.trim() ?? "";
            if (!sourceApiKey) {
                throw new Error(`Runtime auth refresh requires a source credential.`);
            }
            const runtimeModel = params.getRuntimeModel();
            params.log.debug(`Refreshing runtime auth for ${runtimeModel.provider} (${reason})...`);
            const preparedAuth = await (0, provider_runtime_js_1.prepareProviderRuntimeAuth)({
                provider: runtimeModel.provider,
                config: params.config,
                workspaceDir: params.workspaceDir,
                env: process.env,
                context: {
                    config: params.config,
                    agentDir: params.agentDir,
                    workspaceDir: params.workspaceDir,
                    env: process.env,
                    provider: runtimeModel.provider,
                    modelId: params.getModelId(),
                    model: runtimeModel,
                    apiKey: sourceApiKey,
                    authMode: currentRuntimeAuthState?.authMode ?? "unknown",
                    profileId: currentRuntimeAuthState?.profileId,
                },
            });
            if (!preparedAuth?.apiKey) {
                throw new Error(`Provider "${runtimeModel.provider}" does not support runtime auth refresh.`);
            }
            const activeRuntimeAuthState = params.getRuntimeAuthState();
            if (!activeRuntimeAuthState ||
                activeRuntimeAuthState.generation !== refreshGeneration ||
                activeRuntimeAuthState.profileId !== refreshProfileId ||
                activeRuntimeAuthState.sourceApiKey.trim() !== sourceApiKey) {
                params.log.debug(`Ignoring stale runtime auth refresh for ${runtimeModel.provider}; auth state advanced before ${reason} refresh completed.`);
                return;
            }
            params.authStorage.setRuntimeApiKey(runtimeModel.provider, preparedAuth.apiKey);
            applyPreparedRuntimeRequestOverrides({ runtimeModel, preparedAuth });
            params.setRuntimeAuthState({
                ...activeRuntimeAuthState,
                expiresAt: preparedAuth.expiresAt,
            });
            if (preparedAuth.expiresAt) {
                const remaining = preparedAuth.expiresAt - Date.now();
                params.log.debug(`Runtime auth refreshed for ${runtimeModel.provider}; expires in ${Math.max(0, Math.floor(remaining / 1000))}s.`);
            }
        })()
            .catch((err) => {
            const runtimeModel = params.getRuntimeModel();
            params.log.warn(`Runtime auth refresh failed for ${runtimeModel.provider}: ${(0, errors_js_1.formatErrorMessage)(err)}`);
            throw err;
        })
            .finally(() => {
            const activeState = params.getRuntimeAuthState();
            if (activeState &&
                activeState.generation === refreshGeneration &&
                activeState.refreshInFlight === refreshPromise) {
                activeState.refreshInFlight = undefined;
            }
        });
        runtimeAuthState.refreshInFlight = refreshPromise;
        await refreshPromise;
    };
    const scheduleRuntimeAuthRefresh = () => {
        const runtimeAuthState = params.getRuntimeAuthState();
        if (!runtimeAuthState || params.getRuntimeAuthRefreshCancelled()) {
            return;
        }
        const runtimeModel = params.getRuntimeModel();
        if (!hasRefreshableRuntimeAuth()) {
            params.log.warn(`Skipping runtime auth refresh scheduling for ${runtimeModel.provider}; source credential missing.`);
            return;
        }
        if (!runtimeAuthState.expiresAt) {
            return;
        }
        clearRuntimeAuthRefreshTimer();
        const now = Date.now();
        const refreshAt = runtimeAuthState.expiresAt - helpers_js_1.RUNTIME_AUTH_REFRESH_MARGIN_MS;
        const delayMs = (0, runtime_auth_refresh_js_1.clampRuntimeAuthRefreshDelayMs)({
            refreshAt,
            now,
            minDelayMs: helpers_js_1.RUNTIME_AUTH_REFRESH_MIN_DELAY_MS,
        });
        const timer = setTimeout(() => {
            if (params.getRuntimeAuthRefreshCancelled()) {
                return;
            }
            refreshRuntimeAuth("scheduled")
                .then(() => scheduleRuntimeAuthRefresh())
                .catch(() => {
                if (params.getRuntimeAuthRefreshCancelled()) {
                    return;
                }
                const retryTimer = setTimeout(() => {
                    if (params.getRuntimeAuthRefreshCancelled()) {
                        return;
                    }
                    refreshRuntimeAuth("scheduled-retry")
                        .then(() => scheduleRuntimeAuthRefresh())
                        .catch(() => undefined);
                }, helpers_js_1.RUNTIME_AUTH_REFRESH_RETRY_MS);
                const activeRuntimeAuthState = params.getRuntimeAuthState();
                if (activeRuntimeAuthState) {
                    activeRuntimeAuthState.refreshTimer = retryTimer;
                }
                if (params.getRuntimeAuthRefreshCancelled() && activeRuntimeAuthState) {
                    clearTimeout(retryTimer);
                    activeRuntimeAuthState.refreshTimer = undefined;
                }
            });
        }, delayMs);
        runtimeAuthState.refreshTimer = timer;
        if (params.getRuntimeAuthRefreshCancelled()) {
            clearTimeout(timer);
            runtimeAuthState.refreshTimer = undefined;
        }
    };
    const resolveAuthProfileFailoverReason = (failoverParams) => {
        if (failoverParams.allInCooldown) {
            const profileIds = (failoverParams.profileIds ?? params.profileCandidates).filter((id) => typeof id === "string" && id.length > 0);
            return ((0, auth_profiles_js_1.resolveProfilesUnavailableReason)({
                store: params.authStore,
                profileIds,
            }) ?? "unknown");
        }
        const classified = (0, pi_embedded_helpers_js_1.classifyFailoverReason)(failoverParams.message, {
            provider: params.getProvider(),
        });
        return classified ?? "auth";
    };
    const throwAuthProfileFailover = (failoverParams) => {
        const provider = params.getProvider();
        const modelId = params.getModelId();
        const fallbackMessage = `No available auth profile for ${provider} (all in cooldown or unavailable).`;
        const message = failoverParams.message?.trim() ||
            (failoverParams.error ? (0, errors_js_1.formatErrorMessage)(failoverParams.error).trim() : "") ||
            fallbackMessage;
        const reason = resolveAuthProfileFailoverReason({
            allInCooldown: failoverParams.allInCooldown,
            message,
            profileIds: params.profileCandidates,
        });
        if (params.fallbackConfigured) {
            throw new failover_error_js_1.FailoverError(message, {
                reason,
                provider,
                model: modelId,
                status: (0, failover_error_js_1.resolveFailoverStatus)(reason),
                cause: failoverParams.error,
            });
        }
        if (failoverParams.error instanceof Error) {
            throw failoverParams.error;
        }
        throw new Error(message);
    };
    const resolveApiKeyForCandidate = async (candidate) => {
        return (0, model_auth_js_1.getApiKeyForModel)({
            model: params.getRuntimeModel(),
            cfg: params.config,
            profileId: candidate,
            store: params.authStore,
            agentDir: params.agentDir,
            lockedProfile: candidate != null && candidate === params.lockedProfileId,
        });
    };
    const applyApiKeyInfo = async (candidate) => {
        const apiKeyInfo = await resolveApiKeyForCandidate(candidate);
        params.setApiKeyInfo(apiKeyInfo);
        const resolvedProfileId = apiKeyInfo.profileId ?? candidate;
        if (!apiKeyInfo.apiKey) {
            if (apiKeyInfo.mode !== "aws-sdk") {
                const runtimeModel = params.getRuntimeModel();
                throw new Error(`No API key resolved for provider "${runtimeModel.provider}" (auth mode: ${apiKeyInfo.mode}).`);
            }
            params.setLastProfileId(resolvedProfileId);
            return;
        }
        let runtimeAuthHandled = false;
        const runtimeModel = params.getRuntimeModel();
        const preparedAuth = await (0, provider_runtime_js_1.prepareProviderRuntimeAuth)({
            provider: runtimeModel.provider,
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: process.env,
            context: {
                config: params.config,
                agentDir: params.agentDir,
                workspaceDir: params.workspaceDir,
                env: process.env,
                provider: runtimeModel.provider,
                modelId: params.getModelId(),
                model: runtimeModel,
                apiKey: apiKeyInfo.apiKey,
                authMode: apiKeyInfo.mode,
                profileId: apiKeyInfo.profileId,
            },
        });
        applyPreparedRuntimeRequestOverrides({ runtimeModel, preparedAuth: preparedAuth ?? {} });
        if (preparedAuth?.apiKey) {
            clearRuntimeAuthRefreshTimer();
            params.authStorage.setRuntimeApiKey(runtimeModel.provider, preparedAuth.apiKey);
            params.setRuntimeAuthState({
                generation: nextRuntimeAuthGeneration(),
                sourceApiKey: apiKeyInfo.apiKey,
                authMode: apiKeyInfo.mode,
                profileId: apiKeyInfo.profileId,
                expiresAt: preparedAuth.expiresAt,
            });
            if (preparedAuth.expiresAt) {
                scheduleRuntimeAuthRefresh();
            }
            runtimeAuthHandled = true;
        }
        if (!runtimeAuthHandled) {
            clearRuntimeAuthRefreshTimer();
            params.authStorage.setRuntimeApiKey(runtimeModel.provider, apiKeyInfo.apiKey);
            params.setRuntimeAuthState(null);
        }
        params.setLastProfileId(apiKeyInfo.profileId);
    };
    const advanceAuthProfile = async () => {
        if (params.lockedProfileId) {
            return false;
        }
        let nextIndex = params.getProfileIndex() + 1;
        while (nextIndex < params.profileCandidates.length) {
            const candidate = params.profileCandidates[nextIndex];
            if (candidate &&
                (0, auth_profiles_js_1.isProfileInCooldown)(params.authStore, candidate, undefined, params.getModelId())) {
                nextIndex += 1;
                continue;
            }
            try {
                await applyApiKeyInfo(candidate);
                params.setProfileIndex(nextIndex);
                params.setThinkLevel(params.initialThinkLevel);
                params.attemptedThinking.clear();
                return true;
            }
            catch (err) {
                if (candidate && candidate === params.lockedProfileId) {
                    throw err;
                }
                nextIndex += 1;
            }
        }
        return false;
    };
    const initializeAuthProfile = async () => {
        try {
            const autoProfileCandidates = params.profileCandidates.filter((candidate) => typeof candidate === "string" &&
                candidate.length > 0 &&
                candidate !== params.lockedProfileId);
            const modelId = params.getModelId();
            const allAutoProfilesInCooldown = autoProfileCandidates.length > 0 &&
                autoProfileCandidates.every((candidate) => (0, auth_profiles_js_1.isProfileInCooldown)(params.authStore, candidate, undefined, modelId));
            const unavailableReason = allAutoProfilesInCooldown
                ? ((0, auth_profiles_js_1.resolveProfilesUnavailableReason)({
                    store: params.authStore,
                    profileIds: autoProfileCandidates,
                }) ?? "unknown")
                : null;
            const allowTransientCooldownProbe = params.allowTransientCooldownProbe &&
                allAutoProfilesInCooldown &&
                (0, failover_policy_js_1.shouldAllowCooldownProbeForReason)(unavailableReason);
            let didTransientCooldownProbe = false;
            while (params.getProfileIndex() < params.profileCandidates.length) {
                const candidate = params.profileCandidates[params.getProfileIndex()];
                const inCooldown = candidate &&
                    candidate !== params.lockedProfileId &&
                    (0, auth_profiles_js_1.isProfileInCooldown)(params.authStore, candidate, undefined, modelId);
                if (inCooldown) {
                    if (allowTransientCooldownProbe && !didTransientCooldownProbe) {
                        didTransientCooldownProbe = true;
                        params.log.warn(`probing cooldowned auth profile for ${params.getProvider()}/${modelId} due to ${unavailableReason ?? "transient"} unavailability`);
                    }
                    else {
                        params.setProfileIndex(params.getProfileIndex() + 1);
                        continue;
                    }
                }
                await applyApiKeyInfo(params.profileCandidates[params.getProfileIndex()]);
                break;
            }
            if (params.getProfileIndex() >= params.profileCandidates.length) {
                throwAuthProfileFailover({ allInCooldown: true });
            }
        }
        catch (err) {
            if (err instanceof failover_error_js_1.FailoverError) {
                throw err;
            }
            if (params.profileCandidates[params.getProfileIndex()] === params.lockedProfileId) {
                throwAuthProfileFailover({ allInCooldown: false, error: err });
            }
            const advanced = await advanceAuthProfile();
            if (!advanced) {
                throwAuthProfileFailover({ allInCooldown: false, error: err });
            }
        }
    };
    const maybeRefreshRuntimeAuthForAuthError = async (errorText, retried) => {
        if (!params.getRuntimeAuthState() || retried) {
            return false;
        }
        if (!(0, pi_embedded_helpers_js_1.isFailoverErrorMessage)(errorText, { provider: params.getProvider() })) {
            return false;
        }
        if ((0, pi_embedded_helpers_js_1.classifyFailoverReason)(errorText, { provider: params.getProvider() }) !== "auth") {
            return false;
        }
        try {
            await refreshRuntimeAuth("auth-error");
            scheduleRuntimeAuthRefresh();
            return true;
        }
        catch {
            return false;
        }
    };
    return {
        advanceAuthProfile,
        initializeAuthProfile,
        maybeRefreshRuntimeAuthForAuthError,
        stopRuntimeAuthRefreshTimer,
    };
}
