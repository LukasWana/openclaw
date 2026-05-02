"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSessionKillHttpRequest = handleSessionKillHttpRequest;
const subagent_control_js_1 = require("../agents/subagent-control.js");
const subagent_registry_js_1 = require("../agents/subagent-registry.js");
const config_js_1 = require("../config/config.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const auth_js_1 = require("./auth.js");
const http_common_js_1 = require("./http-common.js");
const http_utils_js_1 = require("./http-utils.js");
const method_scopes_js_1 = require("./method-scopes.js");
const session_utils_js_1 = require("./session-utils.js");
const REQUESTER_SESSION_KEY_HEADER = "x-openclaw-requester-session-key";
function resolveSessionKeyFromPath(pathname) {
    const match = pathname.match(/^\/sessions\/([^/]+)\/kill$/);
    if (!match) {
        return null;
    }
    try {
        const decoded = decodeURIComponent(match[1] ?? "").trim();
        return decoded || null;
    }
    catch {
        return null;
    }
}
async function handleSessionKillHttpRequest(req, res, opts) {
    const cfg = (0, config_js_1.loadConfig)();
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const sessionKey = resolveSessionKeyFromPath(url.pathname);
    if (!sessionKey) {
        return false;
    }
    if (req.method !== "POST") {
        (0, http_common_js_1.sendMethodNotAllowed)(res, "POST");
        return true;
    }
    const requestAuth = await (0, http_utils_js_1.authorizeGatewayHttpRequestOrReply)({
        req,
        res,
        auth: opts.auth,
        trustedProxies: opts.trustedProxies ?? cfg.gateway?.trustedProxies,
        allowRealIpFallback: opts.allowRealIpFallback ?? cfg.gateway?.allowRealIpFallback,
        rateLimiter: opts.rateLimiter,
    });
    if (!requestAuth) {
        return true;
    }
    const trustedProxies = opts.trustedProxies ?? cfg.gateway?.trustedProxies;
    const allowRealIpFallback = opts.allowRealIpFallback ?? cfg.gateway?.allowRealIpFallback;
    const requesterSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(req.headers[REQUESTER_SESSION_KEY_HEADER]?.toString());
    const allowLocalAdminKill = (0, auth_js_1.isLocalDirectRequest)(req, trustedProxies, allowRealIpFallback);
    const requestedScopes = (0, http_utils_js_1.resolveTrustedHttpOperatorScopes)(req, requestAuth);
    if (!requesterSessionKey && !allowLocalAdminKill) {
        (0, http_common_js_1.sendJson)(res, 403, {
            ok: false,
            error: {
                type: "forbidden",
                message: "Session kills require a local admin request or requester session ownership.",
            },
        });
        return true;
    }
    const requiredOperatorMethod = requesterSessionKey && !allowLocalAdminKill ? "sessions.abort" : "sessions.delete";
    const scopeAuth = (0, method_scopes_js_1.authorizeOperatorScopesForMethod)(requiredOperatorMethod, requestedScopes);
    if (!scopeAuth.allowed) {
        (0, http_common_js_1.sendJson)(res, 403, {
            ok: false,
            error: {
                type: "forbidden",
                message: `missing scope: ${scopeAuth.missingScope}`,
            },
        });
        return true;
    }
    const { entry, canonicalKey } = (0, session_utils_js_1.loadSessionEntry)(sessionKey);
    if (!entry) {
        (0, http_common_js_1.sendJson)(res, 404, {
            ok: false,
            error: {
                type: "not_found",
                message: `Session not found: ${sessionKey}`,
            },
        });
        return true;
    }
    let killed = false;
    if (!allowLocalAdminKill && requesterSessionKey) {
        const runEntry = (0, subagent_registry_js_1.getLatestSubagentRunByChildSessionKey)(canonicalKey);
        if (runEntry) {
            const result = await (0, subagent_control_js_1.killControlledSubagentRun)({
                cfg,
                controller: (0, subagent_control_js_1.resolveSubagentController)({ cfg, agentSessionKey: requesterSessionKey }),
                entry: runEntry,
            });
            if (result.status === "forbidden") {
                (0, http_common_js_1.sendJson)(res, 403, {
                    ok: false,
                    error: {
                        type: "forbidden",
                        message: result.error,
                    },
                });
                return true;
            }
            killed = result.status === "ok";
        }
    }
    else {
        const result = await (0, subagent_control_js_1.killSubagentRunAdmin)({
            cfg,
            sessionKey: canonicalKey,
        });
        killed = result.killed;
    }
    (0, http_common_js_1.sendJson)(res, 200, {
        ok: true,
        killed,
    });
    return true;
}
