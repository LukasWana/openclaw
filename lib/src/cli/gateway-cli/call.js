"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.callGatewayCli = exports.gatewayCallOpts = void 0;
const call_js_1 = require("../../gateway/call.js");
const client_info_js_1 = require("../../gateway/protocol/client-info.js");
const progress_js_1 = require("../progress.js");
const gatewayCallOpts = (cmd) => cmd
    .option("--url <url>", "Gateway WebSocket URL (defaults to gateway.remote.url when configured)")
    .option("--token <token>", "Gateway token (if required)")
    .option("--password <password>", "Gateway password (password auth)")
    .option("--timeout <ms>", "Timeout in ms", "10000")
    .option("--expect-final", "Wait for final response (agent)", false)
    .option("--json", "Output JSON", false);
exports.gatewayCallOpts = gatewayCallOpts;
const callGatewayCli = async (method, opts, params) => (0, progress_js_1.withProgress)({
    label: `Gateway ${method}`,
    indeterminate: true,
    enabled: opts.json !== true,
}, async () => await (0, call_js_1.callGateway)({
    config: opts.config,
    url: opts.url,
    token: opts.token,
    password: opts.password,
    method,
    params,
    expectFinal: Boolean(opts.expectFinal),
    timeoutMs: Number(opts.timeout ?? 10000),
    clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.CLI,
    mode: client_info_js_1.GATEWAY_CLIENT_MODES.CLI,
}));
exports.callGatewayCli = callGatewayCli;
