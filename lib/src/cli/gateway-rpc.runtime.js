"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.callGatewayFromCliRuntime = callGatewayFromCliRuntime;
const call_js_1 = require("../gateway/call.js");
const client_info_js_1 = require("../gateway/protocol/client-info.js");
const progress_js_1 = require("./progress.js");
async function callGatewayFromCliRuntime(method, opts, params, extra) {
    const showProgress = extra?.progress ?? opts.json !== true;
    return await (0, progress_js_1.withProgress)({
        label: `Gateway ${method}`,
        indeterminate: true,
        enabled: showProgress,
    }, async () => await (0, call_js_1.callGateway)({
        url: opts.url,
        token: opts.token,
        method,
        params,
        expectFinal: extra?.expectFinal ?? Boolean(opts.expectFinal),
        timeoutMs: Number(opts.timeout ?? 10000),
        clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.CLI,
        mode: client_info_js_1.GATEWAY_CLIENT_MODES.CLI,
    }));
}
