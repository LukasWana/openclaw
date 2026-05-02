"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loginOpenAICodexOAuth = loginOpenAICodexOAuth;
const oauth_1 = require("@mariozechner/pi-ai/oauth");
const undici_global_dispatcher_js_1 = require("../infra/net/undici-global-dispatcher.js");
const provider_oauth_flow_js_1 = require("./provider-oauth-flow.js");
const provider_openai_codex_oauth_tls_js_1 = require("./provider-openai-codex-oauth-tls.js");
const manualInputPromptMessage = "Paste the authorization code (or full redirect URL):";
const openAICodexOAuthOriginator = "openclaw";
async function loginOpenAICodexOAuth(params) {
    const { prompter, runtime, isRemote, openUrl, localBrowserMessage } = params;
    (0, undici_global_dispatcher_js_1.ensureGlobalUndiciEnvProxyDispatcher)();
    const preflight = await (0, provider_openai_codex_oauth_tls_js_1.runOpenAIOAuthTlsPreflight)();
    if (!preflight.ok && preflight.kind === "tls-cert") {
        const hint = (0, provider_openai_codex_oauth_tls_js_1.formatOpenAIOAuthTlsPreflightFix)(preflight);
        runtime.log(hint);
        await prompter.note(hint, "OAuth prerequisites");
    }
    await prompter.note(isRemote
        ? [
            "You are running in a remote/VPS environment.",
            "A URL will be shown for you to open in your LOCAL browser.",
            "After signing in, paste the redirect URL back here.",
        ].join("\n")
        : [
            "Browser will open for OpenAI authentication.",
            "If the callback doesn't auto-complete, paste the redirect URL.",
            "OpenAI OAuth uses localhost:1455 for the callback.",
        ].join("\n"), "OpenAI Codex OAuth");
    const spin = prompter.progress("Starting OAuth flow…");
    try {
        const { onAuth: baseOnAuth, onPrompt } = (0, provider_oauth_flow_js_1.createVpsAwareOAuthHandlers)({
            isRemote,
            prompter,
            runtime,
            spin,
            openUrl,
            localBrowserMessage: localBrowserMessage ?? "Complete sign-in in browser…",
            manualPromptMessage: manualInputPromptMessage,
        });
        const creds = await (0, oauth_1.loginOpenAICodex)({
            onAuth: baseOnAuth,
            onPrompt,
            originator: openAICodexOAuthOriginator,
            onManualCodeInput: isRemote
                ? async () => await onPrompt({
                    message: manualInputPromptMessage,
                })
                : undefined,
            onProgress: (msg) => spin.update(msg),
        });
        spin.stop("OpenAI OAuth complete");
        return creds ?? null;
    }
    catch (err) {
        spin.stop("OpenAI OAuth failed");
        runtime.error(String(err));
        await prompter.note("Trouble with OAuth? See https://docs.openclaw.ai/start/faq", "OAuth help");
        throw err;
    }
}
