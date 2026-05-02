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
exports.registerQrCli = registerQrCli;
const config_js_1 = require("../config/config.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const credentials_js_1 = require("../gateway/credentials.js");
const resolve_configured_secret_input_string_js_1 = require("../gateway/resolve-configured-secret-input-string.js");
const setup_code_js_1 = require("../pairing/setup-code.js");
const exec_js_1 = require("../process/exec.js");
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const command_secret_gateway_js_1 = require("./command-secret-gateway.js");
const command_secret_targets_js_1 = require("./command-secret-targets.js");
async function loadQrTerminal() {
    const mod = await Promise.resolve().then(() => __importStar(require("qrcode-terminal")));
    return mod.default ?? mod;
}
async function renderQrAscii(data) {
    const qrcode = await loadQrTerminal();
    return new Promise((resolve) => {
        qrcode.generate(data, { small: true }, (output) => {
            resolve(output);
        });
    });
}
function readDevicePairPublicUrlFromConfig(cfg) {
    const value = cfg.plugins?.entries?.["device-pair"]?.config?.["publicUrl"];
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
function shouldResolveLocalGatewayPasswordSecret(cfg, env) {
    if ((0, credentials_js_1.trimToUndefined)(env.OPENCLAW_GATEWAY_PASSWORD)) {
        return false;
    }
    const authMode = cfg.gateway?.auth?.mode;
    if (authMode === "password") {
        return true;
    }
    if (authMode === "token" || authMode === "none" || authMode === "trusted-proxy") {
        return false;
    }
    const envToken = (0, credentials_js_1.trimToUndefined)(env.OPENCLAW_GATEWAY_TOKEN);
    const configTokenConfigured = (0, types_secrets_js_1.hasConfiguredSecretInput)(cfg.gateway?.auth?.token, cfg.secrets?.defaults);
    return !envToken && !configTokenConfigured;
}
async function resolveLocalGatewayPasswordSecretIfNeeded(cfg) {
    const resolvedPassword = await (0, resolve_configured_secret_input_string_js_1.resolveRequiredConfiguredSecretRefInputString)({
        config: cfg,
        env: process.env,
        value: cfg.gateway?.auth?.password,
        path: "gateway.auth.password",
    });
    if (!resolvedPassword) {
        return;
    }
    if (!cfg.gateway?.auth) {
        return;
    }
    cfg.gateway.auth.password = resolvedPassword;
}
function emitQrSecretResolveDiagnostics(diagnostics, opts) {
    if (diagnostics.length === 0) {
        return;
    }
    const toStderr = opts.json === true || opts.setupCodeOnly === true;
    for (const entry of diagnostics) {
        const message = theme_js_1.theme.warn(`[secrets] ${entry}`);
        if (toStderr) {
            runtime_js_1.defaultRuntime.error(message);
        }
        else {
            runtime_js_1.defaultRuntime.log(message);
        }
    }
}
function registerQrCli(program) {
    program
        .command("qr")
        .description("Generate a mobile pairing QR code and setup code")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/qr", "docs.openclaw.ai/cli/qr")}\n`)
        .option("--remote", "Use gateway.remote.url and gateway.remote token/password (ignores device-pair publicUrl)", false)
        .option("--url <url>", "Override gateway URL used in the setup payload")
        .option("--public-url <url>", "Override gateway public URL used in the setup payload")
        .option("--token <token>", "Override gateway token for setup payload")
        .option("--password <password>", "Override gateway password for setup payload")
        .option("--setup-code-only", "Print only the setup code", false)
        .option("--no-ascii", "Skip ASCII QR rendering")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        try {
            if (opts.token && opts.password) {
                throw new Error("Use either --token or --password, not both.");
            }
            const token = (0, credentials_js_1.trimToUndefined)(opts.token) ?? "";
            const password = (0, credentials_js_1.trimToUndefined)(opts.password) ?? "";
            const wantsRemote = opts.remote === true;
            const loadedRaw = (0, config_js_1.loadConfig)();
            if (wantsRemote && !opts.url && !opts.publicUrl) {
                const tailscaleMode = loadedRaw.gateway?.tailscale?.mode ?? "off";
                const remoteUrl = loadedRaw.gateway?.remote?.url;
                const hasRemoteUrl = Boolean((0, credentials_js_1.trimToUndefined)(remoteUrl));
                const hasTailscaleServe = tailscaleMode === "serve" || tailscaleMode === "funnel";
                if (!hasRemoteUrl && !hasTailscaleServe) {
                    throw new Error("qr --remote requires gateway.remote.url (or gateway.tailscale.mode=serve/funnel).");
                }
            }
            let loaded = loadedRaw;
            let remoteDiagnostics = [];
            if (wantsRemote && !token && !password) {
                const resolvedRemote = await (0, command_secret_gateway_js_1.resolveCommandSecretRefsViaGateway)({
                    config: loadedRaw,
                    commandName: "qr --remote",
                    targetIds: (0, command_secret_targets_js_1.getQrRemoteCommandSecretTargetIds)(),
                });
                loaded = resolvedRemote.resolvedConfig;
                remoteDiagnostics = resolvedRemote.diagnostics;
            }
            const cfg = {
                ...loaded,
                gateway: {
                    ...loaded.gateway,
                    auth: {
                        ...loaded.gateway?.auth,
                    },
                },
            };
            emitQrSecretResolveDiagnostics(remoteDiagnostics, opts);
            if (token) {
                cfg.gateway.auth.mode = "token";
                cfg.gateway.auth.token = token;
                cfg.gateway.auth.password = undefined;
            }
            if (password) {
                cfg.gateway.auth.mode = "password";
                cfg.gateway.auth.password = password;
                cfg.gateway.auth.token = undefined;
            }
            if (wantsRemote && !token && !password) {
                const remoteToken = (0, credentials_js_1.trimToUndefined)(cfg.gateway?.remote?.token) ?? "";
                const remotePassword = (0, credentials_js_1.trimToUndefined)(cfg.gateway?.remote?.password) ?? "";
                if (remoteToken) {
                    cfg.gateway.auth.mode = "token";
                    cfg.gateway.auth.token = remoteToken;
                    cfg.gateway.auth.password = undefined;
                }
                else if (remotePassword) {
                    cfg.gateway.auth.mode = "password";
                    cfg.gateway.auth.password = remotePassword;
                    cfg.gateway.auth.token = undefined;
                }
            }
            if (!wantsRemote &&
                !password &&
                !token &&
                shouldResolveLocalGatewayPasswordSecret(cfg, process.env)) {
                await resolveLocalGatewayPasswordSecretIfNeeded(cfg);
            }
            const explicitUrl = typeof opts.url === "string" && opts.url.trim()
                ? opts.url.trim()
                : typeof opts.publicUrl === "string" && opts.publicUrl.trim()
                    ? opts.publicUrl.trim()
                    : undefined;
            const publicUrl = explicitUrl ?? (wantsRemote ? undefined : readDevicePairPublicUrlFromConfig(cfg));
            const resolved = await (0, setup_code_js_1.resolvePairingSetupFromConfig)(cfg, {
                publicUrl,
                preferRemoteUrl: wantsRemote,
                runCommandWithTimeout: async (argv, runOpts) => await (0, exec_js_1.runCommandWithTimeout)(argv, {
                    timeoutMs: runOpts.timeoutMs,
                }),
            });
            if (!resolved.ok) {
                throw new Error(resolved.error);
            }
            const setupCode = (0, setup_code_js_1.encodePairingSetupCode)(resolved.payload);
            if (opts.setupCodeOnly) {
                runtime_js_1.defaultRuntime.log(setupCode);
                return;
            }
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({
                    setupCode,
                    gatewayUrl: resolved.payload.url,
                    auth: resolved.authLabel,
                    urlSource: resolved.urlSource,
                });
                return;
            }
            const lines = [
                theme_js_1.theme.heading("Pairing QR"),
                "Scan this with the OpenClaw mobile app (Onboarding -> Scan QR).",
                "",
            ];
            if (opts.ascii !== false) {
                const qrAscii = await renderQrAscii(setupCode);
                lines.push(qrAscii.trimEnd(), "");
            }
            lines.push(`${theme_js_1.theme.muted("Setup code:")} ${setupCode}`, `${theme_js_1.theme.muted("Gateway:")} ${resolved.payload.url}`, `${theme_js_1.theme.muted("Auth:")} ${resolved.authLabel}`, `${theme_js_1.theme.muted("Source:")} ${resolved.urlSource}`, "", "Approve after scan with:", `  ${theme_js_1.theme.command("openclaw devices list")}`, `  ${theme_js_1.theme.command("openclaw devices approve <requestId>")}`);
            runtime_js_1.defaultRuntime.log(lines.join("\n"));
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
}
