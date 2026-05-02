"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectPluginConfigAssignments = collectPluginConfigAssignments;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const config_contracts_js_1 = require("../plugins/config-contracts.js");
const config_state_js_1 = require("../plugins/config-state.js");
const runtime_shared_js_1 = require("./runtime-shared.js");
const shared_js_1 = require("./shared.js");
/**
 * Walk manifest-declared plugin config SecretRef surfaces and collect
 * assignments for runtime materialization. Plugin-owned metadata controls which
 * config paths support SecretRefs and whether bundled plugins stay inactive on
 * that surface until explicitly enabled.
 *
 * When `loadablePluginOrigins` is provided, entries whose ID is not in the map
 * are treated as inactive (stale config entries for plugins that are no longer
 * installed). This prevents resolution failures for SecretRefs belonging to
 * non-loadable plugins from blocking startup or preflight validation.
 */
function collectPluginConfigAssignments(params) {
    const entries = params.config.plugins?.entries;
    if (!(0, shared_js_1.isRecord)(entries)) {
        return;
    }
    const normalizedConfig = (0, config_state_js_1.normalizePluginsConfig)(params.config.plugins);
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.config, (0, agent_scope_js_1.resolveDefaultAgentId)(params.config));
    const pluginSecretInputs = new Map([
        ...(0, config_contracts_js_1.resolvePluginConfigContractsById)({
            config: params.config,
            workspaceDir,
            env: params.context.env,
            cache: true,
            fallbackToBundledMetadata: false,
            pluginIds: Object.keys(entries),
        }).entries(),
    ].flatMap(([pluginId, metadata]) => {
        const secretInputs = metadata.configContracts.secretInputs;
        if (!secretInputs?.paths.length) {
            return [];
        }
        return [
            [
                pluginId,
                {
                    origin: metadata.origin,
                    bundledDefaultEnabled: secretInputs.bundledDefaultEnabled,
                    paths: secretInputs.paths,
                },
            ],
        ];
    }));
    for (const [pluginId, entry] of Object.entries(entries)) {
        const secretInputs = pluginSecretInputs.get(pluginId);
        if (!secretInputs) {
            continue;
        }
        if (!(0, shared_js_1.isRecord)(entry)) {
            continue;
        }
        const pluginConfig = entry.config;
        if (!(0, shared_js_1.isRecord)(pluginConfig)) {
            continue;
        }
        const pluginOrigin = params.loadablePluginOrigins?.get(pluginId);
        if (params.loadablePluginOrigins && !pluginOrigin) {
            collectConfiguredPluginSecretAssignments({
                pluginId,
                pluginConfig,
                secretPaths: secretInputs.paths,
                active: false,
                inactiveReason: "plugin is not loadable (stale config entry).",
                defaults: params.defaults,
                context: params.context,
            });
            continue;
        }
        const resolvedOrigin = pluginOrigin ?? secretInputs.origin;
        const enableState = (0, config_state_js_1.resolveEnableState)(pluginId, resolvedOrigin, normalizedConfig, resolvedOrigin === "bundled" ? secretInputs.bundledDefaultEnabled : undefined);
        collectConfiguredPluginSecretAssignments({
            pluginId,
            pluginConfig,
            secretPaths: secretInputs.paths,
            active: enableState.enabled,
            inactiveReason: enableState.reason ?? "plugin is disabled.",
            defaults: params.defaults,
            context: params.context,
        });
    }
}
function collectConfiguredPluginSecretAssignments(params) {
    const seenPaths = new Set();
    for (const secretPath of params.secretPaths) {
        for (const match of (0, config_contracts_js_1.collectPluginConfigContractMatches)({
            root: params.pluginConfig,
            pathPattern: secretPath.path,
        })) {
            const fullPath = `plugins.entries.${params.pluginId}.config.${match.path}`;
            if (seenPaths.has(fullPath)) {
                continue;
            }
            seenPaths.add(fullPath);
            // SecretInput allows both explicit objects and inline env-template refs
            // like `${MCP_API_KEY}`. Non-ref strings remain untouched because
            // collectSecretInputAssignment ignores them.
            (0, runtime_shared_js_1.collectSecretInputAssignment)({
                value: match.value,
                path: fullPath,
                expected: secretPath.expected ?? "string",
                defaults: params.defaults,
                context: params.context,
                active: params.active,
                inactiveReason: `plugin "${params.pluginId}": ${params.inactiveReason}`,
                apply: createPluginConfigAssignmentApply(params.pluginConfig, match.path),
            });
        }
    }
}
function createPluginConfigAssignmentApply(pluginConfig, relativePath) {
    return (value) => {
        const segments = relativePath
            .replace(/\[(\d+)\]/g, ".$1")
            .split(".")
            .map((segment) => segment.trim())
            .filter(Boolean);
        if (segments.length === 0) {
            return;
        }
        let current = pluginConfig;
        for (const segment of segments.slice(0, -1)) {
            if (Array.isArray(current)) {
                const index = Number.parseInt(segment, 10);
                current = Number.isInteger(index) ? current[index] : undefined;
                continue;
            }
            current = (0, shared_js_1.isRecord)(current) ? current[segment] : undefined;
        }
        const finalSegment = segments.at(-1);
        if (!finalSegment) {
            return;
        }
        if (Array.isArray(current)) {
            const index = Number.parseInt(finalSegment, 10);
            if (Number.isInteger(index) && index >= 0 && index < current.length) {
                current[index] = value;
            }
            return;
        }
        if ((0, shared_js_1.isRecord)(current)) {
            current[finalSegment] = value;
        }
    };
}
