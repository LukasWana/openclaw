"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCanvasPath = isCanvasPath;
exports.authorizeCanvasRequest = authorizeCanvasRequest;
const a2ui_js_1 = require("../../canvas-host/a2ui.js");
const secret_equal_js_1 = require("../../security/secret-equal.js");
const auth_js_1 = require("../auth.js");
const canvas_capability_js_1 = require("../canvas-capability.js");
const http_utils_js_1 = require("../http-utils.js");
function isCanvasPath(pathname) {
    return (pathname === a2ui_js_1.A2UI_PATH ||
        pathname.startsWith(`${a2ui_js_1.A2UI_PATH}/`) ||
        pathname === a2ui_js_1.CANVAS_HOST_PATH ||
        pathname.startsWith(`${a2ui_js_1.CANVAS_HOST_PATH}/`) ||
        pathname === a2ui_js_1.CANVAS_WS_PATH);
}
function hasAuthorizedWsClientForCanvasCapability(clients, capability) {
    const nowMs = Date.now();
    for (const client of clients) {
        if (!client.canvasCapability || !client.canvasCapabilityExpiresAtMs) {
            continue;
        }
        if (client.canvasCapabilityExpiresAtMs <= nowMs) {
            continue;
        }
        if ((0, secret_equal_js_1.safeEqualSecret)(client.canvasCapability, capability)) {
            // Sliding expiration while the connected node keeps using canvas.
            client.canvasCapabilityExpiresAtMs = nowMs + canvas_capability_js_1.CANVAS_CAPABILITY_TTL_MS;
            return true;
        }
    }
    return false;
}
async function authorizeCanvasRequest(params) {
    const { req, auth, trustedProxies, allowRealIpFallback, clients, canvasCapability, malformedScopedPath, rateLimiter, } = params;
    if (malformedScopedPath) {
        return { ok: false, reason: "unauthorized" };
    }
    let lastAuthFailure = null;
    const token = (0, http_utils_js_1.getBearerToken)(req);
    if (token) {
        const authResult = await (0, auth_js_1.authorizeHttpGatewayConnect)({
            auth: { ...auth, allowTailscale: false },
            connectAuth: { token, password: token },
            req,
            trustedProxies,
            allowRealIpFallback,
            rateLimiter,
            browserOriginPolicy: (0, http_utils_js_1.resolveHttpBrowserOriginPolicy)(req),
        });
        if (authResult.ok) {
            return authResult;
        }
        lastAuthFailure = authResult;
    }
    if (canvasCapability && hasAuthorizedWsClientForCanvasCapability(clients, canvasCapability)) {
        return { ok: true };
    }
    return lastAuthFailure ?? { ok: false, reason: "unauthorized" };
}
