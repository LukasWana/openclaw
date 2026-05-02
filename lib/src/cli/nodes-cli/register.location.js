"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodesLocationCommands = registerNodesLocationCommands;
const call_js_1 = require("../../gateway/call.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const cli_utils_js_1 = require("./cli-utils.js");
const rpc_js_1 = require("./rpc.js");
function registerNodesLocationCommands(nodes) {
    const location = nodes.command("location").description("Fetch location from a paired node");
    (0, rpc_js_1.nodesCallOpts)(location
        .command("get")
        .description("Fetch the current location from a node")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--max-age <ms>", "Use cached location newer than this (ms)")
        .option("--accuracy <coarse|balanced|precise>", "Desired accuracy (default: balanced/precise depending on node setting)")
        .option("--location-timeout <ms>", "Location fix timeout (ms)", "10000")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms (default 20000)", "20000")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("location get", async () => {
            const nodeId = await (0, rpc_js_1.resolveNodeId)(opts, opts.node ?? "");
            const maxAgeMs = opts.maxAge ? Number.parseInt(opts.maxAge, 10) : undefined;
            const desiredAccuracyRaw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(opts.accuracy);
            const desiredAccuracy = desiredAccuracyRaw === "coarse" ||
                desiredAccuracyRaw === "balanced" ||
                desiredAccuracyRaw === "precise"
                ? desiredAccuracyRaw
                : undefined;
            const timeoutMs = opts.locationTimeout
                ? Number.parseInt(opts.locationTimeout, 10)
                : undefined;
            const invokeTimeoutMs = opts.invokeTimeout
                ? Number.parseInt(opts.invokeTimeout, 10)
                : undefined;
            const invokeParams = {
                nodeId,
                command: "location.get",
                params: {
                    maxAgeMs: Number.isFinite(maxAgeMs) ? maxAgeMs : undefined,
                    desiredAccuracy,
                    timeoutMs: Number.isFinite(timeoutMs) ? timeoutMs : undefined,
                },
                idempotencyKey: (0, call_js_1.randomIdempotencyKey)(),
            };
            if (typeof invokeTimeoutMs === "number" && Number.isFinite(invokeTimeoutMs)) {
                invokeParams.timeoutMs = invokeTimeoutMs;
            }
            const raw = await (0, rpc_js_1.callGatewayCli)("node.invoke", opts, invokeParams);
            const res = typeof raw === "object" && raw !== null ? raw : {};
            const payload = res.payload && typeof res.payload === "object"
                ? res.payload
                : {};
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(payload);
                return;
            }
            const lat = payload.lat;
            const lon = payload.lon;
            const acc = payload.accuracyMeters;
            if (typeof lat === "number" && typeof lon === "number") {
                const accText = typeof acc === "number" ? ` ±${acc.toFixed(1)}m` : "";
                runtime_js_1.defaultRuntime.log(`${lat},${lon}${accText}`);
                return;
            }
            runtime_js_1.defaultRuntime.writeJson(payload, 0);
        });
    }), { timeoutMs: 30000 });
}
