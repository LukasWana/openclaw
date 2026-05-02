"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerPreActionHooks = registerPreActionHooks;
const globals_js_1 = require("../../globals.js");
const runtime_js_1 = require("../../runtime.js");
const argv_js_1 = require("../argv.js");
const cli_name_js_1 = require("../cli-name.js");
const command_execution_startup_js_1 = require("../command-execution-startup.js");
const command_startup_policy_js_1 = require("../command-startup-policy.js");
const plugin_install_config_policy_js_1 = require("../plugin-install-config-policy.js");
const json_mode_js_1 = require("./json-mode.js");
function setProcessTitleForCommand(actionCommand) {
    let current = actionCommand;
    while (current.parent && current.parent.parent) {
        current = current.parent;
    }
    const name = current.name();
    const cliName = (0, cli_name_js_1.resolveCliName)();
    if (!name || name === cliName) {
        return;
    }
    process.title = `${cliName}-${name}`;
}
function shouldAllowInvalidConfigForAction(actionCommand, commandPath) {
    return ((0, plugin_install_config_policy_js_1.resolvePluginInstallInvalidConfigPolicy)((0, plugin_install_config_policy_js_1.resolvePluginInstallPreactionRequest)({
        actionCommand,
        commandPath,
        argv: process.argv,
    })) === "allow-bundled-recovery");
}
function getRootCommand(command) {
    let current = command;
    while (current.parent) {
        current = current.parent;
    }
    return current;
}
function getCliLogLevel(actionCommand) {
    const root = getRootCommand(actionCommand);
    if (typeof root.getOptionValueSource !== "function") {
        return undefined;
    }
    if (root.getOptionValueSource("logLevel") !== "cli") {
        return undefined;
    }
    const logLevel = root.opts().logLevel;
    return typeof logLevel === "string" ? logLevel : undefined;
}
function registerPreActionHooks(program, programVersion) {
    program.hook("preAction", async (_thisCommand, actionCommand) => {
        var _a;
        setProcessTitleForCommand(actionCommand);
        const argv = process.argv;
        if ((0, argv_js_1.hasHelpOrVersion)(argv)) {
            return;
        }
        const jsonOutputMode = (0, json_mode_js_1.isCommandJsonOutputMode)(actionCommand, argv);
        const { commandPath, startupPolicy } = (0, command_execution_startup_js_1.resolveCliExecutionStartupContext)({
            argv,
            jsonOutputMode,
            env: process.env,
        });
        await (0, command_execution_startup_js_1.applyCliExecutionStartupPresentation)({
            startupPolicy,
            version: programVersion,
        });
        const verbose = (0, argv_js_1.getVerboseFlag)(argv, { includeDebug: true });
        (0, globals_js_1.setVerbose)(verbose);
        const cliLogLevel = getCliLogLevel(actionCommand);
        if (cliLogLevel) {
            process.env.OPENCLAW_LOG_LEVEL = cliLogLevel;
        }
        if (!verbose) {
            (_a = process.env).NODE_NO_WARNINGS ?? (_a.NODE_NO_WARNINGS = "1");
        }
        if ((0, command_startup_policy_js_1.shouldBypassConfigGuardForCommandPath)(commandPath)) {
            return;
        }
        await (0, command_execution_startup_js_1.ensureCliExecutionBootstrap)({
            runtime: runtime_js_1.defaultRuntime,
            commandPath,
            startupPolicy,
            allowInvalid: shouldAllowInvalidConfigForAction(actionCommand, commandPath),
        });
    });
}
