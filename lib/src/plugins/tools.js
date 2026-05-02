"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPluginToolMeta = getPluginToolMeta;
exports.copyPluginToolMeta = copyPluginToolMeta;
exports.resolvePluginTools = resolvePluginTools;
const tool_policy_js_1 = require("../agents/tool-policy.js");
const config_state_js_1 = require("./config-state.js");
const loader_js_1 = require("./loader.js");
const runtime_js_1 = require("./runtime.js");
const load_context_js_1 = require("./runtime/load-context.js");
const pluginToolMeta = new WeakMap();
function getPluginToolMeta(tool) {
    return pluginToolMeta.get(tool);
}
function copyPluginToolMeta(source, target) {
    const meta = pluginToolMeta.get(source);
    if (meta) {
        pluginToolMeta.set(target, meta);
    }
}
function normalizeAllowlist(list) {
    return new Set((list ?? []).map(tool_policy_js_1.normalizeToolName).filter(Boolean));
}
function isOptionalToolAllowed(params) {
    if (params.allowlist.size === 0) {
        return false;
    }
    const toolName = (0, tool_policy_js_1.normalizeToolName)(params.toolName);
    if (params.allowlist.has(toolName)) {
        return true;
    }
    const pluginKey = (0, tool_policy_js_1.normalizeToolName)(params.pluginId);
    if (params.allowlist.has(pluginKey)) {
        return true;
    }
    return params.allowlist.has("group:plugins");
}
function resolvePluginToolRegistry(params) {
    if (params.allowGatewaySubagentBinding &&
        (0, runtime_js_1.getActivePluginRegistryKey)() &&
        (0, runtime_js_1.getActivePluginRuntimeSubagentMode)() === "gateway-bindable") {
        return (0, runtime_js_1.getActivePluginRegistry)() ?? (0, loader_js_1.resolveRuntimePluginRegistry)(params.loadOptions);
    }
    return (0, loader_js_1.resolveRuntimePluginRegistry)(params.loadOptions);
}
function resolvePluginTools(params) {
    // Fast path: when plugins are effectively disabled, avoid discovery/jiti entirely.
    // This matters a lot for unit tests and for tool construction hot paths.
    const env = params.env ?? process.env;
    const baseConfig = (0, config_state_js_1.applyTestPluginDefaults)(params.context.config ?? {}, env);
    const context = (0, load_context_js_1.resolvePluginRuntimeLoadContext)({
        config: baseConfig,
        env,
        workspaceDir: params.context.workspaceDir,
    });
    const normalized = (0, config_state_js_1.normalizePluginsConfig)(context.config.plugins);
    if (!normalized.enabled) {
        return [];
    }
    const runtimeOptions = params.allowGatewaySubagentBinding
        ? { allowGatewaySubagentBinding: true }
        : undefined;
    const loadOptions = (0, load_context_js_1.buildPluginRuntimeLoadOptions)(context, { runtimeOptions });
    const registry = resolvePluginToolRegistry({
        loadOptions,
        allowGatewaySubagentBinding: params.allowGatewaySubagentBinding,
    });
    if (!registry) {
        return [];
    }
    const tools = [];
    const existing = params.existingToolNames ?? new Set();
    const existingNormalized = new Set(Array.from(existing, (tool) => (0, tool_policy_js_1.normalizeToolName)(tool)));
    const allowlist = normalizeAllowlist(params.toolAllowlist);
    const blockedPlugins = new Set();
    for (const entry of registry.tools) {
        if (blockedPlugins.has(entry.pluginId)) {
            continue;
        }
        const pluginIdKey = (0, tool_policy_js_1.normalizeToolName)(entry.pluginId);
        if (existingNormalized.has(pluginIdKey)) {
            const message = `plugin id conflicts with core tool name (${entry.pluginId})`;
            if (!params.suppressNameConflicts) {
                context.logger.error(message);
                registry.diagnostics.push({
                    level: "error",
                    pluginId: entry.pluginId,
                    source: entry.source,
                    message,
                });
            }
            blockedPlugins.add(entry.pluginId);
            continue;
        }
        let resolved = null;
        try {
            resolved = entry.factory(params.context);
        }
        catch (err) {
            context.logger.error(`plugin tool failed (${entry.pluginId}): ${String(err)}`);
            continue;
        }
        if (!resolved) {
            if (entry.names.length > 0) {
                context.logger.debug?.(`plugin tool factory returned null (${entry.pluginId}): [${entry.names.join(", ")}]`);
            }
            continue;
        }
        const listRaw = Array.isArray(resolved) ? resolved : [resolved];
        const list = entry.optional
            ? listRaw.filter((tool) => isOptionalToolAllowed({
                toolName: tool.name,
                pluginId: entry.pluginId,
                allowlist,
            }))
            : listRaw;
        if (list.length === 0) {
            continue;
        }
        const nameSet = new Set();
        for (const tool of list) {
            if (nameSet.has(tool.name) || existing.has(tool.name)) {
                const message = `plugin tool name conflict (${entry.pluginId}): ${tool.name}`;
                if (!params.suppressNameConflicts) {
                    context.logger.error(message);
                    registry.diagnostics.push({
                        level: "error",
                        pluginId: entry.pluginId,
                        source: entry.source,
                        message,
                    });
                }
                continue;
            }
            nameSet.add(tool.name);
            existing.add(tool.name);
            pluginToolMeta.set(tool, {
                pluginId: entry.pluginId,
                optional: entry.optional,
            });
            tools.push(tool);
        }
    }
    return tools;
}
