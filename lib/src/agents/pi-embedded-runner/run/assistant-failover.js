"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleAssistantFailover = handleAssistantFailover;
const ansi_js_1 = require("../../../terminal/ansi.js");
const failover_error_js_1 = require("../../failover-error.js");
const pi_embedded_helpers_js_1 = require("../../pi-embedded-helpers.js");
const failover_policy_js_1 = require("./failover-policy.js");
async function handleAssistantFailover(params) {
    let overloadProfileRotations = params.overloadProfileRotations;
    let decision = params.initialDecision;
    const sameModelIdleTimeoutRetry = () => {
        params.warn(`[llm-idle-timeout] ${(0, ansi_js_1.sanitizeForLog)(params.provider)}/${(0, ansi_js_1.sanitizeForLog)(params.modelId)} produced no reply before the idle watchdog; retrying same model`);
        return {
            action: "retry",
            overloadProfileRotations,
            retryKind: "same_model_idle_timeout",
            lastRetryFailoverReason: (0, failover_policy_js_1.mergeRetryFailoverReason)({
                previous: params.previousRetryFailoverReason,
                failoverReason: params.failoverReason,
                timedOut: true,
            }),
        };
    };
    if (decision.action === "rotate_profile") {
        if (params.lastProfileId) {
            const reason = params.timedOut ? "timeout" : params.assistantProfileFailureReason;
            await params.maybeMarkAuthProfileFailure({
                profileId: params.lastProfileId,
                reason,
                modelId: params.modelId,
            });
            if (params.timedOut && !params.isProbeSession) {
                params.warn(`Profile ${params.lastProfileId} timed out. Trying next account...`);
            }
            if (params.cloudCodeAssistFormatError) {
                params.warn(`Profile ${params.lastProfileId} hit Cloud Code Assist format error. Tool calls will be sanitized on retry.`);
            }
        }
        if (params.failoverReason === "overloaded") {
            overloadProfileRotations += 1;
            if (overloadProfileRotations > params.overloadProfileRotationLimit &&
                params.fallbackConfigured) {
                const status = (0, failover_error_js_1.resolveFailoverStatus)("overloaded");
                params.warn(`overload profile rotation cap reached for ${(0, ansi_js_1.sanitizeForLog)(params.provider)}/${(0, ansi_js_1.sanitizeForLog)(params.modelId)} after ${overloadProfileRotations} rotations; escalating to model fallback`);
                params.logAssistantFailoverDecision("fallback_model", { status });
                return {
                    action: "throw",
                    overloadProfileRotations,
                    error: new failover_error_js_1.FailoverError("The AI service is temporarily overloaded. Please try again in a moment.", {
                        reason: "overloaded",
                        provider: params.activeErrorContext.provider,
                        model: params.activeErrorContext.model,
                        profileId: params.lastProfileId,
                        status,
                    }),
                };
            }
        }
        if (params.failoverReason === "rate_limit") {
            params.maybeEscalateRateLimitProfileFallback({
                failoverProvider: params.activeErrorContext.provider,
                failoverModel: params.activeErrorContext.model,
                logFallbackDecision: params.logAssistantFailoverDecision,
            });
        }
        const rotated = await params.advanceAuthProfile();
        if (rotated) {
            params.logAssistantFailoverDecision("rotate_profile");
            await params.maybeBackoffBeforeOverloadFailover(params.failoverReason);
            return {
                action: "retry",
                overloadProfileRotations,
                lastRetryFailoverReason: (0, failover_policy_js_1.mergeRetryFailoverReason)({
                    previous: params.previousRetryFailoverReason,
                    failoverReason: params.failoverReason,
                    timedOut: params.timedOut,
                }),
            };
        }
        if (params.idleTimedOut && params.allowSameModelIdleTimeoutRetry) {
            return sameModelIdleTimeoutRetry();
        }
        decision = (0, failover_policy_js_1.resolveRunFailoverDecision)({
            stage: "assistant",
            aborted: params.aborted,
            externalAbort: params.externalAbort,
            fallbackConfigured: params.fallbackConfigured,
            failoverFailure: params.failoverFailure,
            failoverReason: params.failoverReason,
            timedOut: params.timedOut,
            timedOutDuringCompaction: params.timedOutDuringCompaction,
            profileRotated: true,
        });
    }
    if (decision.action === "fallback_model") {
        await params.maybeBackoffBeforeOverloadFailover(params.failoverReason);
        const message = (params.lastAssistant
            ? (0, pi_embedded_helpers_js_1.formatAssistantErrorText)(params.lastAssistant, {
                cfg: params.config,
                sessionKey: params.sessionKey,
                provider: params.activeErrorContext.provider,
                model: params.activeErrorContext.model,
            })
            : undefined) ||
            params.lastAssistant?.errorMessage?.trim() ||
            (params.timedOut
                ? "LLM request timed out."
                : params.rateLimitFailure
                    ? "LLM request rate limited."
                    : params.billingFailure
                        ? (0, pi_embedded_helpers_js_1.formatBillingErrorMessage)(params.activeErrorContext.provider, params.activeErrorContext.model)
                        : params.authFailure
                            ? "LLM request unauthorized."
                            : "LLM request failed.");
        const status = (0, failover_error_js_1.resolveFailoverStatus)(decision.reason) ?? ((0, pi_embedded_helpers_js_1.isTimeoutErrorMessage)(message) ? 408 : undefined);
        params.logAssistantFailoverDecision("fallback_model", { status });
        return {
            action: "throw",
            overloadProfileRotations,
            error: new failover_error_js_1.FailoverError(message, {
                reason: decision.reason,
                provider: params.activeErrorContext.provider,
                model: params.activeErrorContext.model,
                profileId: params.lastProfileId,
                status,
            }),
        };
    }
    if (decision.action === "surface_error") {
        if (!params.externalAbort && params.idleTimedOut && params.allowSameModelIdleTimeoutRetry) {
            return sameModelIdleTimeoutRetry();
        }
        params.logAssistantFailoverDecision("surface_error");
    }
    return {
        action: "continue_normal",
        overloadProfileRotations,
    };
}
