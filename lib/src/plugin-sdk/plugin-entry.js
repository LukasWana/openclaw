"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emptyPluginConfigSchema = exports.buildPluginConfigSchema = void 0;
exports.definePluginEntry = definePluginEntry;
const config_schema_js_1 = require("../plugins/config-schema.js");
const lazy_value_js_1 = require("./lazy-value.js");
var config_schema_js_2 = require("../plugins/config-schema.js");
Object.defineProperty(exports, "buildPluginConfigSchema", { enumerable: true, get: function () { return config_schema_js_2.buildPluginConfigSchema; } });
Object.defineProperty(exports, "emptyPluginConfigSchema", { enumerable: true, get: function () { return config_schema_js_2.emptyPluginConfigSchema; } });
/**
 * Canonical entry helper for non-channel plugins.
 *
 * Use this for provider, tool, command, service, memory, and context-engine
 * plugins. Channel plugins should use `defineChannelPluginEntry(...)` from
 * `openclaw/plugin-sdk/core` so they inherit the channel capability wiring.
 */
function definePluginEntry({ id, name, description, kind, configSchema = config_schema_js_1.emptyPluginConfigSchema, reload, nodeHostCommands, securityAuditCollectors, register, }) {
    const getConfigSchema = (0, lazy_value_js_1.createCachedLazyValueGetter)(configSchema);
    return {
        id,
        name,
        description,
        ...(kind ? { kind } : {}),
        ...(reload ? { reload } : {}),
        ...(nodeHostCommands ? { nodeHostCommands } : {}),
        ...(securityAuditCollectors ? { securityAuditCollectors } : {}),
        get configSchema() {
            return getConfigSchema();
        },
        register,
    };
}
