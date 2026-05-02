"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.splitModelRef = splitModelRef;
exports.resolveConfiguredSubagentRunTimeoutSeconds = resolveConfiguredSubagentRunTimeoutSeconds;
exports.resolveSubagentModelAndThinkingPlan = resolveSubagentModelAndThinkingPlan;
const thinking_js_1 = require("../auto-reply/thinking.js");
const model_selection_js_1 = require("./model-selection.js");
const subagent_spawn_thinking_js_1 = require("./subagent-spawn-thinking.js");
function splitModelRef(ref) {
    if (!ref) {
        return { provider: undefined, model: undefined };
    }
    const trimmed = ref.trim();
    if (!trimmed) {
        return { provider: undefined, model: undefined };
    }
    const [provider, model] = trimmed.split("/", 2);
    if (model) {
        return { provider, model };
    }
    return { provider: undefined, model: trimmed };
}
function resolveConfiguredSubagentRunTimeoutSeconds(params) {
    const cfgSubagentTimeout = typeof params.cfg?.agents?.defaults?.subagents?.runTimeoutSeconds === "number" &&
        Number.isFinite(params.cfg.agents.defaults.subagents.runTimeoutSeconds)
        ? Math.max(0, Math.floor(params.cfg.agents.defaults.subagents.runTimeoutSeconds))
        : 0;
    return typeof params.runTimeoutSeconds === "number" && Number.isFinite(params.runTimeoutSeconds)
        ? Math.max(0, Math.floor(params.runTimeoutSeconds))
        : cfgSubagentTimeout;
}
function resolveSubagentModelAndThinkingPlan(params) {
    const resolvedModel = (0, model_selection_js_1.resolveSubagentSpawnModelSelection)({
        cfg: params.cfg,
        agentId: params.targetAgentId,
        modelOverride: params.modelOverride,
    });
    const thinkingPlan = (0, subagent_spawn_thinking_js_1.resolveSubagentThinkingOverride)({
        cfg: params.cfg,
        targetAgentConfig: params.targetAgentConfig,
        thinkingOverrideRaw: params.thinkingOverrideRaw,
    });
    if (thinkingPlan.status === "error") {
        const { provider, model } = splitModelRef(resolvedModel);
        const hint = (0, thinking_js_1.formatThinkingLevels)(provider, model);
        return {
            status: "error",
            resolvedModel,
            error: `Invalid thinking level "${thinkingPlan.thinkingCandidateRaw}". Use one of: ${hint}.`,
        };
    }
    return {
        status: "ok",
        resolvedModel,
        modelApplied: Boolean(resolvedModel),
        thinkingOverride: thinkingPlan.thinkingOverride,
        initialSessionPatch: {
            ...(resolvedModel ? { model: resolvedModel } : {}),
            ...thinkingPlan.initialSessionPatch,
        },
    };
}
