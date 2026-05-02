"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.routedCommands = void 0;
const argv_js_1 = require("../argv.js");
const command_catalog_js_1 = require("../command-catalog.js");
const command_path_matches_js_1 = require("../command-path-matches.js");
const command_path_policy_js_1 = require("../command-path-policy.js");
const routed_command_definitions_js_1 = require("./routed-command-definitions.js");
function createCommandLoadPlugins(commandPath) {
    return (argv) => {
        const loadPlugins = (0, command_path_policy_js_1.resolveCliCommandPathPolicy)([...commandPath]).loadPlugins;
        return loadPlugins === "always" || (loadPlugins === "text-only" && !(0, argv_js_1.hasFlag)(argv, "--json"));
    };
}
function createParsedRoute(params) {
    return {
        match: (path) => (0, command_path_matches_js_1.matchesCommandPath)(path, params.entry.commandPath, { exact: params.entry.exact }),
        loadPlugins: params.entry.route?.preloadPlugins
            ? createCommandLoadPlugins(params.entry.commandPath)
            : undefined,
        run: async (argv) => {
            const args = params.definition.parseArgs(argv);
            if (!args) {
                return false;
            }
            await params.definition.runParsedArgs(args);
            return true;
        },
    };
}
exports.routedCommands = command_catalog_js_1.cliCommandCatalog
    .filter((entry) => Boolean(entry.route))
    .map((entry) => createParsedRoute({
    entry,
    definition: routed_command_definitions_js_1.routedCommandDefinitions[entry.route.id],
}));
