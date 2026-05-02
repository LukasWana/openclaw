"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dashboardCommand = dashboardCommand;
const config_js_1 = require("../config/config.js");
const auth_token_resolution_js_1 = require("../gateway/auth-token-resolution.js");
const clipboard_js_1 = require("../infra/clipboard.js");
const runtime_js_1 = require("../runtime.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
async function dashboardCommand(runtime = runtime_js_1.defaultRuntime, options = {}) {
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    const cfg = snapshot.valid ? (snapshot.sourceConfig ?? snapshot.config) : {};
    const port = (0, config_js_1.resolveGatewayPort)(cfg);
    const bind = cfg.gateway?.bind ?? "loopback";
    const basePath = cfg.gateway?.controlUi?.basePath;
    const customBindHost = cfg.gateway?.customBindHost;
    const resolvedToken = await (0, auth_token_resolution_js_1.resolveGatewayAuthToken)({
        cfg,
        env: process.env,
        envFallback: "always",
    });
    const token = resolvedToken.token ?? "";
    // LAN URLs fail secure-context checks in browsers.
    // Coerce only lan->loopback and preserve other bind modes.
    const links = (0, onboard_helpers_js_1.resolveControlUiLinks)({
        port,
        bind: bind === "lan" ? "loopback" : bind,
        customBindHost,
        basePath,
    });
    // Avoid embedding externally managed SecretRef tokens in terminal/clipboard/browser args.
    const includeTokenInUrl = token.length > 0 && !resolvedToken.secretRefConfigured;
    // Prefer URL fragment to avoid leaking auth tokens via query params.
    const dashboardUrl = includeTokenInUrl
        ? `${links.httpUrl}#token=${encodeURIComponent(token)}`
        : links.httpUrl;
    runtime.log(`Dashboard URL: ${dashboardUrl}`);
    if (resolvedToken.secretRefConfigured && token) {
        runtime.log("Token auto-auth is disabled for SecretRef-managed gateway.auth.token; use your external token source if prompted.");
    }
    if (resolvedToken.unresolvedRefReason) {
        runtime.log(`Token auto-auth unavailable: ${resolvedToken.unresolvedRefReason}`);
        runtime.log("Set OPENCLAW_GATEWAY_TOKEN in this shell or resolve your secret provider, then rerun `openclaw dashboard`.");
    }
    const copied = await (0, clipboard_js_1.copyToClipboard)(dashboardUrl).catch(() => false);
    runtime.log(copied ? "Copied to clipboard." : "Copy to clipboard unavailable.");
    let opened = false;
    let hint;
    if (!options.noOpen) {
        const browserSupport = await (0, onboard_helpers_js_1.detectBrowserOpenSupport)();
        if (browserSupport.ok) {
            opened = await (0, onboard_helpers_js_1.openUrl)(dashboardUrl);
        }
        if (!opened) {
            hint = (0, onboard_helpers_js_1.formatControlUiSshHint)({
                port,
                basePath,
                token: includeTokenInUrl ? token || undefined : undefined,
            });
        }
    }
    else {
        hint = "Browser launch disabled (--no-open). Use the URL above.";
    }
    if (opened) {
        runtime.log("Opened in your browser. Keep that tab to control OpenClaw.");
    }
    else if (hint) {
        runtime.log(hint);
    }
}
