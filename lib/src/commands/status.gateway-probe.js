"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pickGatewaySelfPresence = void 0;
exports.resolveGatewayProbeAuthResolution = resolveGatewayProbeAuthResolution;
exports.resolveGatewayProbeAuth = resolveGatewayProbeAuth;
const probe_auth_js_1 = require("../gateway/probe-auth.js");
var gateway_presence_js_1 = require("./gateway-presence.js");
Object.defineProperty(exports, "pickGatewaySelfPresence", { enumerable: true, get: function () { return gateway_presence_js_1.pickGatewaySelfPresence; } });
async function resolveGatewayProbeAuthResolution(cfg) {
    const target = (0, probe_auth_js_1.resolveGatewayProbeTarget)(cfg);
    return (0, probe_auth_js_1.resolveGatewayProbeAuthSafeWithSecretInputs)({
        cfg,
        mode: target.mode,
        env: process.env,
    });
}
async function resolveGatewayProbeAuth(cfg) {
    return (await resolveGatewayProbeAuthResolution(cfg)).auth;
}
