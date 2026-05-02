"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMessageCliHelpers = createMessageCliHelpers;
const message_js_1 = require("../../../commands/message.js");
const globals_js_1 = require("../../../globals.js");
const channel_target_js_1 = require("../../../infra/outbound/channel-target.js");
const hook_runner_global_js_1 = require("../../../plugins/hook-runner-global.js");
const runtime_js_1 = require("../../../runtime.js");
const cli_utils_js_1 = require("../../cli-utils.js");
const deps_js_1 = require("../../deps.js");
const plugin_registry_js_1 = require("../../plugin-registry.js");
function normalizeMessageOptions(opts) {
    const { account, ...rest } = opts;
    return {
        ...rest,
        accountId: typeof account === "string" ? account : undefined,
    };
}
async function runPluginStopHooks() {
    await (0, hook_runner_global_js_1.runGlobalGatewayStopSafely)({
        event: { reason: "cli message action complete" },
        ctx: {},
        onError: (err) => runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(`gateway_stop hook failed: ${String(err)}`)),
    });
}
function createMessageCliHelpers(message, messageChannelOptions) {
    const withMessageBase = (command) => command
        .option("--channel <channel>", `Channel: ${messageChannelOptions}`)
        .option("--account <id>", "Channel account id (accountId)")
        .option("--json", "Output result as JSON", false)
        .option("--dry-run", "Print payload and skip sending", false)
        .option("--verbose", "Verbose logging", false);
    const withMessageTarget = (command) => command.option("-t, --target <dest>", channel_target_js_1.CHANNEL_TARGET_DESCRIPTION);
    const withRequiredMessageTarget = (command) => command.requiredOption("-t, --target <dest>", channel_target_js_1.CHANNEL_TARGET_DESCRIPTION);
    const runMessageAction = async (action, opts) => {
        (0, globals_js_1.setVerbose)(Boolean(opts.verbose));
        (0, plugin_registry_js_1.ensurePluginRegistryLoaded)();
        const deps = (0, deps_js_1.createDefaultDeps)();
        let failed = false;
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, message_js_1.messageCommand)({
                ...normalizeMessageOptions(opts),
                action,
            }, deps, runtime_js_1.defaultRuntime);
        }, (err) => {
            failed = true;
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
        });
        await runPluginStopHooks();
        runtime_js_1.defaultRuntime.exit(failed ? 1 : 0);
    };
    // `message` is only used for `message.help({ error: true })`, keep the
    // command-specific helpers grouped here.
    void message;
    return {
        withMessageBase,
        withMessageTarget,
        withRequiredMessageTarget,
        runMessageAction,
    };
}
