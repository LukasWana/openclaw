"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasExplicitGatewayConnectionAuth = hasExplicitGatewayConnectionAuth;
exports.canSkipGatewayConfigLoad = canSkipGatewayConfigLoad;
exports.isGatewayConfigBypassCommandPath = isGatewayConfigBypassCommandPath;
const credentials_js_1 = require("./credentials.js");
function hasExplicitGatewayConnectionAuth(auth) {
    return Boolean((0, credentials_js_1.trimToUndefined)(auth?.token) || (0, credentials_js_1.trimToUndefined)(auth?.password));
}
function canSkipGatewayConfigLoad(params) {
    return (!params.config &&
        Boolean((0, credentials_js_1.trimToUndefined)(params.urlOverride)) &&
        hasExplicitGatewayConnectionAuth(params.explicitAuth));
}
function isGatewayConfigBypassCommandPath(commandPath) {
    return commandPath[0] === "cron";
}
