"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayProbeTarget = resolveGatewayProbeTarget;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveGatewayProbeTarget(cfg) {
    const gatewayMode = cfg.gateway?.mode === "remote" ? "remote" : "local";
    const remoteUrlRaw = (0, string_coerce_js_1.normalizeOptionalString)(cfg.gateway?.remote?.url) ?? "";
    const remoteUrlMissing = gatewayMode === "remote" && !remoteUrlRaw;
    return {
        gatewayMode,
        mode: gatewayMode === "remote" && !remoteUrlMissing ? "remote" : "local",
        remoteUrlMissing,
    };
}
