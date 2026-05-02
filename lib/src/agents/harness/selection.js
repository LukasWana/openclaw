"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectAgentHarness = selectAgentHarness;
exports.runAgentHarnessAttemptWithFallback = runAgentHarnessAttemptWithFallback;
exports.maybeCompactAgentHarnessSession = maybeCompactAgentHarnessSession;
exports.resolveAgentHarnessPolicy = resolveAgentHarnessPolicy;
const subsystem_js_1 = require("../../logging/subsystem.js");
const session_key_js_1 = require("../../routing/session-key.js");
const agent_scope_js_1 = require("../agent-scope.js");
const runtime_js_1 = require("../pi-embedded-runner/runtime.js");
const builtin_pi_js_1 = require("./builtin-pi.js");
const registry_js_1 = require("./registry.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/harness");
function listPluginAgentHarnesses() {
    return (0, registry_js_1.listRegisteredAgentHarnesses)().map((entry) => entry.harness);
}
function compareHarnessSupport(left, right) {
    const priorityDelta = (right.support.priority ?? 0) - (left.support.priority ?? 0);
    if (priorityDelta !== 0) {
        return priorityDelta;
    }
    return left.harness.id.localeCompare(right.harness.id);
}
function selectAgentHarness(params) {
    const policy = resolveAgentHarnessPolicy(params);
    // PI is intentionally not part of the plugin candidate list. It is the legacy
    // fallback path, so `fallback: "none"` can prove that only plugin harnesses run.
    const pluginHarnesses = listPluginAgentHarnesses();
    const piHarness = (0, builtin_pi_js_1.createPiAgentHarness)();
    const runtime = policy.runtime;
    if (runtime === "pi") {
        return piHarness;
    }
    if (runtime !== "auto") {
        const forced = pluginHarnesses.find((entry) => entry.id === runtime);
        if (forced) {
            return forced;
        }
        if (policy.fallback === "none") {
            throw new Error(`Requested agent harness "${runtime}" is not registered and PI fallback is disabled.`);
        }
        log.warn("requested agent harness is not registered; falling back to embedded PI backend", {
            requestedRuntime: runtime,
        });
        return piHarness;
    }
    const supported = pluginHarnesses
        .map((harness) => ({
        harness,
        support: harness.supports({
            provider: params.provider,
            modelId: params.modelId,
            requestedRuntime: runtime,
        }),
    }))
        .filter((entry) => entry.support.supported)
        .toSorted(compareHarnessSupport);
    const selected = supported[0]?.harness;
    if (selected) {
        return selected;
    }
    if (policy.fallback === "none") {
        throw new Error(`No registered agent harness supports ${formatProviderModel(params)} and PI fallback is disabled.`);
    }
    return piHarness;
}
async function runAgentHarnessAttemptWithFallback(params) {
    const policy = resolveAgentHarnessPolicy({
        provider: params.provider,
        modelId: params.modelId,
        config: params.config,
        agentId: params.agentId,
        sessionKey: params.sessionKey,
    });
    const harness = selectAgentHarness({
        provider: params.provider,
        modelId: params.modelId,
        config: params.config,
        agentId: params.agentId,
        sessionKey: params.sessionKey,
    });
    if (harness.id === "pi") {
        return harness.runAttempt(params);
    }
    try {
        return await harness.runAttempt(params);
    }
    catch (error) {
        if (policy.runtime !== "auto" || policy.fallback === "none") {
            throw error;
        }
        log.warn(`${harness.label} failed; falling back to embedded PI backend`, { error });
        return (0, builtin_pi_js_1.createPiAgentHarness)().runAttempt(params);
    }
}
async function maybeCompactAgentHarnessSession(params) {
    const harness = selectAgentHarness({
        provider: params.provider ?? "",
        modelId: params.model,
        config: params.config,
        sessionKey: params.sessionKey,
    });
    if (!harness.compact) {
        return undefined;
    }
    return harness.compact(params);
}
function resolveAgentHarnessPolicy(params) {
    const env = params.env ?? process.env;
    // Harness policy can be session-scoped because users may switch between agents
    // with different strictness requirements inside the same gateway process.
    const agentPolicy = resolveAgentEmbeddedHarnessConfig(params.config, {
        agentId: params.agentId,
        sessionKey: params.sessionKey,
    });
    const defaultsPolicy = params.config?.agents?.defaults?.embeddedHarness;
    const runtime = env.OPENCLAW_AGENT_RUNTIME?.trim()
        ? (0, runtime_js_1.resolveEmbeddedAgentRuntime)(env)
        : (0, runtime_js_1.normalizeEmbeddedAgentRuntime)(agentPolicy?.runtime ?? defaultsPolicy?.runtime);
    return {
        runtime,
        fallback: (0, runtime_js_1.resolveEmbeddedAgentHarnessFallback)(env) ??
            normalizeAgentHarnessFallback(agentPolicy?.fallback ?? defaultsPolicy?.fallback),
    };
}
function resolveAgentEmbeddedHarnessConfig(config, params) {
    if (!config) {
        return undefined;
    }
    const { sessionAgentId } = (0, agent_scope_js_1.resolveSessionAgentIds)({
        config,
        agentId: params.agentId,
        sessionKey: params.sessionKey,
    });
    return (0, agent_scope_js_1.listAgentEntries)(config).find((entry) => (0, session_key_js_1.normalizeAgentId)(entry.id) === sessionAgentId)
        ?.embeddedHarness;
}
function normalizeAgentHarnessFallback(value) {
    return value === "none" ? "none" : "pi";
}
function formatProviderModel(params) {
    return params.modelId ? `${params.provider}/${params.modelId}` : params.provider;
}
