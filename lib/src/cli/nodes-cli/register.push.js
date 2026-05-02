"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodesPushCommand = registerNodesPushCommand;
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const cli_utils_js_1 = require("./cli-utils.js");
const rpc_js_1 = require("./rpc.js");
function normalizeEnvironment(value) {
    if (typeof value !== "string") {
        return null;
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "sandbox" || normalized === "production") {
        return normalized;
    }
    return null;
}
function registerNodesPushCommand(nodes) {
    (0, rpc_js_1.nodesCallOpts)(nodes
        .command("push")
        .description("Send an APNs test push to an iOS node")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--title <text>", "Push title", "OpenClaw")
        .option("--body <text>", "Push body")
        .option("--environment <sandbox|production>", "Override APNs environment")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("push", async () => {
            const nodeId = await (0, rpc_js_1.resolveNodeId)(opts, (0, string_coerce_js_1.normalizeOptionalString)(opts.node) ?? "");
            const title = (0, string_coerce_js_1.normalizeOptionalString)(opts.title) || "OpenClaw";
            const body = (0, string_coerce_js_1.normalizeOptionalString)(opts.body) || `Push test for node ${nodeId}`;
            const environment = normalizeEnvironment(opts.environment);
            if (opts.environment && !environment) {
                throw new Error("invalid --environment (use sandbox|production)");
            }
            const params = {
                nodeId,
                title,
                body,
            };
            if (environment) {
                params.environment = environment;
            }
            const result = await (0, rpc_js_1.callGatewayCli)("push.test", opts, params);
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            const parsed = typeof result === "object" && result !== null
                ? result
                : {};
            const ok = parsed.ok === true;
            const status = typeof parsed.status === "number" ? parsed.status : 0;
            const reason = typeof parsed.reason === "string" ? (0, string_coerce_js_1.normalizeOptionalString)(parsed.reason) : undefined;
            const env = typeof parsed.environment === "string"
                ? ((0, string_coerce_js_1.normalizeOptionalString)(parsed.environment) ?? "unknown")
                : "unknown";
            const { ok: okLabel, error: errorLabel } = (0, cli_utils_js_1.getNodesTheme)();
            const label = ok ? okLabel : errorLabel;
            runtime_js_1.defaultRuntime.log(label(`push.test status=${status} ok=${ok} env=${env}`));
            if (reason) {
                runtime_js_1.defaultRuntime.log(`reason: ${reason}`);
            }
        });
    }), { timeoutMs: 25000 });
}
