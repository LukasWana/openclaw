"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodesNotifyCommand = registerNodesNotifyCommand;
const call_js_1 = require("../../gateway/call.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const cli_utils_js_1 = require("./cli-utils.js");
const rpc_js_1 = require("./rpc.js");
function registerNodesNotifyCommand(nodes) {
    (0, rpc_js_1.nodesCallOpts)(nodes
        .command("notify")
        .description("Send a local notification on a node (mac only)")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--title <text>", "Notification title")
        .option("--body <text>", "Notification body")
        .option("--sound <name>", "Notification sound")
        .option("--priority <passive|active|timeSensitive>", "Notification priority")
        .option("--delivery <system|overlay|auto>", "Delivery mode", "system")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms (default 15000)", "15000")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("notify", async () => {
            const nodeId = await (0, rpc_js_1.resolveNodeId)(opts, (0, string_coerce_js_1.normalizeOptionalString)(opts.node) ?? "");
            const title = (0, string_coerce_js_1.normalizeOptionalString)(opts.title) ?? "";
            const body = (0, string_coerce_js_1.normalizeOptionalString)(opts.body) ?? "";
            if (!title && !body) {
                throw new Error("missing --title or --body");
            }
            const invokeTimeout = opts.invokeTimeout
                ? Number.parseInt(opts.invokeTimeout, 10)
                : undefined;
            const invokeParams = {
                nodeId,
                command: "system.notify",
                params: {
                    title,
                    body,
                    sound: opts.sound,
                    priority: opts.priority,
                    delivery: opts.delivery,
                },
                idempotencyKey: opts.idempotencyKey ?? (0, call_js_1.randomIdempotencyKey)(),
            };
            if (typeof invokeTimeout === "number" && Number.isFinite(invokeTimeout)) {
                invokeParams.timeoutMs = invokeTimeout;
            }
            const result = await (0, rpc_js_1.callGatewayCli)("node.invoke", opts, invokeParams);
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            const { ok } = (0, cli_utils_js_1.getNodesTheme)();
            runtime_js_1.defaultRuntime.log(ok("notify ok"));
        });
    }));
}
