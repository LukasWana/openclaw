"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPENCLAW_DEFAULT_MODEL_ID = exports.OPENCLAW_MODEL_ID = void 0;
exports.getHeader = getHeader;
exports.getBearerToken = getBearerToken;
exports.resolveHttpBrowserOriginPolicy = resolveHttpBrowserOriginPolicy;
exports.authorizeGatewayHttpRequestOrReply = authorizeGatewayHttpRequestOrReply;
exports.isGatewayBearerHttpRequest = isGatewayBearerHttpRequest;
exports.resolveTrustedHttpOperatorScopes = resolveTrustedHttpOperatorScopes;
exports.resolveOpenAiCompatibleHttpOperatorScopes = resolveOpenAiCompatibleHttpOperatorScopes;
exports.resolveHttpSenderIsOwner = resolveHttpSenderIsOwner;
exports.resolveOpenAiCompatibleHttpSenderIsOwner = resolveOpenAiCompatibleHttpSenderIsOwner;
exports.resolveAgentIdFromHeader = resolveAgentIdFromHeader;
exports.resolveAgentIdFromModel = resolveAgentIdFromModel;
exports.resolveOpenAiCompatModelOverride = resolveOpenAiCompatModelOverride;
exports.resolveAgentIdForRequest = resolveAgentIdForRequest;
exports.resolveSessionKey = resolveSessionKey;
exports.resolveGatewayRequestContext = resolveGatewayRequestContext;
const node_crypto_1 = require("node:crypto");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const config_js_1 = require("../config/config.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const auth_js_1 = require("./auth.js");
const http_common_js_1 = require("./http-common.js");
const method_scopes_js_1 = require("./method-scopes.js");
const server_model_catalog_js_1 = require("./server-model-catalog.js");
exports.OPENCLAW_MODEL_ID = "openclaw";
exports.OPENCLAW_DEFAULT_MODEL_ID = "openclaw/default";
function getHeader(req, name) {
    const raw = req.headers[(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(name)];
    if (typeof raw === "string") {
        return raw;
    }
    if (Array.isArray(raw)) {
        return raw[0];
    }
    return undefined;
}
function getBearerToken(req) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(getHeader(req, "authorization")) ?? "";
    if (!(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw).startsWith("bearer ")) {
        return undefined;
    }
    return (0, string_coerce_js_1.normalizeOptionalString)(raw.slice(7));
}
function resolveHttpBrowserOriginPolicy(req, cfg = (0, config_js_1.loadConfig)()) {
    return {
        requestHost: getHeader(req, "host"),
        origin: getHeader(req, "origin"),
        allowedOrigins: cfg.gateway?.controlUi?.allowedOrigins,
        allowHostHeaderOriginFallback: cfg.gateway?.controlUi?.dangerouslyAllowHostHeaderOriginFallback === true,
    };
}
function usesSharedSecretHttpAuth(auth) {
    return auth?.mode === "token" || auth?.mode === "password";
}
function usesSharedSecretGatewayMethod(method) {
    return method === "token" || method === "password";
}
function shouldTrustDeclaredHttpOperatorScopes(req, authOrRequest) {
    if (authOrRequest && "trustDeclaredOperatorScopes" in authOrRequest) {
        return authOrRequest.trustDeclaredOperatorScopes;
    }
    return !isGatewayBearerHttpRequest(req, authOrRequest);
}
async function authorizeGatewayHttpRequestOrReply(params) {
    const token = getBearerToken(params.req);
    const browserOriginPolicy = resolveHttpBrowserOriginPolicy(params.req);
    const authResult = await (0, auth_js_1.authorizeHttpGatewayConnect)({
        auth: params.auth,
        connectAuth: token ? { token, password: token } : null,
        req: params.req,
        trustedProxies: params.trustedProxies,
        allowRealIpFallback: params.allowRealIpFallback,
        rateLimiter: params.rateLimiter,
        browserOriginPolicy,
    });
    if (!authResult.ok) {
        (0, http_common_js_1.sendGatewayAuthFailure)(params.res, authResult);
        return null;
    }
    return {
        authMethod: authResult.method,
        // Shared-secret bearer auth proves possession of the gateway secret, but it
        // does not prove a narrower per-request operator identity. HTTP endpoints
        // must opt in explicitly if they want to treat that shared-secret path as a
        // full trusted-operator surface.
        trustDeclaredOperatorScopes: !usesSharedSecretGatewayMethod(authResult.method),
    };
}
function isGatewayBearerHttpRequest(req, auth) {
    return usesSharedSecretHttpAuth(auth) && Boolean(getBearerToken(req));
}
function resolveTrustedHttpOperatorScopes(req, authOrRequest) {
    if (!shouldTrustDeclaredHttpOperatorScopes(req, authOrRequest)) {
        // Gateway bearer auth only proves possession of the shared secret. Do not
        // let HTTP clients self-assert operator scopes through request headers.
        return [];
    }
    const headerValue = getHeader(req, "x-openclaw-scopes");
    if (headerValue === undefined) {
        // No scope header present — trusted clients without an explicit header
        // get the default operator scopes (matching pre-#57783 behavior).
        return [...method_scopes_js_1.CLI_DEFAULT_OPERATOR_SCOPES];
    }
    const raw = headerValue.trim();
    if (!raw) {
        return [];
    }
    return raw
        .split(",")
        .map((scope) => scope.trim())
        .filter((scope) => scope.length > 0);
}
function resolveOpenAiCompatibleHttpOperatorScopes(req, requestAuth) {
    if (usesSharedSecretGatewayMethod(requestAuth.authMethod)) {
        // Shared-secret HTTP bearer auth is a documented trusted-operator surface
        // for the compat APIs and direct /tools/invoke. This is designed-as-is:
        // token/password auth proves possession of the gateway operator secret, not
        // a narrower per-request scope identity, so restore the normal defaults.
        return [...method_scopes_js_1.CLI_DEFAULT_OPERATOR_SCOPES];
    }
    return resolveTrustedHttpOperatorScopes(req, requestAuth);
}
function resolveHttpSenderIsOwner(req, authOrRequest) {
    return resolveTrustedHttpOperatorScopes(req, authOrRequest).includes(method_scopes_js_1.ADMIN_SCOPE);
}
function resolveOpenAiCompatibleHttpSenderIsOwner(req, requestAuth) {
    if (usesSharedSecretGatewayMethod(requestAuth.authMethod)) {
        // Shared-secret HTTP bearer auth also carries owner semantics on the compat
        // APIs and direct /tools/invoke. This is intentional: there is no separate
        // per-request owner primitive on that shared-secret path, so owner-only
        // tool policy follows the documented trusted-operator contract.
        return true;
    }
    return resolveHttpSenderIsOwner(req, requestAuth);
}
function resolveAgentIdFromHeader(req) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(getHeader(req, "x-openclaw-agent-id")) ||
        (0, string_coerce_js_1.normalizeOptionalString)(getHeader(req, "x-openclaw-agent")) ||
        "";
    if (!raw) {
        return undefined;
    }
    return (0, session_key_js_1.normalizeAgentId)(raw);
}
function resolveAgentIdFromModel(model, cfg = (0, config_js_1.loadConfig)()) {
    const raw = model?.trim();
    if (!raw) {
        return undefined;
    }
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (lowered === exports.OPENCLAW_MODEL_ID || lowered === exports.OPENCLAW_DEFAULT_MODEL_ID) {
        return (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    }
    const m = raw.match(/^openclaw[:/](?<agentId>[a-z0-9][a-z0-9_-]{0,63})$/i) ??
        raw.match(/^agent:(?<agentId>[a-z0-9][a-z0-9_-]{0,63})$/i);
    const agentId = m?.groups?.agentId;
    if (!agentId) {
        return undefined;
    }
    return (0, session_key_js_1.normalizeAgentId)(agentId);
}
async function resolveOpenAiCompatModelOverride(params) {
    const requestModel = params.model?.trim();
    if (requestModel && !resolveAgentIdFromModel(requestModel)) {
        return {
            errorMessage: "Invalid `model`. Use `openclaw` or `openclaw/<agentId>`.",
        };
    }
    const raw = getHeader(params.req, "x-openclaw-model")?.trim();
    if (!raw) {
        return {};
    }
    const cfg = (0, config_js_1.loadConfig)();
    const defaultModelRef = (0, model_selection_js_1.resolveDefaultModelForAgent)({ cfg, agentId: params.agentId });
    const defaultProvider = defaultModelRef.provider;
    const parsed = (0, model_selection_js_1.parseModelRef)(raw, defaultProvider);
    if (!parsed) {
        return { errorMessage: "Invalid `x-openclaw-model`." };
    }
    const catalog = await (0, server_model_catalog_js_1.loadGatewayModelCatalog)();
    const allowed = (0, model_selection_js_1.buildAllowedModelSet)({
        cfg,
        catalog,
        defaultProvider,
        agentId: params.agentId,
    });
    const normalized = (0, model_selection_js_1.modelKey)(parsed.provider, parsed.model);
    if (!allowed.allowAny && !allowed.allowedKeys.has(normalized)) {
        return {
            errorMessage: `Model '${normalized}' is not allowed for agent '${params.agentId}'.`,
        };
    }
    return { modelOverride: raw };
}
function resolveAgentIdForRequest(params) {
    const cfg = (0, config_js_1.loadConfig)();
    const fromHeader = resolveAgentIdFromHeader(params.req);
    if (fromHeader) {
        return fromHeader;
    }
    const fromModel = resolveAgentIdFromModel(params.model, cfg);
    return fromModel ?? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
}
function resolveSessionKey(params) {
    const explicit = getHeader(params.req, "x-openclaw-session-key")?.trim();
    if (explicit) {
        return explicit;
    }
    const user = params.user?.trim();
    const mainKey = user ? `${params.prefix}-user:${user}` : `${params.prefix}:${(0, node_crypto_1.randomUUID)()}`;
    return (0, session_key_js_1.buildAgentMainSessionKey)({ agentId: params.agentId, mainKey });
}
function resolveGatewayRequestContext(params) {
    const agentId = resolveAgentIdForRequest({ req: params.req, model: params.model });
    const sessionKey = resolveSessionKey({
        req: params.req,
        agentId,
        user: params.user,
        prefix: params.sessionPrefix,
    });
    const messageChannel = params.useMessageChannelHeader
        ? ((0, message_channel_js_1.normalizeMessageChannel)(getHeader(params.req, "x-openclaw-message-channel")) ??
            params.defaultMessageChannel)
        : params.defaultMessageChannel;
    return { agentId, sessionKey, messageChannel };
}
