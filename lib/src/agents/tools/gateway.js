"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_GATEWAY_URL = void 0;
exports.readGatewayCallOptions = readGatewayCallOptions;
exports.resolveGatewayOptions = resolveGatewayOptions;
exports.callGatewayTool = callGatewayTool;
const config_js_1 = require("../../config/config.js");
const call_js_1 = require("../../gateway/call.js");
const credentials_js_1 = require("../../gateway/credentials.js");
const method_scopes_js_1 = require("../../gateway/method-scopes.js");
const client_info_js_1 = require("../../gateway/protocol/client-info.js");
const errors_js_1 = require("../../infra/errors.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const common_js_1 = require("./common.js");
exports.DEFAULT_GATEWAY_URL = "ws://127.0.0.1:18789";
function readGatewayCallOptions(params) {
    return {
        gatewayUrl: (0, common_js_1.readStringParam)(params, "gatewayUrl", { trim: false }),
        gatewayToken: (0, common_js_1.readStringParam)(params, "gatewayToken", { trim: false }),
        timeoutMs: typeof params.timeoutMs === "number" ? params.timeoutMs : undefined,
    };
}
function canonicalizeToolGatewayWsUrl(raw) {
    const input = raw.trim();
    let url;
    try {
        url = new URL(input);
    }
    catch (error) {
        const message = (0, errors_js_1.formatErrorMessage)(error);
        throw new Error(`invalid gatewayUrl: ${input} (${message})`, { cause: error });
    }
    if (url.protocol !== "ws:" && url.protocol !== "wss:") {
        throw new Error(`invalid gatewayUrl protocol: ${url.protocol} (expected ws:// or wss://)`);
    }
    if (url.username || url.password) {
        throw new Error("invalid gatewayUrl: credentials are not allowed");
    }
    if (url.search || url.hash) {
        throw new Error("invalid gatewayUrl: query/hash not allowed");
    }
    // Agents/tools expect the gateway websocket on the origin, not arbitrary paths.
    if (url.pathname && url.pathname !== "/") {
        throw new Error("invalid gatewayUrl: path not allowed");
    }
    const origin = url.origin;
    // Key: protocol + host only, lowercased. (host includes IPv6 brackets + port when present)
    const key = `${url.protocol}//${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(url.host)}`;
    return { origin, key };
}
function validateGatewayUrlOverrideForAgentTools(params) {
    const { cfg } = params;
    const port = (0, config_js_1.resolveGatewayPort)(cfg);
    const localAllowed = new Set([
        `ws://127.0.0.1:${port}`,
        `wss://127.0.0.1:${port}`,
        `ws://localhost:${port}`,
        `wss://localhost:${port}`,
        `ws://[::1]:${port}`,
        `wss://[::1]:${port}`,
    ]);
    let remoteKey;
    const remoteUrl = (0, string_coerce_js_1.normalizeOptionalString)(cfg.gateway?.remote?.url) ?? "";
    if (remoteUrl) {
        try {
            const remote = canonicalizeToolGatewayWsUrl(remoteUrl);
            remoteKey = remote.key;
        }
        catch {
            // ignore: misconfigured remote url; tools should fall back to default resolution.
        }
    }
    const parsed = canonicalizeToolGatewayWsUrl(params.urlOverride);
    if (localAllowed.has(parsed.key)) {
        return { url: parsed.origin, target: "local" };
    }
    if (remoteKey && parsed.key === remoteKey) {
        return { url: parsed.origin, target: "remote" };
    }
    throw new Error([
        "gatewayUrl override rejected.",
        `Allowed: ws(s) loopback on port ${port} (127.0.0.1/localhost/[::1])`,
        "Or: configure gateway.remote.url and omit gatewayUrl to use the configured remote gateway.",
    ].join(" "));
}
function resolveGatewayOverrideToken(params) {
    if (params.explicitToken) {
        return params.explicitToken;
    }
    return (0, credentials_js_1.resolveGatewayCredentialsFromConfig)({
        cfg: params.cfg,
        env: process.env,
        modeOverride: params.target,
        remoteTokenFallback: params.target === "remote" ? "remote-only" : "remote-env-local",
        remotePasswordFallback: params.target === "remote" ? "remote-only" : "remote-env-local",
    }).token;
}
function resolveGatewayOptions(opts) {
    const cfg = (0, config_js_1.loadConfig)();
    const validatedOverride = (0, credentials_js_1.trimToUndefined)(opts?.gatewayUrl) !== undefined
        ? validateGatewayUrlOverrideForAgentTools({
            cfg,
            urlOverride: String(opts?.gatewayUrl),
        })
        : undefined;
    const explicitToken = (0, credentials_js_1.trimToUndefined)(opts?.gatewayToken);
    const token = validatedOverride
        ? resolveGatewayOverrideToken({
            cfg,
            target: validatedOverride.target,
            explicitToken,
        })
        : explicitToken;
    const timeoutMs = typeof opts?.timeoutMs === "number" && Number.isFinite(opts.timeoutMs)
        ? Math.max(1, Math.floor(opts.timeoutMs))
        : 30000;
    return { url: validatedOverride?.url, token, timeoutMs };
}
async function callGatewayTool(method, opts, params, extra) {
    const gateway = resolveGatewayOptions(opts);
    const scopes = Array.isArray(extra?.scopes)
        ? extra.scopes
        : (0, method_scopes_js_1.resolveLeastPrivilegeOperatorScopesForMethod)(method);
    return await (0, call_js_1.callGateway)({
        url: gateway.url,
        token: gateway.token,
        method,
        params,
        timeoutMs: gateway.timeoutMs,
        expectFinal: extra?.expectFinal,
        clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.GATEWAY_CLIENT,
        clientDisplayName: "agent",
        mode: client_info_js_1.GATEWAY_CLIENT_MODES.BACKEND,
        scopes,
    });
}
