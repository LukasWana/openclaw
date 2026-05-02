"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleRetryLimitExhaustion = handleRetryLimitExhaustion;
const failover_error_js_1 = require("../../failover-error.js");
function handleRetryLimitExhaustion(params) {
    if (params.decision.action === "fallback_model") {
        throw new failover_error_js_1.FailoverError(params.message, {
            reason: params.decision.reason,
            provider: params.provider,
            model: params.model,
            profileId: params.profileId,
            status: (0, failover_error_js_1.resolveFailoverStatus)(params.decision.reason),
        });
    }
    return {
        payloads: [
            {
                text: "Request failed after repeated internal retries. " +
                    "Please try again, or use /new to start a fresh session.",
                isError: true,
            },
        ],
        meta: {
            durationMs: params.durationMs,
            agentMeta: params.agentMeta,
            ...(params.replayInvalid ? { replayInvalid: true } : {}),
            ...(params.livenessState ? { livenessState: params.livenessState } : {}),
            error: { kind: "retry_limit", message: params.message },
        },
    };
}
