"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectEnabledInsecureOrDangerousFlags = collectEnabledInsecureOrDangerousFlags;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const config_contracts_js_1 = require("../plugins/config-contracts.js");
const utils_js_1 = require("../utils.js");
function formatDangerousConfigFlagValue(value) {
    return value === null ? "null" : String(value);
}
function collectEnabledInsecureOrDangerousFlags(cfg) {
    const enabledFlags = [];
    if (cfg.gateway?.controlUi?.allowInsecureAuth === true) {
        enabledFlags.push("gateway.controlUi.allowInsecureAuth=true");
    }
    if (cfg.gateway?.controlUi?.dangerouslyAllowHostHeaderOriginFallback === true) {
        enabledFlags.push("gateway.controlUi.dangerouslyAllowHostHeaderOriginFallback=true");
    }
    if (cfg.gateway?.controlUi?.dangerouslyDisableDeviceAuth === true) {
        enabledFlags.push("gateway.controlUi.dangerouslyDisableDeviceAuth=true");
    }
    if (cfg.hooks?.gmail?.allowUnsafeExternalContent === true) {
        enabledFlags.push("hooks.gmail.allowUnsafeExternalContent=true");
    }
    if (Array.isArray(cfg.hooks?.mappings)) {
        for (const [index, mapping] of cfg.hooks.mappings.entries()) {
            if (mapping?.allowUnsafeExternalContent === true) {
                enabledFlags.push(`hooks.mappings[${index}].allowUnsafeExternalContent=true`);
            }
        }
    }
    if (cfg.tools?.exec?.applyPatch?.workspaceOnly === false) {
        enabledFlags.push("tools.exec.applyPatch.workspaceOnly=false");
    }
    const pluginEntries = cfg.plugins?.entries;
    if (!(0, utils_js_1.isRecord)(pluginEntries)) {
        return enabledFlags;
    }
    const configContracts = (0, config_contracts_js_1.resolvePluginConfigContractsById)({
        config: cfg,
        workspaceDir: (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg)),
        env: process.env,
        cache: true,
        pluginIds: Object.keys(pluginEntries),
    });
    const seenFlags = new Set();
    for (const [pluginId, metadata] of configContracts.entries()) {
        const dangerousFlags = metadata.configContracts.dangerousFlags;
        if (!dangerousFlags?.length) {
            continue;
        }
        const pluginEntry = pluginEntries[pluginId];
        if (!(0, utils_js_1.isRecord)(pluginEntry) || !(0, utils_js_1.isRecord)(pluginEntry.config)) {
            continue;
        }
        for (const flag of dangerousFlags) {
            for (const match of (0, config_contracts_js_1.collectPluginConfigContractMatches)({
                root: pluginEntry.config,
                pathPattern: flag.path,
            })) {
                if (!Object.is(match.value, flag.equals)) {
                    continue;
                }
                const rendered = `plugins.entries.${pluginId}.config.${match.path}` +
                    `=${formatDangerousConfigFlagValue(flag.equals)}`;
                if (seenFlags.has(rendered)) {
                    continue;
                }
                seenFlags.add(rendered);
                enabledFlags.push(rendered);
            }
        }
    }
    return enabledFlags;
}
