"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.callGatewayCliRuntime = callGatewayCliRuntime;
const call_js_1 = require("../../gateway/call.js");
const client_info_js_1 = require("../../gateway/protocol/client-info.js");
const progress_js_1 = require("../progress.js");
async function callGatewayCliRuntime(method, opts, params, callOpts) {
    return await (0, progress_js_1.withProgress)({
        label: `Nodes ${method}`,
        indeterminate: true,
        enabled: opts.json !== true,
    }, async () => await (0, call_js_1.callGateway)({
        url: opts.url,
        token: opts.token,
        method,
        params,
        timeoutMs: callOpts?.transportTimeoutMs ?? Number(opts.timeout ?? 10000),
        clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.CLI,
        mode: client_info_js_1.GATEWAY_CLIENT_MODES.CLI,
    }));
}
