"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeFailoverDecisionObservationBase = normalizeFailoverDecisionObservationBase;
exports.createFailoverDecisionLogger = createFailoverDecisionLogger;
const redact_identifier_js_1 = require("../../../logging/redact-identifier.js");
const pi_embedded_error_observation_js_1 = require("../../pi-embedded-error-observation.js");
const logger_js_1 = require("../logger.js");
function normalizeFailoverDecisionObservationBase(base) {
    return {
        ...base,
        failoverReason: base.failoverReason ?? (base.timedOut ? "timeout" : null),
        profileFailureReason: base.profileFailureReason ?? (base.timedOut ? "timeout" : null),
    };
}
function createFailoverDecisionLogger(base) {
    const normalizedBase = normalizeFailoverDecisionObservationBase(base);
    const safeProfileId = normalizedBase.profileId
        ? (0, redact_identifier_js_1.redactIdentifier)(normalizedBase.profileId, { len: 12 })
        : undefined;
    const safeRunId = (0, pi_embedded_error_observation_js_1.sanitizeForConsole)(normalizedBase.runId) ?? "-";
    const safeProvider = (0, pi_embedded_error_observation_js_1.sanitizeForConsole)(normalizedBase.provider) ?? "-";
    const safeModel = (0, pi_embedded_error_observation_js_1.sanitizeForConsole)(normalizedBase.model) ?? "-";
    const safeSourceProvider = (0, pi_embedded_error_observation_js_1.sanitizeForConsole)(normalizedBase.sourceProvider) ?? safeProvider;
    const safeSourceModel = (0, pi_embedded_error_observation_js_1.sanitizeForConsole)(normalizedBase.sourceModel) ?? safeModel;
    const profileText = safeProfileId ?? "-";
    const reasonText = normalizedBase.failoverReason ?? "none";
    const sourceChanged = safeSourceProvider !== safeProvider || safeSourceModel !== safeModel;
    return (decision, extra) => {
        const observedError = (0, pi_embedded_error_observation_js_1.buildApiErrorObservationFields)(normalizedBase.rawError);
        logger_js_1.log.warn("embedded run failover decision", {
            event: "embedded_run_failover_decision",
            tags: ["error_handling", "failover", normalizedBase.stage, decision],
            runId: normalizedBase.runId,
            stage: normalizedBase.stage,
            decision,
            failoverReason: normalizedBase.failoverReason,
            profileFailureReason: normalizedBase.profileFailureReason,
            provider: normalizedBase.provider,
            model: normalizedBase.model,
            sourceProvider: normalizedBase.sourceProvider ?? normalizedBase.provider,
            sourceModel: normalizedBase.sourceModel ?? normalizedBase.model,
            profileId: safeProfileId,
            fallbackConfigured: normalizedBase.fallbackConfigured,
            timedOut: normalizedBase.timedOut,
            aborted: normalizedBase.aborted,
            status: extra?.status,
            ...observedError,
            consoleMessage: `embedded run failover decision: runId=${safeRunId} stage=${normalizedBase.stage} decision=${decision} ` +
                `reason=${reasonText} from=${safeSourceProvider}/${safeSourceModel}` +
                `${sourceChanged ? ` to=${safeProvider}/${safeModel}` : ""} profile=${profileText}`,
        });
    };
}
