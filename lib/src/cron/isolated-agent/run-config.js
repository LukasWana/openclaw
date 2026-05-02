"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildCronAgentDefaultsConfig = buildCronAgentDefaultsConfig;
function extractCronAgentDefaultsOverride(agentConfigOverride) {
    const { model: overrideModel, sandbox: _agentSandboxOverride, ...agentOverrideRest } = agentConfigOverride ?? {};
    return {
        overrideModel,
        definedOverrides: Object.fromEntries(Object.entries(agentOverrideRest).filter(([, value]) => value !== undefined)),
    };
}
function mergeCronAgentModelOverride(params) {
    const nextDefaults = { ...params.defaults };
    const existingModel = nextDefaults.model && typeof nextDefaults.model === "object" ? nextDefaults.model : {};
    if (typeof params.overrideModel === "string") {
        nextDefaults.model = { ...existingModel, primary: params.overrideModel };
    }
    else if (params.overrideModel) {
        nextDefaults.model = { ...existingModel, ...params.overrideModel };
    }
    return nextDefaults;
}
function buildCronAgentDefaultsConfig(params) {
    const { overrideModel, definedOverrides } = extractCronAgentDefaultsOverride(params.agentConfigOverride);
    // Keep sandbox overrides out of `agents.defaults` here. Sandbox resolution
    // already merges global defaults with per-agent overrides using `agentId`;
    // copying the agent sandbox into defaults clobbers global defaults and can
    // double-apply nested agent overrides during isolated cron runs.
    return mergeCronAgentModelOverride({
        defaults: Object.assign({}, params.defaults, definedOverrides),
        overrideModel,
    });
}
