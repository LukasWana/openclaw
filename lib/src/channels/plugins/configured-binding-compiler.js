"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCompiledBindingRegistry = resolveCompiledBindingRegistry;
exports.primeCompiledBindingRegistry = primeCompiledBindingRegistry;
exports.countCompiledBindingRegistry = countCompiledBindingRegistry;
const bindings_js_1 = require("../../config/bindings.js");
const runtime_js_1 = require("../../plugins/runtime.js");
const resolve_route_js_1 = require("../../routing/resolve-route.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const binding_provider_js_1 = require("./binding-provider.js");
const configured_binding_consumers_js_1 = require("./configured-binding-consumers.js");
const index_js_1 = require("./index.js");
const compiledRegistryCache = new WeakMap();
function resolveLoadedChannelPlugin(channel) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel);
    if (!normalized) {
        return undefined;
    }
    return (0, index_js_1.getChannelPlugin)(normalized);
}
function resolveConfiguredBindingAdapter(channel) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel);
    if (!normalized) {
        return null;
    }
    const plugin = resolveLoadedChannelPlugin(normalized);
    const provider = (0, binding_provider_js_1.resolveChannelConfiguredBindingProvider)(plugin);
    if (!plugin ||
        !provider ||
        !provider.compileConfiguredBinding ||
        !provider.matchInboundConversation) {
        return null;
    }
    return {
        channel: plugin.id,
        provider,
    };
}
function resolveBindingConversationId(binding) {
    return (0, string_coerce_js_1.normalizeOptionalString)(binding.match?.peer?.id) ?? null;
}
function compileConfiguredBindingTarget(params) {
    return params.provider.compileConfiguredBinding({
        binding: params.binding,
        conversationId: params.conversationId,
    });
}
function compileConfiguredBindingRule(params) {
    const agentId = (0, resolve_route_js_1.pickFirstExistingAgentId)(params.cfg, params.binding.agentId ?? "main");
    const consumer = (0, configured_binding_consumers_js_1.resolveConfiguredBindingConsumer)(params.binding);
    if (!consumer) {
        return null;
    }
    const targetFactory = consumer.buildTargetFactory({
        cfg: params.cfg,
        binding: params.binding,
        channel: params.channel,
        agentId,
        target: params.target,
        bindingConversationId: params.bindingConversationId,
    });
    if (!targetFactory) {
        return null;
    }
    return {
        channel: params.channel,
        accountPattern: (0, string_coerce_js_1.normalizeOptionalString)(params.binding.match.accountId),
        binding: params.binding,
        bindingConversationId: params.bindingConversationId,
        target: params.target,
        agentId,
        provider: params.provider,
        targetFactory,
    };
}
function pushCompiledRule(target, rule) {
    const existing = target.get(rule.channel);
    if (existing) {
        existing.push(rule);
        return;
    }
    target.set(rule.channel, [rule]);
}
function compileConfiguredBindingRegistry(params) {
    const rulesByChannel = new Map();
    for (const binding of (0, bindings_js_1.listConfiguredBindings)(params.cfg)) {
        const bindingConversationId = resolveBindingConversationId(binding);
        if (!bindingConversationId) {
            continue;
        }
        const resolvedChannel = resolveConfiguredBindingAdapter(binding.match.channel);
        if (!resolvedChannel) {
            continue;
        }
        const target = compileConfiguredBindingTarget({
            provider: resolvedChannel.provider,
            binding,
            conversationId: bindingConversationId,
        });
        if (!target) {
            continue;
        }
        const rule = compileConfiguredBindingRule({
            cfg: params.cfg,
            channel: resolvedChannel.channel,
            binding,
            target,
            bindingConversationId,
            provider: resolvedChannel.provider,
        });
        if (!rule) {
            continue;
        }
        pushCompiledRule(rulesByChannel, rule);
    }
    return {
        rulesByChannel,
    };
}
function resolveCompiledBindingRegistry(cfg) {
    const activeRegistry = (0, runtime_js_1.requireActivePluginChannelRegistry)();
    const registryVersion = (0, runtime_js_1.getActivePluginChannelRegistryVersion)();
    const cached = compiledRegistryCache.get(cfg);
    if (cached?.registryVersion === registryVersion && cached.registryRef === activeRegistry) {
        return cached.registry;
    }
    const registry = compileConfiguredBindingRegistry({
        cfg,
    });
    compiledRegistryCache.set(cfg, {
        registryRef: activeRegistry,
        registryVersion,
        registry,
    });
    return registry;
}
function primeCompiledBindingRegistry(cfg) {
    const activeRegistry = (0, runtime_js_1.requireActivePluginChannelRegistry)();
    const registry = compileConfiguredBindingRegistry({ cfg });
    compiledRegistryCache.set(cfg, {
        registryRef: activeRegistry,
        registryVersion: (0, runtime_js_1.getActivePluginChannelRegistryVersion)(),
        registry,
    });
    return registry;
}
function countCompiledBindingRegistry(registry) {
    return {
        bindingCount: [...registry.rulesByChannel.values()].reduce((sum, rules) => sum + rules.length, 0),
        channelCount: registry.rulesByChannel.size,
    };
}
