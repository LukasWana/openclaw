"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodesInvokeCommands = registerNodesInvokeCommands;
const call_js_1 = require("../../gateway/call.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const cli_utils_js_1 = require("./cli-utils.js");
const rpc_js_1 = require("./rpc.js");
const BLOCKED_NODE_INVOKE_COMMANDS = new Set(["system.run", "system.run.prepare"]);
function registerNodesInvokeCommands(nodes) {
    (0, rpc_js_1.nodesCallOpts)(nodes
        .command("invoke")
        .description("Invoke a command on a paired node")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .requiredOption("--command <command>", "Command (e.g. canvas.eval)")
        .option("--params <json>", "JSON object string for params", "{}")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms (default 15000)", "15000")
        .option("--idempotency-key <key>", "Idempotency key (optional)")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("invoke", async () => {
            const nodeId = await (0, rpc_js_1.resolveNodeId)(opts, (0, string_coerce_js_1.normalizeOptionalString)(opts.node) ?? "");
            const command = (0, string_coerce_js_1.normalizeOptionalString)(opts.command) ?? "";
            if (!nodeId || !command) {
                const { error } = (0, cli_utils_js_1.getNodesTheme)();
                runtime_js_1.defaultRuntime.error(error("--node and --command required"));
                runtime_js_1.defaultRuntime.exit(1);
                return;
            }
            if (BLOCKED_NODE_INVOKE_COMMANDS.has((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(command))) {
                throw new Error(`command "${command}" is reserved for shell execution; use the exec tool with host=node instead`);
            }
            const params = JSON.parse(opts.params ?? "{}");
            const timeoutMs = opts.invokeTimeout
                ? Number.parseInt(opts.invokeTimeout, 10)
                : undefined;
            const invokeParams = {
                nodeId,
                command,
                params,
                idempotencyKey: opts.idempotencyKey ?? (0, call_js_1.randomIdempotencyKey)(),
            };
            if (typeof timeoutMs === "number" && Number.isFinite(timeoutMs)) {
                invokeParams.timeoutMs = timeoutMs;
            }
            const result = await (0, rpc_js_1.callGatewayCli)("node.invoke", opts, invokeParams);
            runtime_js_1.defaultRuntime.writeJson(result);
        });
    }), { timeoutMs: 30000 });
}
