"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logModelFallbackDecision = logModelFallbackDecision;
const subsystem_js_1 = require("../logging/subsystem.js");
const ansi_js_1 = require("../terminal/ansi.js");
const pi_embedded_error_observation_js_1 = require("./pi-embedded-error-observation.js");
const decisionLog = (0, subsystem_js_1.createSubsystemLogger)("model-fallback").child("decision");
function buildErrorObservationFields(error) {
    const observed = (0, pi_embedded_error_observation_js_1.buildTextObservationFields)(error);
    return {
        errorPreview: observed.textPreview,
        errorHash: observed.textHash,
        errorFingerprint: observed.textFingerprint,
        httpCode: observed.httpCode,
        providerErrorType: observed.providerErrorType,
        providerErrorMessagePreview: observed.providerErrorMessagePreview,
        requestIdHash: observed.requestIdHash,
    };
}
function logModelFallbackDecision(params) {
    const nextText = params.nextCandidate
        ? `${(0, ansi_js_1.sanitizeForLog)(params.nextCandidate.provider)}/${(0, ansi_js_1.sanitizeForLog)(params.nextCandidate.model)}`
        : "none";
    const reasonText = params.reason ?? "unknown";
    const observedError = buildErrorObservationFields(params.error);
    const detailText = observedError.providerErrorMessagePreview ?? observedError.errorPreview;
    const providerErrorTypeSuffix = observedError.providerErrorType
        ? ` providerErrorType=${(0, ansi_js_1.sanitizeForLog)(observedError.providerErrorType)}`
        : "";
    const detailSuffix = detailText ? ` detail=${(0, ansi_js_1.sanitizeForLog)(detailText)}` : "";
    decisionLog.warn("model fallback decision", {
        event: "model_fallback_decision",
        tags: ["error_handling", "model_fallback", params.decision],
        runId: params.runId,
        decision: params.decision,
        requestedProvider: params.requestedProvider,
        requestedModel: params.requestedModel,
        candidateProvider: params.candidate.provider,
        candidateModel: params.candidate.model,
        attempt: params.attempt,
        total: params.total,
        reason: params.reason,
        status: params.status,
        code: params.code,
        ...observedError,
        nextCandidateProvider: params.nextCandidate?.provider,
        nextCandidateModel: params.nextCandidate?.model,
        isPrimary: params.isPrimary,
        requestedModelMatched: params.requestedModelMatched,
        fallbackConfigured: params.fallbackConfigured,
        allowTransientCooldownProbe: params.allowTransientCooldownProbe,
        profileCount: params.profileCount,
        previousAttempts: params.previousAttempts?.map((attempt) => ({
            provider: attempt.provider,
            model: attempt.model,
            reason: attempt.reason,
            status: attempt.status,
            code: attempt.code,
            ...buildErrorObservationFields(attempt.error),
        })),
        consoleMessage: `model fallback decision: decision=${params.decision} requested=${(0, ansi_js_1.sanitizeForLog)(params.requestedProvider)}/${(0, ansi_js_1.sanitizeForLog)(params.requestedModel)} ` +
            `candidate=${(0, ansi_js_1.sanitizeForLog)(params.candidate.provider)}/${(0, ansi_js_1.sanitizeForLog)(params.candidate.model)} reason=${reasonText}${providerErrorTypeSuffix} next=${nextText}${detailSuffix}`,
    });
}
