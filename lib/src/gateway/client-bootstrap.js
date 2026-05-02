"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayUrlOverrideSource = resolveGatewayUrlOverrideSource;
exports.resolveGatewayClientBootstrap = resolveGatewayClientBootstrap;
const connection_auth_js_1 = require("./connection-auth.js");
const connection_details_js_1 = require("./connection-details.js");
function resolveGatewayUrlOverrideSource(urlSource) {
    if (urlSource === "cli --url") {
        return "cli";
    }
    if (urlSource === "env OPENCLAW_GATEWAY_URL") {
        return "env";
    }
    return undefined;
}
async function resolveGatewayClientBootstrap(params) {
    const connection = (0, connection_details_js_1.buildGatewayConnectionDetailsWithResolvers)({
        config: params.config,
        url: params.gatewayUrl,
    });
    const urlOverrideSource = resolveGatewayUrlOverrideSource(connection.urlSource);
    const auth = await (0, connection_auth_js_1.resolveGatewayConnectionAuth)({
        config: params.config,
        explicitAuth: params.explicitAuth,
        env: params.env ?? process.env,
        urlOverride: urlOverrideSource ? connection.url : undefined,
        urlOverrideSource,
    });
    return {
        url: connection.url,
        urlSource: connection.urlSource,
        auth,
    };
}
