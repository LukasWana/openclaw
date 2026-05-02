"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loginChutes = loginChutes;
const node_crypto_1 = require("node:crypto");
const node_http_1 = require("node:http");
const chutes_oauth_js_1 = require("../agents/chutes-oauth.js");
const net_js_1 = require("../gateway/net.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function parseManualOAuthInput(input, expectedState) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(input ?? "") ?? "";
    if (!trimmed) {
        throw new Error("Missing OAuth redirect URL or authorization code.");
    }
    // Support pasting either:
    // - Full redirect URL (preferred; validates state)
    // - Raw authorization code (legacy/manual copy flows)
    const looksLikeRedirect = /^https?:\/\//i.test(trimmed) || trimmed.includes("://") || trimmed.includes("?");
    if (!looksLikeRedirect) {
        return { code: trimmed, state: expectedState };
    }
    const parsed = (0, chutes_oauth_js_1.parseOAuthCallbackInput)(trimmed, expectedState);
    if ("error" in parsed) {
        throw new Error(parsed.error);
    }
    if (parsed.state !== expectedState) {
        throw new Error("Invalid OAuth state");
    }
    return parsed;
}
function buildAuthorizeUrl(params) {
    const qs = new URLSearchParams({
        client_id: params.clientId,
        redirect_uri: params.redirectUri,
        response_type: "code",
        scope: params.scopes.join(" "),
        state: params.state,
        code_challenge: params.challenge,
        code_challenge_method: "S256",
    });
    return `${chutes_oauth_js_1.CHUTES_AUTHORIZE_ENDPOINT}?${qs.toString()}`;
}
async function waitForLocalCallback(params) {
    const redirectUrl = new URL(params.redirectUri);
    if (redirectUrl.protocol !== "http:") {
        throw new Error(`Chutes OAuth redirect URI must be http:// (got ${params.redirectUri})`);
    }
    const hostname = redirectUrl.hostname || "127.0.0.1";
    if (!(0, net_js_1.isLoopbackHost)(hostname)) {
        throw new Error(`Chutes OAuth redirect hostname must be loopback (got ${hostname}). Use http://127.0.0.1:<port>/...`);
    }
    const port = redirectUrl.port ? Number.parseInt(redirectUrl.port, 10) : 80;
    const expectedPath = redirectUrl.pathname || "/";
    return await new Promise((resolve, reject) => {
        let timeout = null;
        const server = (0, node_http_1.createServer)((req, res) => {
            try {
                const requestUrl = new URL(req.url ?? "/", redirectUrl.origin);
                if (requestUrl.pathname !== expectedPath) {
                    res.statusCode = 404;
                    res.setHeader("Content-Type", "text/plain; charset=utf-8");
                    res.end("Not found");
                    return;
                }
                const code = requestUrl.searchParams.get("code")?.trim();
                const state = requestUrl.searchParams.get("state")?.trim();
                if (!code) {
                    res.statusCode = 400;
                    res.setHeader("Content-Type", "text/plain; charset=utf-8");
                    res.end("Missing code");
                    return;
                }
                if (!state || state !== params.expectedState) {
                    res.statusCode = 400;
                    res.setHeader("Content-Type", "text/plain; charset=utf-8");
                    res.end("Invalid state");
                    return;
                }
                res.statusCode = 200;
                res.setHeader("Content-Type", "text/html; charset=utf-8");
                res.end([
                    "<!doctype html>",
                    "<html><head><meta charset='utf-8' /></head>",
                    "<body><h2>Chutes OAuth complete</h2>",
                    "<p>You can close this window and return to OpenClaw.</p></body></html>",
                ].join(""));
                if (timeout) {
                    clearTimeout(timeout);
                }
                server.close();
                resolve({ code, state });
            }
            catch (err) {
                if (timeout) {
                    clearTimeout(timeout);
                }
                server.close();
                reject(err);
            }
        });
        server.once("error", (err) => {
            if (timeout) {
                clearTimeout(timeout);
            }
            server.close();
            reject(err);
        });
        server.listen(port, hostname, () => {
            params.onProgress?.(`Waiting for OAuth callback on ${redirectUrl.origin}${expectedPath}…`);
        });
        timeout = setTimeout(() => {
            try {
                server.close();
            }
            catch { }
            reject(new Error("OAuth callback timeout"));
        }, params.timeoutMs);
    });
}
async function loginChutes(params) {
    const createPkce = params.createPkce ?? chutes_oauth_js_1.generateChutesPkce;
    const createState = params.createState ?? (() => (0, node_crypto_1.randomBytes)(16).toString("hex"));
    const { verifier, challenge } = createPkce();
    const state = createState();
    const timeoutMs = params.timeoutMs ?? 3 * 60 * 1000;
    const url = buildAuthorizeUrl({
        clientId: params.app.clientId,
        redirectUri: params.app.redirectUri,
        scopes: params.app.scopes,
        state,
        challenge,
    });
    let codeAndState;
    if (params.manual) {
        await params.onAuth({ url });
        params.onProgress?.("Waiting for redirect URL…");
        const input = await params.onPrompt({
            message: "Paste the redirect URL (or authorization code)",
            placeholder: `${params.app.redirectUri}?code=...&state=...`,
        });
        codeAndState = parseManualOAuthInput(input, state);
    }
    else {
        const callback = waitForLocalCallback({
            redirectUri: params.app.redirectUri,
            expectedState: state,
            timeoutMs,
            onProgress: params.onProgress,
        }).catch(async () => {
            params.onProgress?.("OAuth callback not detected; paste redirect URL…");
            const input = await params.onPrompt({
                message: "Paste the redirect URL (or authorization code)",
                placeholder: `${params.app.redirectUri}?code=...&state=...`,
            });
            return parseManualOAuthInput(input, state);
        });
        await params.onAuth({ url });
        codeAndState = await callback;
    }
    params.onProgress?.("Exchanging code for tokens…");
    return await (0, chutes_oauth_js_1.exchangeChutesCodeForTokens)({
        app: params.app,
        code: codeAndState.code,
        codeVerifier: verifier,
        fetchFn: params.fetchFn,
    });
}
