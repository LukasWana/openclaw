"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCronSimpleCommands = registerCronSimpleCommands;
const runtime_js_1 = require("../../runtime.js");
const gateway_rpc_js_1 = require("../gateway-rpc.js");
const shared_js_1 = require("./shared.js");
function registerCronToggleCommand(params) {
    (0, gateway_rpc_js_1.addGatewayClientOptions)(params.cron
        .command(params.name)
        .description(params.description)
        .argument("<id>", "Job id")
        .action(async (id, opts) => {
        try {
            const res = await (0, gateway_rpc_js_1.callGatewayFromCli)("cron.update", opts, {
                id,
                patch: { enabled: params.enabled },
            });
            (0, shared_js_1.printCronJson)(res);
            await (0, shared_js_1.warnIfCronSchedulerDisabled)(opts);
        }
        catch (err) {
            (0, shared_js_1.handleCronCliError)(err);
        }
    }));
}
function registerCronSimpleCommands(cron) {
    (0, gateway_rpc_js_1.addGatewayClientOptions)(cron
        .command("rm")
        .alias("remove")
        .alias("delete")
        .description("Remove a cron job")
        .argument("<id>", "Job id")
        .option("--json", "Output JSON", false)
        .action(async (id, opts) => {
        try {
            const res = await (0, gateway_rpc_js_1.callGatewayFromCli)("cron.remove", opts, { id });
            (0, shared_js_1.printCronJson)(res);
        }
        catch (err) {
            (0, shared_js_1.handleCronCliError)(err);
        }
    }));
    registerCronToggleCommand({
        cron,
        name: "enable",
        description: "Enable a cron job",
        enabled: true,
    });
    registerCronToggleCommand({
        cron,
        name: "disable",
        description: "Disable a cron job",
        enabled: false,
    });
    (0, gateway_rpc_js_1.addGatewayClientOptions)(cron
        .command("runs")
        .description("Show cron run history (JSONL-backed)")
        .requiredOption("--id <id>", "Job id")
        .option("--limit <n>", "Max entries (default 50)", "50")
        .action(async (opts) => {
        try {
            const limitRaw = Number.parseInt(String(opts.limit ?? "50"), 10);
            const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : 50;
            const id = String(opts.id);
            const res = await (0, gateway_rpc_js_1.callGatewayFromCli)("cron.runs", opts, {
                id,
                limit,
            });
            (0, shared_js_1.printCronJson)(res);
        }
        catch (err) {
            (0, shared_js_1.handleCronCliError)(err);
        }
    }));
    (0, gateway_rpc_js_1.addGatewayClientOptions)(cron
        .command("run")
        .description("Run a cron job now (debug)")
        .argument("<id>", "Job id")
        .option("--due", "Run only when due (default behavior in older versions)", false)
        .action(async (id, opts, command) => {
        try {
            if (command.getOptionValueSource("timeout") === "default") {
                opts.timeout = "600000";
            }
            const res = await (0, gateway_rpc_js_1.callGatewayFromCli)("cron.run", opts, {
                id,
                mode: opts.due ? "due" : "force",
            });
            (0, shared_js_1.printCronJson)(res);
            const result = res;
            runtime_js_1.defaultRuntime.exit(result?.ok && (result?.ran || result?.enqueued) ? 0 : 1);
        }
        catch (err) {
            (0, shared_js_1.handleCronCliError)(err);
        }
    }));
}
