"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadGatewayRuntimeConfigSchema = loadGatewayRuntimeConfigSchema;
exports.readBestEffortRuntimeConfigSchema = readBestEffortRuntimeConfigSchema;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const manifest_registry_js_1 = require("../plugins/manifest-registry.js");
const channel_config_metadata_js_1 = require("./channel-config-metadata.js");
const config_js_1 = require("./config.js");
const schema_js_1 = require("./schema.js");
function loadManifestRegistry(config, env) {
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(config, (0, agent_scope_js_1.resolveDefaultAgentId)(config));
    return (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config,
        cache: false,
        env,
        workspaceDir,
    });
}
function loadGatewayRuntimeConfigSchema() {
    const config = (0, config_js_1.loadConfig)();
    const registry = loadManifestRegistry(config);
    return (0, schema_js_1.buildConfigSchema)({
        plugins: (0, channel_config_metadata_js_1.collectPluginSchemaMetadata)(registry),
        channels: (0, channel_config_metadata_js_1.collectChannelSchemaMetadata)(registry),
    });
}
async function readBestEffortRuntimeConfigSchema() {
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    const config = snapshot.valid ? snapshot.config : { plugins: { enabled: true } };
    const registry = loadManifestRegistry(config);
    return (0, schema_js_1.buildConfigSchema)({
        plugins: snapshot.valid ? (0, channel_config_metadata_js_1.collectPluginSchemaMetadata)(registry) : [],
        channels: (0, channel_config_metadata_js_1.collectChannelSchemaMetadata)(registry),
    });
}
