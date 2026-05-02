"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runOpenAIOAuthTlsPreflight = runOpenAIOAuthTlsPreflight;
exports.formatOpenAIOAuthTlsPreflightFix = formatOpenAIOAuthTlsPreflightFix;
exports.noteOpenAIOAuthTlsPrerequisites = noteOpenAIOAuthTlsPrerequisites;
const node_path_1 = __importDefault(require("node:path"));
const command_format_js_1 = require("../cli/command-format.js");
const record_coerce_js_1 = require("../shared/record-coerce.js");
const note_js_1 = require("../terminal/note.js");
const TLS_CERT_ERROR_CODES = new Set([
    "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
    "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
    "CERT_HAS_EXPIRED",
    "DEPTH_ZERO_SELF_SIGNED_CERT",
    "SELF_SIGNED_CERT_IN_CHAIN",
    "ERR_TLS_CERT_ALTNAME_INVALID",
]);
const TLS_CERT_ERROR_PATTERNS = [
    /unable to get local issuer certificate/i,
    /unable to verify the first certificate/i,
    /self[- ]signed certificate/i,
    /certificate has expired/i,
];
const OPENAI_AUTH_PROBE_URL = "https://auth.openai.com/oauth/authorize?response_type=code&client_id=openclaw-preflight&redirect_uri=http%3A%2F%2Flocalhost%3A1455%2Fauth%2Fcallback&scope=openid+profile+email";
function extractFailure(error) {
    const root = (0, record_coerce_js_1.asNullableObjectRecord)(error);
    const rootCause = (0, record_coerce_js_1.asNullableObjectRecord)(root?.cause);
    const code = typeof rootCause?.code === "string" ? rootCause.code : undefined;
    const message = typeof rootCause?.message === "string"
        ? rootCause.message
        : typeof root?.message === "string"
            ? root.message
            : String(error);
    const isTlsCertError = (code ? TLS_CERT_ERROR_CODES.has(code) : false) ||
        TLS_CERT_ERROR_PATTERNS.some((pattern) => pattern.test(message));
    return {
        code,
        message,
        kind: isTlsCertError ? "tls-cert" : "network",
    };
}
function resolveHomebrewPrefixFromExecPath(execPath) {
    const marker = `${node_path_1.default.sep}Cellar${node_path_1.default.sep}`;
    const idx = execPath.indexOf(marker);
    if (idx > 0) {
        return execPath.slice(0, idx);
    }
    const envPrefix = process.env.HOMEBREW_PREFIX?.trim();
    return envPrefix ? envPrefix : null;
}
function resolveCertBundlePath() {
    const prefix = resolveHomebrewPrefixFromExecPath(process.execPath);
    if (!prefix) {
        return null;
    }
    return node_path_1.default.join(prefix, "etc", "openssl@3", "cert.pem");
}
function hasOpenAICodexOAuthProfile(cfg) {
    const profiles = cfg.auth?.profiles;
    if (!profiles) {
        return false;
    }
    return Object.values(profiles).some((profile) => profile.provider === "openai-codex" && profile.mode === "oauth");
}
function shouldRunOpenAIOAuthTlsPrerequisites(params) {
    if (params.deep === true) {
        return true;
    }
    return hasOpenAICodexOAuthProfile(params.cfg);
}
async function runOpenAIOAuthTlsPreflight(options) {
    const timeoutMs = options?.timeoutMs ?? 5000;
    const fetchImpl = options?.fetchImpl ?? fetch;
    try {
        await fetchImpl(OPENAI_AUTH_PROBE_URL, {
            method: "GET",
            redirect: "manual",
            signal: AbortSignal.timeout(timeoutMs),
        });
        return { ok: true };
    }
    catch (error) {
        const failure = extractFailure(error);
        return {
            ok: false,
            kind: failure.kind,
            code: failure.code,
            message: failure.message,
        };
    }
}
function formatOpenAIOAuthTlsPreflightFix(result) {
    if (result.kind !== "tls-cert") {
        return [
            "OpenAI OAuth prerequisites check failed due to a network error before the browser flow.",
            `Cause: ${result.message}`,
            "Verify DNS/firewall/proxy access to auth.openai.com and retry.",
        ].join("\n");
    }
    const certBundlePath = resolveCertBundlePath();
    const lines = [
        "OpenAI OAuth prerequisites check failed: Node/OpenSSL cannot validate TLS certificates.",
        `Cause: ${result.code ? `${result.code} (${result.message})` : result.message}`,
        "",
        "Fix (Homebrew Node/OpenSSL):",
        `- ${(0, command_format_js_1.formatCliCommand)("brew postinstall ca-certificates")}`,
        `- ${(0, command_format_js_1.formatCliCommand)("brew postinstall openssl@3")}`,
    ];
    if (certBundlePath) {
        lines.push(`- Verify cert bundle exists: ${certBundlePath}`);
    }
    lines.push("- Retry the OAuth login flow.");
    return lines.join("\n");
}
async function noteOpenAIOAuthTlsPrerequisites(params) {
    if (!shouldRunOpenAIOAuthTlsPrerequisites(params)) {
        return;
    }
    const result = await runOpenAIOAuthTlsPreflight({ timeoutMs: 4000 });
    if (result.ok || result.kind !== "tls-cert") {
        return;
    }
    (0, note_js_1.note)(formatOpenAIOAuthTlsPreflightFix(result), "OAuth TLS prerequisites");
}
