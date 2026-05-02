"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSystemCli = registerSystemCli;
const globals_js_1 = require("../globals.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const gateway_rpc_js_1 = require("./gateway-rpc.js");
const normalizeWakeMode = (raw) => {
    const mode = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
    if (!mode) {
        return "next-heartbeat";
    }
    if (mode === "now" || mode === "next-heartbeat") {
        return mode;
    }
    throw new Error("--mode must be now or next-heartbeat");
};
async function runSystemGatewayCommand(opts, action, successText) {
    try {
        const result = await action();
        if (opts.json || successText === undefined) {
            runtime_js_1.defaultRuntime.writeJson(result);
        }
        else {
            runtime_js_1.defaultRuntime.log(successText);
        }
    }
    catch (err) {
        runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
        runtime_js_1.defaultRuntime.exit(1);
    }
}
function registerSystemCli(program) {
    const system = program
        .command("system")
        .description("System tools (events, heartbeat, presence)")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/system", "docs.openclaw.ai/cli/system")}\n`);
    (0, gateway_rpc_js_1.addGatewayClientOptions)(system
        .command("event")
        .description("Enqueue a system event and optionally trigger a heartbeat")
        .requiredOption("--text <text>", "System event text")
        .option("--mode <mode>", "Wake mode (now|next-heartbeat)", "next-heartbeat")
        .option("--json", "Output JSON", false)).action(async (opts) => {
        await runSystemGatewayCommand(opts, async () => {
            const text = (0, string_coerce_js_1.normalizeOptionalString)(opts.text) ?? "";
            if (!text) {
                throw new Error("--text is required");
            }
            const mode = normalizeWakeMode(opts.mode);
            return await (0, gateway_rpc_js_1.callGatewayFromCli)("wake", opts, { mode, text }, { expectFinal: false });
        }, "ok");
    });
    const heartbeat = system.command("heartbeat").description("Heartbeat controls");
    (0, gateway_rpc_js_1.addGatewayClientOptions)(heartbeat
        .command("last")
        .description("Show the last heartbeat event")
        .option("--json", "Output JSON", false)).action(async (opts) => {
        await runSystemGatewayCommand(opts, async () => {
            return await (0, gateway_rpc_js_1.callGatewayFromCli)("last-heartbeat", opts, undefined, {
                expectFinal: false,
            });
        });
    });
    (0, gateway_rpc_js_1.addGatewayClientOptions)(heartbeat
        .command("enable")
        .description("Enable heartbeats")
        .option("--json", "Output JSON", false)).action(async (opts) => {
        await runSystemGatewayCommand(opts, async () => {
            return await (0, gateway_rpc_js_1.callGatewayFromCli)("set-heartbeats", opts, { enabled: true }, { expectFinal: false });
        });
    });
    (0, gateway_rpc_js_1.addGatewayClientOptions)(heartbeat
        .command("disable")
        .description("Disable heartbeats")
        .option("--json", "Output JSON", false)).action(async (opts) => {
        await runSystemGatewayCommand(opts, async () => {
            return await (0, gateway_rpc_js_1.callGatewayFromCli)("set-heartbeats", opts, { enabled: false }, { expectFinal: false });
        });
    });
    (0, gateway_rpc_js_1.addGatewayClientOptions)(system
        .command("presence")
        .description("List system presence entries")
        .option("--json", "Output JSON", false)).action(async (opts) => {
        await runSystemGatewayCommand(opts, async () => {
            return await (0, gateway_rpc_js_1.callGatewayFromCli)("system-presence", opts, undefined, {
                expectFinal: false,
            });
        });
    });
}
