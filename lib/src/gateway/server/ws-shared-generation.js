"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSharedGatewaySessionGeneration = resolveSharedGatewaySessionGeneration;
const node_crypto_1 = require("node:crypto");
function resolveSharedSecret(auth) {
    // trim() is only a blank-value guard; generation must hash the exact raw secret bytes.
    if (auth.mode === "token" && typeof auth.token === "string" && auth.token.trim().length > 0) {
        return { mode: "token", secret: auth.token };
    }
    if (auth.mode === "password" &&
        typeof auth.password === "string" &&
        auth.password.trim().length > 0) {
        return { mode: "password", secret: auth.password };
    }
    return null;
}
function resolveSharedGatewaySessionGeneration(auth) {
    const shared = resolveSharedSecret(auth);
    if (!shared) {
        return undefined;
    }
    return (0, node_crypto_1.createHash)("sha256")
        .update(`${shared.mode}\u0000${shared.secret}`, "utf8")
        .digest("base64url");
}
