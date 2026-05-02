"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modelsAuthOrderGetCommand = modelsAuthOrderGetCommand;
exports.modelsAuthOrderClearCommand = modelsAuthOrderClearCommand;
exports.modelsAuthOrderSetCommand = modelsAuthOrderSetCommand;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const auth_profiles_js_1 = require("../../agents/auth-profiles.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const runtime_js_1 = require("../../runtime.js");
const string_normalization_js_1 = require("../../shared/string-normalization.js");
const utils_js_1 = require("../../utils.js");
const load_config_js_1 = require("./load-config.js");
const shared_js_1 = require("./shared.js");
function resolveTargetAgent(cfg, raw) {
    const agentId = (0, shared_js_1.resolveKnownAgentId)({ cfg, rawAgentId: raw }) ?? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, agentId);
    return { agentId, agentDir };
}
function describeOrder(store, provider) {
    const providerKey = (0, model_selection_js_1.normalizeProviderId)(provider);
    const order = store.order?.[providerKey];
    return Array.isArray(order) ? order : [];
}
async function resolveAuthOrderContext(opts, runtime) {
    const rawProvider = opts.provider?.trim();
    if (!rawProvider) {
        throw new Error("Missing --provider.");
    }
    const provider = (0, model_selection_js_1.normalizeProviderId)(rawProvider);
    const cfg = await (0, load_config_js_1.loadModelsConfig)({ commandName: "models auth-order", runtime });
    const { agentId, agentDir } = resolveTargetAgent(cfg, opts.agent);
    return { cfg, agentId, agentDir, provider };
}
async function modelsAuthOrderGetCommand(opts, runtime) {
    const { agentId, agentDir, provider } = await resolveAuthOrderContext(opts, runtime);
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(agentDir, {
        allowKeychainPrompt: false,
    });
    const order = describeOrder(store, provider);
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, {
            agentId,
            agentDir,
            provider,
            authStatePath: (0, utils_js_1.shortenHomePath)((0, auth_profiles_js_1.resolveAuthStatePathForDisplay)(agentDir)),
            order: order.length > 0 ? order : null,
        });
        return;
    }
    runtime.log(`Agent: ${agentId}`);
    runtime.log(`Provider: ${provider}`);
    runtime.log(`Auth state file: ${(0, utils_js_1.shortenHomePath)((0, auth_profiles_js_1.resolveAuthStatePathForDisplay)(agentDir))}`);
    runtime.log(order.length > 0 ? `Order override: ${order.join(", ")}` : "Order override: (none)");
}
async function modelsAuthOrderClearCommand(opts, runtime) {
    const { agentId, agentDir, provider } = await resolveAuthOrderContext(opts, runtime);
    const updated = await (0, auth_profiles_js_1.setAuthProfileOrder)({
        agentDir,
        provider,
        order: null,
    });
    if (!updated) {
        throw new Error("Failed to update auth-state.json (lock busy?).");
    }
    runtime.log(`Agent: ${agentId}`);
    runtime.log(`Provider: ${provider}`);
    runtime.log("Cleared per-agent order override.");
}
async function modelsAuthOrderSetCommand(opts, runtime) {
    const { agentId, agentDir, provider } = await resolveAuthOrderContext(opts, runtime);
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(agentDir, {
        allowKeychainPrompt: false,
    });
    const providerKey = provider;
    const requested = (0, string_normalization_js_1.normalizeStringEntries)(opts.order ?? []);
    if (requested.length === 0) {
        throw new Error("Missing profile ids. Provide one or more profile ids.");
    }
    for (const profileId of requested) {
        const cred = store.profiles[profileId];
        if (!cred) {
            throw new Error(`Auth profile "${profileId}" not found in ${agentDir}.`);
        }
        if ((0, model_selection_js_1.normalizeProviderId)(cred.provider) !== providerKey) {
            throw new Error(`Auth profile "${profileId}" is for ${cred.provider}, not ${provider}.`);
        }
    }
    const updated = await (0, auth_profiles_js_1.setAuthProfileOrder)({
        agentDir,
        provider,
        order: requested,
    });
    if (!updated) {
        throw new Error("Failed to update auth-state.json (lock busy?).");
    }
    runtime.log(`Agent: ${agentId}`);
    runtime.log(`Provider: ${provider}`);
    runtime.log(`Order override: ${describeOrder(updated, provider).join(", ")}`);
}
