"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveNodeStartupTlsEnvironment = resolveNodeStartupTlsEnvironment;
const node_extra_ca_certs_js_1 = require("./node-extra-ca-certs.js");
function resolveNodeStartupTlsEnvironment(params = {}) {
    const env = params.env ?? process.env;
    const platform = params.platform ?? process.platform;
    const includeDarwinDefaults = params.includeDarwinDefaults ?? true;
    const nodeExtraCaCerts = env.NODE_EXTRA_CA_CERTS ??
        (platform === "darwin" && includeDarwinDefaults
            ? "/etc/ssl/cert.pem"
            : (0, node_extra_ca_certs_js_1.resolveAutoNodeExtraCaCerts)({
                env,
                platform,
                execPath: params.execPath,
                accessSync: params.accessSync,
            }));
    const nodeUseSystemCa = env.NODE_USE_SYSTEM_CA ?? (platform === "darwin" && includeDarwinDefaults ? "1" : undefined);
    return {
        NODE_EXTRA_CA_CERTS: nodeExtraCaCerts,
        NODE_USE_SYSTEM_CA: nodeUseSystemCa,
    };
}
