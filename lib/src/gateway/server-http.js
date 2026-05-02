"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.runGatewayHttpRequestStages = runGatewayHttpRequestStages;
exports.createHooksRequestHandler = createHooksRequestHandler;
exports.createGatewayHttpServer = createGatewayHttpServer;
exports.attachGatewayUpgradeHandler = attachGatewayUpgradeHandler;
const node_crypto_1 = require("node:crypto");
const node_http_1 = require("node:http");
const node_https_1 = require("node:https");
const a2ui_js_1 = require("../canvas-host/a2ui.js");
const gateway_auth_bypass_js_1 = require("../channels/plugins/gateway-auth-bypass.js");
const config_js_1 = require("../config/config.js");
const external_content_js_1 = require("../security/external-content.js");
const secret_equal_js_1 = require("../security/secret-equal.js");
const assistant_identity_js_1 = require("./assistant-identity.js");
const auth_rate_limit_js_1 = require("./auth-rate-limit.js");
const auth_js_1 = require("./auth.js");
const canvas_capability_js_1 = require("./canvas-capability.js");
const hooks_mapping_js_1 = require("./hooks-mapping.js");
const hooks_js_1 = require("./hooks.js");
const http_common_js_1 = require("./http-common.js");
const http_utils_js_1 = require("./http-utils.js");
const net_js_1 = require("./net.js");
const server_constants_js_1 = require("./server-constants.js");
const http_auth_js_1 = require("./server/http-auth.js");
const plugin_route_runtime_scopes_js_1 = require("./server/plugin-route-runtime-scopes.js");
const plugins_http_js_1 = require("./server/plugins-http.js");
const HOOK_AUTH_FAILURE_LIMIT = 20;
const HOOK_AUTH_FAILURE_WINDOW_MS = 60000;
let identityAvatarModulePromise;
let controlUiModulePromise;
let embeddingsHttpModulePromise;
let modelsHttpModulePromise;
let openAiHttpModulePromise;
let openResponsesHttpModulePromise;
let sessionHistoryHttpModulePromise;
let sessionKillHttpModulePromise;
let toolsInvokeHttpModulePromise;
function getIdentityAvatarModule() {
    identityAvatarModulePromise ?? (identityAvatarModulePromise = Promise.resolve().then(() => __importStar(require("../agents/identity-avatar.js"))));
    return identityAvatarModulePromise;
}
function getControlUiModule() {
    controlUiModulePromise ?? (controlUiModulePromise = Promise.resolve().then(() => __importStar(require("./control-ui.js"))));
    return controlUiModulePromise;
}
function getEmbeddingsHttpModule() {
    embeddingsHttpModulePromise ?? (embeddingsHttpModulePromise = Promise.resolve().then(() => __importStar(require("./embeddings-http.js"))));
    return embeddingsHttpModulePromise;
}
function getModelsHttpModule() {
    modelsHttpModulePromise ?? (modelsHttpModulePromise = Promise.resolve().then(() => __importStar(require("./models-http.js"))));
    return modelsHttpModulePromise;
}
function getOpenAiHttpModule() {
    openAiHttpModulePromise ?? (openAiHttpModulePromise = Promise.resolve().then(() => __importStar(require("./openai-http.js"))));
    return openAiHttpModulePromise;
}
function getOpenResponsesHttpModule() {
    openResponsesHttpModulePromise ?? (openResponsesHttpModulePromise = Promise.resolve().then(() => __importStar(require("./openresponses-http.js"))));
    return openResponsesHttpModulePromise;
}
function getSessionHistoryHttpModule() {
    sessionHistoryHttpModulePromise ?? (sessionHistoryHttpModulePromise = Promise.resolve().then(() => __importStar(require("./sessions-history-http.js"))));
    return sessionHistoryHttpModulePromise;
}
function getSessionKillHttpModule() {
    sessionKillHttpModulePromise ?? (sessionKillHttpModulePromise = Promise.resolve().then(() => __importStar(require("./session-kill-http.js"))));
    return sessionKillHttpModulePromise;
}
function getToolsInvokeHttpModule() {
    toolsInvokeHttpModulePromise ?? (toolsInvokeHttpModulePromise = Promise.resolve().then(() => __importStar(require("./tools-invoke-http.js"))));
    return toolsInvokeHttpModulePromise;
}
function resolveMappedHookExternalContentSource(params) {
    const payloadSource = typeof params.payload.source === "string" ? params.payload.source.trim().toLowerCase() : "";
    if (params.subPath === "gmail" || payloadSource === "gmail") {
        return "gmail";
    }
    return (0, external_content_js_1.resolveHookExternalContentSource)(params.sessionKey) ?? "webhook";
}
function sendJson(res, status, body) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(body));
}
const GATEWAY_PROBE_STATUS_BY_PATH = new Map([
    ["/health", "live"],
    ["/healthz", "live"],
    ["/ready", "ready"],
    ["/readyz", "ready"],
]);
const pluginGatewayAuthBypassPathsCache = new WeakMap();
async function resolvePluginGatewayAuthBypassPaths(configSnapshot) {
    const paths = new Set();
    const configuredChannels = configSnapshot.channels;
    if (!configuredChannels || Object.keys(configuredChannels).length === 0) {
        return paths;
    }
    for (const channelId of Object.keys(configuredChannels)) {
        for (const path of (0, gateway_auth_bypass_js_1.resolveBundledChannelGatewayAuthBypassPaths)({
            channelId,
            cfg: configSnapshot,
        })) {
            paths.add(path);
        }
    }
    return paths;
}
function getCachedPluginGatewayAuthBypassPaths(configSnapshot) {
    const cached = pluginGatewayAuthBypassPathsCache.get(configSnapshot);
    if (cached) {
        return cached;
    }
    const resolved = resolvePluginGatewayAuthBypassPaths(configSnapshot).catch((error) => {
        pluginGatewayAuthBypassPathsCache.delete(configSnapshot);
        throw error;
    });
    pluginGatewayAuthBypassPathsCache.set(configSnapshot, resolved);
    return resolved;
}
function isOpenAiModelsPath(pathname) {
    return pathname === "/v1/models" || pathname.startsWith("/v1/models/");
}
function isEmbeddingsPath(pathname) {
    return pathname === "/v1/embeddings";
}
function isOpenAiChatCompletionsPath(pathname) {
    return pathname === "/v1/chat/completions";
}
function isOpenResponsesPath(pathname) {
    return pathname === "/v1/responses";
}
function isToolsInvokePath(pathname) {
    return pathname === "/tools/invoke";
}
function isSessionKillPath(pathname) {
    return /^\/sessions\/[^/]+\/kill$/.test(pathname);
}
function isSessionHistoryPath(pathname) {
    return /^\/sessions\/[^/]+\/history$/.test(pathname);
}
function isA2uiPath(pathname) {
    return pathname === a2ui_js_1.A2UI_PATH || pathname.startsWith(`${a2ui_js_1.A2UI_PATH}/`);
}
function shouldEnforceDefaultPluginGatewayAuth(pathContext) {
    return (pathContext.malformedEncoding ||
        pathContext.decodePassLimitReached ||
        (0, plugins_http_js_1.isProtectedPluginRoutePathFromContext)(pathContext));
}
async function canRevealReadinessDetails(params) {
    if ((0, auth_js_1.isLocalDirectRequest)(params.req, params.trustedProxies, params.allowRealIpFallback)) {
        return true;
    }
    if (params.resolvedAuth.mode === "none") {
        return false;
    }
    const bearerToken = (0, http_utils_js_1.getBearerToken)(params.req);
    const authResult = await (0, auth_js_1.authorizeHttpGatewayConnect)({
        auth: params.resolvedAuth,
        connectAuth: bearerToken ? { token: bearerToken, password: bearerToken } : null,
        req: params.req,
        trustedProxies: params.trustedProxies,
        allowRealIpFallback: params.allowRealIpFallback,
        browserOriginPolicy: (0, http_utils_js_1.resolveHttpBrowserOriginPolicy)(params.req),
    });
    return authResult.ok;
}
async function handleGatewayProbeRequest(req, res, requestPath, resolvedAuth, trustedProxies, allowRealIpFallback, getReadiness) {
    const status = GATEWAY_PROBE_STATUS_BY_PATH.get(requestPath);
    if (!status) {
        return false;
    }
    const method = (req.method ?? "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
        res.statusCode = 405;
        res.setHeader("Allow", "GET, HEAD");
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Method Not Allowed");
        return true;
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    let statusCode;
    let body;
    if (status === "ready" && getReadiness) {
        const includeDetails = await canRevealReadinessDetails({
            req,
            resolvedAuth,
            trustedProxies,
            allowRealIpFallback,
        });
        try {
            const result = getReadiness();
            statusCode = result.ready ? 200 : 503;
            body = JSON.stringify(includeDetails ? result : { ready: result.ready });
        }
        catch {
            statusCode = 503;
            body = JSON.stringify(includeDetails ? { ready: false, failing: ["internal"], uptimeMs: 0 } : { ready: false });
        }
    }
    else {
        statusCode = 200;
        body = JSON.stringify({ ok: true, status });
    }
    res.statusCode = statusCode;
    res.end(method === "HEAD" ? undefined : body);
    return true;
}
function writeUpgradeAuthFailure(socket, auth) {
    if (auth.rateLimited) {
        const retryAfterSeconds = auth.retryAfterMs && auth.retryAfterMs > 0 ? Math.ceil(auth.retryAfterMs / 1000) : undefined;
        socket.write([
            "HTTP/1.1 429 Too Many Requests",
            retryAfterSeconds ? `Retry-After: ${retryAfterSeconds}` : undefined,
            "Content-Type: application/json; charset=utf-8",
            "Connection: close",
            "",
            JSON.stringify({
                error: {
                    message: "Too many failed authentication attempts. Please try again later.",
                    type: "rate_limited",
                },
            }),
        ]
            .filter(Boolean)
            .join("\r\n"));
        return;
    }
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
}
async function runGatewayHttpRequestStages(stages) {
    for (const stage of stages) {
        try {
            if (await stage.run()) {
                return true;
            }
        }
        catch (err) {
            if (!stage.continueOnError) {
                throw err;
            }
            // Log and skip the failing stage so subsequent stages (control-ui,
            // gateway-probes, etc.) remain reachable. A common trigger is a
            // plugin-owned route/runtime code still failing to load an optional dependency.
            console.error(`[gateway-http] stage "${stage.name}" threw — skipping:`, err);
        }
    }
    return false;
}
function buildPluginRequestStages(params) {
    if (!params.handlePluginRequest) {
        return [];
    }
    let pluginGatewayAuthSatisfied = false;
    let pluginGatewayRequestAuth;
    let pluginRequestOperatorScopes;
    return [
        {
            name: "plugin-auth",
            run: async () => {
                const pathContext = params.pluginPathContext ?? (0, plugins_http_js_1.resolvePluginRoutePathContext)(params.requestPath);
                if (!(params.shouldEnforcePluginGatewayAuth ?? shouldEnforceDefaultPluginGatewayAuth)(pathContext)) {
                    return false;
                }
                if ((await params.getGatewayAuthBypassPaths()).has(params.requestPath)) {
                    return false;
                }
                const requestAuth = await (0, http_utils_js_1.authorizeGatewayHttpRequestOrReply)({
                    req: params.req,
                    res: params.res,
                    auth: params.resolvedAuth,
                    trustedProxies: params.trustedProxies,
                    allowRealIpFallback: params.allowRealIpFallback,
                    rateLimiter: params.rateLimiter,
                });
                if (!requestAuth) {
                    return true;
                }
                pluginGatewayAuthSatisfied = true;
                pluginGatewayRequestAuth = requestAuth;
                pluginRequestOperatorScopes = (0, plugin_route_runtime_scopes_js_1.resolvePluginRouteRuntimeOperatorScopes)(params.req, requestAuth);
                return false;
            },
        },
        {
            name: "plugin-http",
            continueOnError: true,
            run: () => {
                const pathContext = params.pluginPathContext ?? (0, plugins_http_js_1.resolvePluginRoutePathContext)(params.requestPath);
                return (params.handlePluginRequest?.(params.req, params.res, pathContext, {
                    gatewayAuthSatisfied: pluginGatewayAuthSatisfied,
                    gatewayRequestAuth: pluginGatewayRequestAuth,
                    gatewayRequestOperatorScopes: pluginRequestOperatorScopes,
                }) ?? false);
            },
        },
    ];
}
function createHooksRequestHandler(opts) {
    const { getHooksConfig, logHooks, dispatchAgentHook, dispatchWakeHook, getClientIpConfig } = opts;
    const hookReplayCache = new Map();
    const hookAuthLimiter = (0, auth_rate_limit_js_1.createAuthRateLimiter)({
        maxAttempts: HOOK_AUTH_FAILURE_LIMIT,
        windowMs: HOOK_AUTH_FAILURE_WINDOW_MS,
        lockoutMs: HOOK_AUTH_FAILURE_WINDOW_MS,
        exemptLoopback: false,
        // Handler lifetimes are tied to gateway runtime/tests; skip background timer fanout.
        pruneIntervalMs: 0,
    });
    const resolveHookClientKey = (req) => {
        const clientIpConfig = getClientIpConfig?.();
        const clientIp = (0, net_js_1.resolveRequestClientIp)(req, clientIpConfig?.trustedProxies, clientIpConfig?.allowRealIpFallback === true) ?? req.socket?.remoteAddress;
        return (0, auth_rate_limit_js_1.normalizeRateLimitClientIp)(clientIp);
    };
    const pruneHookReplayCache = (now) => {
        const cutoff = now - server_constants_js_1.DEDUPE_TTL_MS;
        for (const [key, entry] of hookReplayCache) {
            if (entry.ts < cutoff) {
                hookReplayCache.delete(key);
            }
        }
        while (hookReplayCache.size > server_constants_js_1.DEDUPE_MAX) {
            const oldestKey = hookReplayCache.keys().next().value;
            if (!oldestKey) {
                break;
            }
            hookReplayCache.delete(oldestKey);
        }
    };
    const buildHookReplayCacheKey = (params) => {
        const idem = params.idempotencyKey?.trim();
        if (!idem) {
            return undefined;
        }
        const tokenFingerprint = (0, node_crypto_1.createHash)("sha256")
            .update(params.token ?? "", "utf8")
            .digest("hex");
        const idempotencyFingerprint = (0, node_crypto_1.createHash)("sha256").update(idem, "utf8").digest("hex");
        const scopeFingerprint = (0, node_crypto_1.createHash)("sha256")
            .update(JSON.stringify({
            pathKey: params.pathKey,
            dispatchScope: params.dispatchScope,
        }), "utf8")
            .digest("hex");
        return `${tokenFingerprint}:${scopeFingerprint}:${idempotencyFingerprint}`;
    };
    const resolveCachedHookRunId = (key, now) => {
        if (!key) {
            return undefined;
        }
        pruneHookReplayCache(now);
        const cached = hookReplayCache.get(key);
        if (!cached) {
            return undefined;
        }
        hookReplayCache.delete(key);
        hookReplayCache.set(key, cached);
        return cached.runId;
    };
    const rememberHookRunId = (key, runId, now) => {
        if (!key) {
            return;
        }
        hookReplayCache.delete(key);
        hookReplayCache.set(key, { ts: now, runId });
        pruneHookReplayCache(now);
    };
    return async (req, res) => {
        const hooksConfig = getHooksConfig();
        if (!hooksConfig) {
            return false;
        }
        // Only pathname/search are used here; keep the base host fixed so bind-host
        // representation (e.g. IPv6 wildcards) cannot break request parsing.
        const url = new URL(req.url ?? "/", "http://localhost");
        const basePath = hooksConfig.basePath;
        if (url.pathname !== basePath && !url.pathname.startsWith(`${basePath}/`)) {
            return false;
        }
        if (url.searchParams.has("token")) {
            res.statusCode = 400;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end("Hook token must be provided via Authorization: Bearer <token> or X-OpenClaw-Token header (query parameters are not allowed).");
            return true;
        }
        if (req.method !== "POST") {
            res.statusCode = 405;
            res.setHeader("Allow", "POST");
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end("Method Not Allowed");
            return true;
        }
        const token = (0, hooks_js_1.extractHookToken)(req);
        const clientKey = resolveHookClientKey(req);
        if (!(0, secret_equal_js_1.safeEqualSecret)(token, hooksConfig.token)) {
            const throttle = hookAuthLimiter.check(clientKey, auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_HOOK_AUTH);
            if (!throttle.allowed) {
                const retryAfter = throttle.retryAfterMs > 0 ? Math.ceil(throttle.retryAfterMs / 1000) : 1;
                res.statusCode = 429;
                res.setHeader("Retry-After", String(retryAfter));
                res.setHeader("Content-Type", "text/plain; charset=utf-8");
                res.end("Too Many Requests");
                logHooks.warn(`hook auth throttled for ${clientKey}; retry-after=${retryAfter}s`);
                return true;
            }
            hookAuthLimiter.recordFailure(clientKey, auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_HOOK_AUTH);
            res.statusCode = 401;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end("Unauthorized");
            return true;
        }
        hookAuthLimiter.reset(clientKey, auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_HOOK_AUTH);
        const subPath = url.pathname.slice(basePath.length).replace(/^\/+/, "");
        if (!subPath) {
            res.statusCode = 404;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end("Not Found");
            return true;
        }
        const body = await (0, hooks_js_1.readJsonBody)(req, hooksConfig.maxBodyBytes);
        if (!body.ok) {
            const status = body.error === "payload too large"
                ? 413
                : body.error === "request body timeout"
                    ? 408
                    : 400;
            sendJson(res, status, { ok: false, error: body.error });
            return true;
        }
        const payload = typeof body.value === "object" && body.value !== null ? body.value : {};
        const headers = (0, hooks_js_1.normalizeHookHeaders)(req);
        const idempotencyKey = (0, hooks_js_1.resolveHookIdempotencyKey)({
            payload: payload,
            headers,
        });
        const now = Date.now();
        if (subPath === "wake") {
            const normalized = (0, hooks_js_1.normalizeWakePayload)(payload);
            if (!normalized.ok) {
                sendJson(res, 400, { ok: false, error: normalized.error });
                return true;
            }
            dispatchWakeHook(normalized.value);
            sendJson(res, 200, { ok: true, mode: normalized.value.mode });
            return true;
        }
        if (subPath === "agent") {
            const normalized = (0, hooks_js_1.normalizeAgentPayload)(payload);
            if (!normalized.ok) {
                sendJson(res, 400, { ok: false, error: normalized.error });
                return true;
            }
            if (!(0, hooks_js_1.isHookAgentAllowed)(hooksConfig, normalized.value.agentId)) {
                sendJson(res, 400, { ok: false, error: (0, hooks_js_1.getHookAgentPolicyError)() });
                return true;
            }
            const sessionKey = (0, hooks_js_1.resolveHookSessionKey)({
                hooksConfig,
                source: "request",
                sessionKey: normalized.value.sessionKey,
            });
            if (!sessionKey.ok) {
                sendJson(res, 400, { ok: false, error: sessionKey.error });
                return true;
            }
            const targetAgentId = (0, hooks_js_1.resolveHookTargetAgentId)(hooksConfig, normalized.value.agentId);
            const replayKey = buildHookReplayCacheKey({
                pathKey: "agent",
                token,
                idempotencyKey,
                dispatchScope: {
                    agentId: targetAgentId ?? null,
                    sessionKey: normalized.value.sessionKey ?? hooksConfig.sessionPolicy.defaultSessionKey ?? null,
                    message: normalized.value.message,
                    name: normalized.value.name,
                    wakeMode: normalized.value.wakeMode,
                    deliver: normalized.value.deliver,
                    channel: normalized.value.channel,
                    to: normalized.value.to ?? null,
                    model: normalized.value.model ?? null,
                    thinking: normalized.value.thinking ?? null,
                    timeoutSeconds: normalized.value.timeoutSeconds ?? null,
                },
            });
            const cachedRunId = resolveCachedHookRunId(replayKey, now);
            if (cachedRunId) {
                sendJson(res, 200, { ok: true, runId: cachedRunId });
                return true;
            }
            const normalizedDispatchSessionKey = (0, hooks_js_1.normalizeHookDispatchSessionKey)({
                sessionKey: sessionKey.value,
                targetAgentId,
            });
            const allowedPrefixes = hooksConfig.sessionPolicy.allowedSessionKeyPrefixes;
            if (allowedPrefixes &&
                !(0, hooks_js_1.isSessionKeyAllowedByPrefix)(normalizedDispatchSessionKey, allowedPrefixes)) {
                sendJson(res, 400, { ok: false, error: (0, hooks_js_1.getHookSessionKeyPrefixError)(allowedPrefixes) });
                return true;
            }
            const runId = dispatchAgentHook({
                ...normalized.value,
                idempotencyKey,
                sessionKey: normalizedDispatchSessionKey,
                agentId: targetAgentId,
                externalContentSource: "webhook",
            });
            rememberHookRunId(replayKey, runId, now);
            sendJson(res, 200, { ok: true, runId });
            return true;
        }
        if (hooksConfig.mappings.length > 0) {
            try {
                const mapped = await (0, hooks_mapping_js_1.applyHookMappings)(hooksConfig.mappings, {
                    payload: payload,
                    headers,
                    url,
                    path: subPath,
                });
                if (mapped) {
                    if (!mapped.ok) {
                        sendJson(res, 400, { ok: false, error: mapped.error });
                        return true;
                    }
                    if (mapped.action === null) {
                        res.statusCode = 204;
                        res.end();
                        return true;
                    }
                    if (mapped.action.kind === "wake") {
                        dispatchWakeHook({
                            text: mapped.action.text,
                            mode: mapped.action.mode,
                        });
                        sendJson(res, 200, { ok: true, mode: mapped.action.mode });
                        return true;
                    }
                    const channel = (0, hooks_js_1.resolveHookChannel)(mapped.action.channel);
                    if (!channel) {
                        sendJson(res, 400, { ok: false, error: (0, hooks_js_1.getHookChannelError)() });
                        return true;
                    }
                    if (!(0, hooks_js_1.isHookAgentAllowed)(hooksConfig, mapped.action.agentId)) {
                        sendJson(res, 400, { ok: false, error: (0, hooks_js_1.getHookAgentPolicyError)() });
                        return true;
                    }
                    const sessionKey = (0, hooks_js_1.resolveHookSessionKey)({
                        hooksConfig,
                        source: "mapping",
                        sessionKey: mapped.action.sessionKey,
                    });
                    if (!sessionKey.ok) {
                        sendJson(res, 400, { ok: false, error: sessionKey.error });
                        return true;
                    }
                    const targetAgentId = (0, hooks_js_1.resolveHookTargetAgentId)(hooksConfig, mapped.action.agentId);
                    const normalizedDispatchSessionKey = (0, hooks_js_1.normalizeHookDispatchSessionKey)({
                        sessionKey: sessionKey.value,
                        targetAgentId,
                    });
                    const allowedPrefixes = hooksConfig.sessionPolicy.allowedSessionKeyPrefixes;
                    if (allowedPrefixes &&
                        !(0, hooks_js_1.isSessionKeyAllowedByPrefix)(normalizedDispatchSessionKey, allowedPrefixes)) {
                        sendJson(res, 400, { ok: false, error: (0, hooks_js_1.getHookSessionKeyPrefixError)(allowedPrefixes) });
                        return true;
                    }
                    const replayKey = buildHookReplayCacheKey({
                        pathKey: subPath || "mapping",
                        token,
                        idempotencyKey,
                        dispatchScope: {
                            agentId: targetAgentId ?? null,
                            sessionKey: mapped.action.sessionKey ?? hooksConfig.sessionPolicy.defaultSessionKey ?? null,
                            message: mapped.action.message,
                            name: mapped.action.name ?? "Hook",
                            wakeMode: mapped.action.wakeMode,
                            deliver: (0, hooks_js_1.resolveHookDeliver)(mapped.action.deliver),
                            channel,
                            to: mapped.action.to ?? null,
                            model: mapped.action.model ?? null,
                            thinking: mapped.action.thinking ?? null,
                            timeoutSeconds: mapped.action.timeoutSeconds ?? null,
                        },
                    });
                    const cachedRunId = resolveCachedHookRunId(replayKey, now);
                    if (cachedRunId) {
                        sendJson(res, 200, { ok: true, runId: cachedRunId });
                        return true;
                    }
                    const runId = dispatchAgentHook({
                        message: mapped.action.message,
                        name: mapped.action.name ?? "Hook",
                        idempotencyKey,
                        agentId: targetAgentId,
                        wakeMode: mapped.action.wakeMode,
                        sessionKey: normalizedDispatchSessionKey,
                        deliver: (0, hooks_js_1.resolveHookDeliver)(mapped.action.deliver),
                        channel,
                        to: mapped.action.to,
                        model: mapped.action.model,
                        thinking: mapped.action.thinking,
                        timeoutSeconds: mapped.action.timeoutSeconds,
                        allowUnsafeExternalContent: mapped.action.allowUnsafeExternalContent,
                        externalContentSource: resolveMappedHookExternalContentSource({
                            subPath,
                            payload: payload,
                            sessionKey: sessionKey.value,
                        }),
                    });
                    rememberHookRunId(replayKey, runId, now);
                    sendJson(res, 200, { ok: true, runId });
                    return true;
                }
            }
            catch (err) {
                logHooks.warn(`hook mapping failed: ${String(err)}`);
                sendJson(res, 500, { ok: false, error: "hook mapping failed" });
                return true;
            }
        }
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Not Found");
        return true;
    };
}
function createGatewayHttpServer(opts) {
    const { canvasHost, clients, controlUiEnabled, controlUiBasePath, controlUiRoot, openAiChatCompletionsEnabled, openAiChatCompletionsConfig, openResponsesEnabled, openResponsesConfig, strictTransportSecurityHeader, handleHooksRequest, handlePluginRequest, shouldEnforcePluginGatewayAuth, resolvedAuth, rateLimiter, getReadiness, } = opts;
    const getResolvedAuth = opts.getResolvedAuth ?? (() => resolvedAuth);
    const openAiCompatEnabled = openAiChatCompletionsEnabled || openResponsesEnabled;
    const httpServer = opts.tlsOptions
        ? (0, node_https_1.createServer)(opts.tlsOptions, (req, res) => {
            void handleRequest(req, res);
        })
        : (0, node_http_1.createServer)((req, res) => {
            void handleRequest(req, res);
        });
    async function handleRequest(req, res) {
        (0, http_common_js_1.setDefaultSecurityHeaders)(res, {
            strictTransportSecurity: strictTransportSecurityHeader,
        });
        // Don't interfere with WebSocket upgrades; ws handles the 'upgrade' event.
        if ((req.headers.upgrade ?? "").toLowerCase() === "websocket") {
            return;
        }
        try {
            const configSnapshot = (0, config_js_1.loadConfig)();
            const trustedProxies = configSnapshot.gateway?.trustedProxies ?? [];
            const allowRealIpFallback = configSnapshot.gateway?.allowRealIpFallback === true;
            const scopedCanvas = (0, canvas_capability_js_1.normalizeCanvasScopedUrl)(req.url ?? "/");
            if (scopedCanvas.malformedScopedPath) {
                (0, http_common_js_1.sendGatewayAuthFailure)(res, { ok: false, reason: "unauthorized" });
                return;
            }
            if (scopedCanvas.rewrittenUrl) {
                req.url = scopedCanvas.rewrittenUrl;
            }
            const requestPath = new URL(req.url ?? "/", "http://localhost").pathname;
            const pluginPathContext = handlePluginRequest
                ? (0, plugins_http_js_1.resolvePluginRoutePathContext)(requestPath)
                : null;
            const resolvedAuth = getResolvedAuth();
            const requestStages = [
                {
                    name: "hooks",
                    run: () => handleHooksRequest(req, res),
                },
            ];
            if (openAiCompatEnabled && isOpenAiModelsPath(requestPath)) {
                requestStages.push({
                    name: "models",
                    run: async () => (await getModelsHttpModule()).handleOpenAiModelsHttpRequest(req, res, {
                        auth: resolvedAuth,
                        trustedProxies,
                        allowRealIpFallback,
                        rateLimiter,
                    }),
                });
            }
            if (openAiCompatEnabled && isEmbeddingsPath(requestPath)) {
                requestStages.push({
                    name: "embeddings",
                    run: async () => (await getEmbeddingsHttpModule()).handleOpenAiEmbeddingsHttpRequest(req, res, {
                        auth: resolvedAuth,
                        trustedProxies,
                        allowRealIpFallback,
                        rateLimiter,
                    }),
                });
            }
            if (isToolsInvokePath(requestPath)) {
                requestStages.push({
                    name: "tools-invoke",
                    run: async () => (await getToolsInvokeHttpModule()).handleToolsInvokeHttpRequest(req, res, {
                        auth: resolvedAuth,
                        trustedProxies,
                        allowRealIpFallback,
                        rateLimiter,
                    }),
                });
            }
            if (isSessionKillPath(requestPath)) {
                requestStages.push({
                    name: "sessions-kill",
                    run: async () => (await getSessionKillHttpModule()).handleSessionKillHttpRequest(req, res, {
                        auth: resolvedAuth,
                        trustedProxies,
                        allowRealIpFallback,
                        rateLimiter,
                    }),
                });
            }
            if (isSessionHistoryPath(requestPath)) {
                requestStages.push({
                    name: "sessions-history",
                    run: async () => (await getSessionHistoryHttpModule()).handleSessionHistoryHttpRequest(req, res, {
                        auth: resolvedAuth,
                        trustedProxies,
                        allowRealIpFallback,
                        rateLimiter,
                    }),
                });
            }
            if (openResponsesEnabled && isOpenResponsesPath(requestPath)) {
                requestStages.push({
                    name: "openresponses",
                    run: async () => (await getOpenResponsesHttpModule()).handleOpenResponsesHttpRequest(req, res, {
                        auth: resolvedAuth,
                        config: openResponsesConfig,
                        trustedProxies,
                        allowRealIpFallback,
                        rateLimiter,
                    }),
                });
            }
            if (openAiChatCompletionsEnabled && isOpenAiChatCompletionsPath(requestPath)) {
                requestStages.push({
                    name: "openai",
                    run: async () => (await getOpenAiHttpModule()).handleOpenAiHttpRequest(req, res, {
                        auth: resolvedAuth,
                        config: openAiChatCompletionsConfig,
                        trustedProxies,
                        allowRealIpFallback,
                        rateLimiter,
                    }),
                });
            }
            if (canvasHost) {
                requestStages.push({
                    name: "canvas-auth",
                    run: async () => {
                        if (!(0, http_auth_js_1.isCanvasPath)(requestPath)) {
                            return false;
                        }
                        const ok = await (0, http_auth_js_1.authorizeCanvasRequest)({
                            req,
                            auth: resolvedAuth,
                            trustedProxies,
                            allowRealIpFallback,
                            clients,
                            canvasCapability: scopedCanvas.capability,
                            malformedScopedPath: scopedCanvas.malformedScopedPath,
                            rateLimiter,
                        });
                        if (!ok.ok) {
                            (0, http_common_js_1.sendGatewayAuthFailure)(res, ok);
                            return true;
                        }
                        return false;
                    },
                });
                requestStages.push({
                    name: "a2ui",
                    run: () => (isA2uiPath(requestPath) ? (0, a2ui_js_1.handleA2uiHttpRequest)(req, res) : false),
                });
                requestStages.push({
                    name: "canvas-http",
                    run: () => canvasHost.handleHttpRequest(req, res),
                });
            }
            // Plugin routes run before the Control UI SPA catch-all so explicitly
            // registered plugin endpoints stay reachable. Core built-in gateway
            // routes above still keep precedence on overlapping paths.
            requestStages.push(...buildPluginRequestStages({
                req,
                res,
                requestPath,
                getGatewayAuthBypassPaths: () => getCachedPluginGatewayAuthBypassPaths(configSnapshot),
                pluginPathContext,
                handlePluginRequest,
                shouldEnforcePluginGatewayAuth,
                resolvedAuth,
                trustedProxies,
                allowRealIpFallback,
                rateLimiter,
            }));
            if (controlUiEnabled) {
                requestStages.push({
                    name: "control-ui-assistant-media",
                    run: async () => (await getControlUiModule()).handleControlUiAssistantMediaRequest(req, res, {
                        basePath: controlUiBasePath,
                        config: configSnapshot,
                        agentId: (0, assistant_identity_js_1.resolveAssistantIdentity)({ cfg: configSnapshot }).agentId,
                        auth: resolvedAuth,
                        trustedProxies,
                        allowRealIpFallback,
                        rateLimiter,
                    }),
                });
                requestStages.push({
                    name: "control-ui-avatar",
                    run: async () => {
                        const { handleControlUiAvatarRequest } = await getControlUiModule();
                        const { resolveAgentAvatar } = await getIdentityAvatarModule();
                        return handleControlUiAvatarRequest(req, res, {
                            basePath: controlUiBasePath,
                            resolveAvatar: (agentId) => resolveAgentAvatar(configSnapshot, agentId, { includeUiOverride: true }),
                        });
                    },
                });
                requestStages.push({
                    name: "control-ui-http",
                    run: async () => (await getControlUiModule()).handleControlUiHttpRequest(req, res, {
                        basePath: controlUiBasePath,
                        config: configSnapshot,
                        agentId: (0, assistant_identity_js_1.resolveAssistantIdentity)({ cfg: configSnapshot }).agentId,
                        root: controlUiRoot,
                    }),
                });
            }
            requestStages.push({
                name: "gateway-probes",
                run: () => handleGatewayProbeRequest(req, res, requestPath, resolvedAuth, trustedProxies, allowRealIpFallback, getReadiness),
            });
            if (await runGatewayHttpRequestStages(requestStages)) {
                return;
            }
            res.statusCode = 404;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end("Not Found");
        }
        catch (err) {
            console.error("[gateway-http] unhandled error in request handler:", err);
            res.statusCode = 500;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end("Internal Server Error");
        }
    }
    return httpServer;
}
function attachGatewayUpgradeHandler(opts) {
    const { httpServer, wss, canvasHost, clients, preauthConnectionBudget, resolvedAuth, rateLimiter, } = opts;
    const getResolvedAuth = opts.getResolvedAuth ?? (() => resolvedAuth);
    httpServer.on("upgrade", (req, socket, head) => {
        void (async () => {
            const configSnapshot = (0, config_js_1.loadConfig)();
            const trustedProxies = configSnapshot.gateway?.trustedProxies ?? [];
            const allowRealIpFallback = configSnapshot.gateway?.allowRealIpFallback === true;
            const scopedCanvas = (0, canvas_capability_js_1.normalizeCanvasScopedUrl)(req.url ?? "/");
            if (scopedCanvas.malformedScopedPath) {
                writeUpgradeAuthFailure(socket, { ok: false, reason: "unauthorized" });
                socket.destroy();
                return;
            }
            if (scopedCanvas.rewrittenUrl) {
                req.url = scopedCanvas.rewrittenUrl;
            }
            const resolvedAuth = getResolvedAuth();
            if (canvasHost) {
                const url = new URL(req.url ?? "/", "http://localhost");
                if (url.pathname === a2ui_js_1.CANVAS_WS_PATH) {
                    const ok = await (0, http_auth_js_1.authorizeCanvasRequest)({
                        req,
                        auth: resolvedAuth,
                        trustedProxies,
                        allowRealIpFallback,
                        clients,
                        canvasCapability: scopedCanvas.capability,
                        malformedScopedPath: scopedCanvas.malformedScopedPath,
                        rateLimiter,
                    });
                    if (!ok.ok) {
                        writeUpgradeAuthFailure(socket, ok);
                        socket.destroy();
                        return;
                    }
                }
                if (canvasHost.handleUpgrade(req, socket, head)) {
                    return;
                }
            }
            const preauthBudgetKey = (0, net_js_1.resolveRequestClientIp)(req, trustedProxies, allowRealIpFallback);
            if (wss.listenerCount("connection") === 0) {
                const responseBody = "Gateway websocket handlers unavailable";
                socket.write("HTTP/1.1 503 Service Unavailable\r\n" +
                    "Connection: close\r\n" +
                    "Content-Type: text/plain; charset=utf-8\r\n" +
                    `Content-Length: ${Buffer.byteLength(responseBody, "utf8")}\r\n` +
                    "\r\n" +
                    responseBody);
                socket.destroy();
                return;
            }
            if (!preauthConnectionBudget.acquire(preauthBudgetKey)) {
                const responseBody = "Too many unauthenticated sockets";
                socket.write("HTTP/1.1 503 Service Unavailable\r\n" +
                    "Connection: close\r\n" +
                    "Content-Type: text/plain; charset=utf-8\r\n" +
                    `Content-Length: ${Buffer.byteLength(responseBody, "utf8")}\r\n` +
                    "\r\n" +
                    responseBody);
                socket.destroy();
                return;
            }
            let budgetTransferred = false;
            const releaseUpgradeBudget = () => {
                if (budgetTransferred) {
                    return;
                }
                budgetTransferred = true;
                preauthConnectionBudget.release(preauthBudgetKey);
            };
            socket.once("close", releaseUpgradeBudget);
            try {
                wss.handleUpgrade(req, socket, head, (ws) => {
                    ws.__openclawPreauthBudgetKey = preauthBudgetKey;
                    wss.emit("connection", ws, req);
                    const budgetClaimed = Boolean(ws.__openclawPreauthBudgetClaimed);
                    if (budgetClaimed) {
                        budgetTransferred = true;
                        socket.off("close", releaseUpgradeBudget);
                    }
                });
            }
            catch {
                socket.off("close", releaseUpgradeBudget);
                releaseUpgradeBudget();
                throw new Error("gateway websocket upgrade failed");
            }
        })().catch(() => {
            socket.destroy();
        });
    });
}
