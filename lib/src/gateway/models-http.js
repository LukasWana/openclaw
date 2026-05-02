"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleOpenAiModelsHttpRequest = handleOpenAiModelsHttpRequest;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const config_js_1 = require("../config/config.js");
const http_common_js_1 = require("./http-common.js");
const http_utils_js_1 = require("./http-utils.js");
const method_scopes_js_1 = require("./method-scopes.js");
function toOpenAiModel(id) {
    return {
        id,
        object: "model",
        created: 0,
        owned_by: "openclaw",
        permission: [],
    };
}
async function authorizeRequest(req, res, opts) {
    return await (0, http_utils_js_1.authorizeGatewayHttpRequestOrReply)({
        req,
        res,
        auth: opts.auth,
        trustedProxies: opts.trustedProxies,
        allowRealIpFallback: opts.allowRealIpFallback,
        rateLimiter: opts.rateLimiter,
    });
}
function loadAgentModelIds() {
    const cfg = (0, config_js_1.loadConfig)();
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const ids = new Set([http_utils_js_1.OPENCLAW_MODEL_ID, http_utils_js_1.OPENCLAW_DEFAULT_MODEL_ID]);
    ids.add(`openclaw/${defaultAgentId}`);
    for (const agentId of (0, agent_scope_js_1.listAgentIds)(cfg)) {
        ids.add(`openclaw/${agentId}`);
    }
    return Array.from(ids);
}
function resolveRequestPath(req) {
    return new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`).pathname;
}
async function handleOpenAiModelsHttpRequest(req, res, opts) {
    const requestPath = resolveRequestPath(req);
    if (requestPath !== "/v1/models" && !requestPath.startsWith("/v1/models/")) {
        return false;
    }
    if (req.method !== "GET") {
        (0, http_common_js_1.sendMethodNotAllowed)(res, "GET");
        return true;
    }
    const requestAuth = await authorizeRequest(req, res, opts);
    if (!requestAuth) {
        return true;
    }
    const requestedScopes = (0, http_utils_js_1.resolveOpenAiCompatibleHttpOperatorScopes)(req, requestAuth);
    const scopeAuth = (0, method_scopes_js_1.authorizeOperatorScopesForMethod)("models.list", requestedScopes);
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
    const ids = loadAgentModelIds();
    if (requestPath === "/v1/models") {
        (0, http_common_js_1.sendJson)(res, 200, {
            object: "list",
            data: ids.map(toOpenAiModel),
        });
        return true;
    }
    const encodedId = requestPath.slice("/v1/models/".length);
    if (!encodedId) {
        (0, http_common_js_1.sendInvalidRequest)(res, "Missing model id.");
        return true;
    }
    let decodedId;
    try {
        decodedId = decodeURIComponent(encodedId);
    }
    catch {
        (0, http_common_js_1.sendInvalidRequest)(res, "Invalid model id encoding.");
        return true;
    }
    if (decodedId !== http_utils_js_1.OPENCLAW_MODEL_ID && !(0, http_utils_js_1.resolveAgentIdFromModel)(decodedId)) {
        (0, http_common_js_1.sendInvalidRequest)(res, "Invalid model id.");
        return true;
    }
    if (!ids.includes(decodedId)) {
        (0, http_common_js_1.sendJson)(res, 404, {
            error: {
                message: `Model '${decodedId}' not found.`,
                type: "invalid_request_error",
            },
        });
        return true;
    }
    (0, http_common_js_1.sendJson)(res, 200, toOpenAiModel(decodedId));
    return true;
}
