"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCliCommandPathPolicy = resolveCliCommandPathPolicy;
const explicit_connection_policy_js_1 = require("../gateway/explicit-connection-policy.js");
const command_catalog_js_1 = require("./command-catalog.js");
const command_path_matches_js_1 = require("./command-path-matches.js");
const DEFAULT_CLI_COMMAND_PATH_POLICY = {
    bypassConfigGuard: false,
    routeConfigGuard: "never",
    loadPlugins: "never",
    hideBanner: false,
    ensureCliPath: true,
};
function resolveCliCommandPathPolicy(commandPath) {
    let resolvedPolicy = { ...DEFAULT_CLI_COMMAND_PATH_POLICY };
    for (const entry of command_catalog_js_1.cliCommandCatalog) {
        if (!entry.policy) {
            continue;
        }
        if (!(0, command_path_matches_js_1.matchesCommandPath)(commandPath, entry.commandPath, { exact: entry.exact })) {
            continue;
        }
        Object.assign(resolvedPolicy, entry.policy);
    }
    if ((0, explicit_connection_policy_js_1.isGatewayConfigBypassCommandPath)(commandPath)) {
        resolvedPolicy.bypassConfigGuard = true;
    }
    return resolvedPolicy;
}
