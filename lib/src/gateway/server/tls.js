"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadGatewayTlsRuntime = loadGatewayTlsRuntime;
const gateway_js_1 = require("../../infra/tls/gateway.js");
async function loadGatewayTlsRuntime(cfg, log) {
    return await (0, gateway_js_1.loadGatewayTlsRuntime)(cfg, log);
}
