"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCronFallbacksOverride = resolveCronFallbacksOverride;
const run_execution_runtime_js_1 = require("./run-execution.runtime.js");
function resolveCronFallbacksOverride(params) {
    const payload = params.job.payload.kind === "agentTurn" ? params.job.payload : undefined;
    const payloadFallbacks = Array.isArray(payload?.fallbacks) ? payload.fallbacks : undefined;
    const hasCronPayloadModelOverride = typeof payload?.model === "string" && payload.model.trim().length > 0;
    return (payloadFallbacks ??
        (0, run_execution_runtime_js_1.resolveEffectiveModelFallbacks)({
            cfg: params.cfg,
            agentId: params.agentId,
            hasSessionModelOverride: hasCronPayloadModelOverride,
        }));
}
