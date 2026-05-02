"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGatewayServerLiveState = createGatewayServerLiveState;
const server_runtime_handles_js_1 = require("./server-runtime-handles.js");
function createGatewayServerLiveState(params) {
    return {
        ...(0, server_runtime_handles_js_1.createGatewayServerMutableState)(),
        hooksConfig: params.hooksConfig,
        hookClientIpConfig: params.hookClientIpConfig,
        cronState: params.cronState,
        pluginServices: null,
        gatewayMethods: params.gatewayMethods,
    };
}
