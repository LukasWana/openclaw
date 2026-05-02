"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.attachGatewayWsHandlers = attachGatewayWsHandlers;
const ws_connection_js_1 = require("./server/ws-connection.js");
function attachGatewayWsHandlers(params) {
    (0, ws_connection_js_1.attachGatewayWsConnectionHandler)({
        wss: params.wss,
        clients: params.clients,
        preauthConnectionBudget: params.preauthConnectionBudget,
        port: params.port,
        gatewayHost: params.gatewayHost,
        canvasHostEnabled: params.canvasHostEnabled,
        canvasHostServerPort: params.canvasHostServerPort,
        resolvedAuth: params.resolvedAuth,
        getResolvedAuth: params.getResolvedAuth,
        getRequiredSharedGatewaySessionGeneration: params.getRequiredSharedGatewaySessionGeneration,
        rateLimiter: params.rateLimiter,
        browserRateLimiter: params.browserRateLimiter,
        gatewayMethods: params.gatewayMethods,
        events: params.events,
        logGateway: params.logGateway,
        logHealth: params.logHealth,
        logWsControl: params.logWsControl,
        extraHandlers: params.extraHandlers,
        broadcast: params.broadcast,
        buildRequestContext: () => params.context,
    });
}
