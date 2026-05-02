"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleGatewayPostJsonEndpoint = handleGatewayPostJsonEndpoint;
const http_common_js_1 = require("./http-common.js");
const http_utils_js_1 = require("./http-utils.js");
const method_scopes_js_1 = require("./method-scopes.js");
async function handleGatewayPostJsonEndpoint(req, res, opts) {
    const url = new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`);
    if (url.pathname !== opts.pathname) {
        return false;
    }
    if (req.method !== "POST") {
        (0, http_common_js_1.sendMethodNotAllowed)(res);
        return undefined;
    }
    const requestAuth = await (0, http_utils_js_1.authorizeGatewayHttpRequestOrReply)({
        req,
        res,
        auth: opts.auth,
        trustedProxies: opts.trustedProxies,
        allowRealIpFallback: opts.allowRealIpFallback,
        rateLimiter: opts.rateLimiter,
    });
    if (!requestAuth) {
        return undefined;
    }
    if (opts.requiredOperatorMethod) {
        const requestedScopes = opts.resolveOperatorScopes?.(req, requestAuth) ??
            (0, http_utils_js_1.resolveTrustedHttpOperatorScopes)(req, requestAuth);
        const scopeAuth = (0, method_scopes_js_1.authorizeOperatorScopesForMethod)(opts.requiredOperatorMethod, requestedScopes);
        if (!scopeAuth.allowed) {
            (0, http_common_js_1.sendJson)(res, 403, {
                ok: false,
                error: {
                    type: "forbidden",
                    message: `missing scope: ${scopeAuth.missingScope}`,
                },
            });
            return undefined;
        }
    }
    const body = await (0, http_common_js_1.readJsonBodyOrError)(req, res, opts.maxBodyBytes);
    if (body === undefined) {
        return undefined;
    }
    return { body, requestAuth };
}
