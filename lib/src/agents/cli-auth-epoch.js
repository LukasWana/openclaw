"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setCliAuthEpochTestDeps = setCliAuthEpochTestDeps;
exports.resetCliAuthEpochTestDeps = resetCliAuthEpochTestDeps;
exports.resolveCliAuthEpoch = resolveCliAuthEpoch;
const node_crypto_1 = __importDefault(require("node:crypto"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const store_js_1 = require("./auth-profiles/store.js");
const cli_credentials_js_1 = require("./cli-credentials.js");
const defaultCliAuthEpochDeps = {
    readClaudeCliCredentialsCached: cli_credentials_js_1.readClaudeCliCredentialsCached,
    readCodexCliCredentialsCached: cli_credentials_js_1.readCodexCliCredentialsCached,
    loadAuthProfileStoreForRuntime: store_js_1.loadAuthProfileStoreForRuntime,
};
const cliAuthEpochDeps = { ...defaultCliAuthEpochDeps };
function setCliAuthEpochTestDeps(overrides) {
    Object.assign(cliAuthEpochDeps, overrides);
}
function resetCliAuthEpochTestDeps() {
    Object.assign(cliAuthEpochDeps, defaultCliAuthEpochDeps);
}
function hashCliAuthEpochPart(value) {
    return node_crypto_1.default.createHash("sha256").update(value).digest("hex");
}
function encodeUnknown(value) {
    return JSON.stringify(value ?? null);
}
function encodeClaudeCredential(credential) {
    if (credential.type === "oauth") {
        return JSON.stringify([
            "oauth",
            credential.provider,
            credential.access,
            credential.refresh,
            credential.expires,
        ]);
    }
    return JSON.stringify(["token", credential.provider, credential.token, credential.expires]);
}
function encodeCodexCredential(credential) {
    return JSON.stringify([
        credential.type,
        credential.provider,
        credential.access,
        credential.refresh,
        credential.expires,
        credential.accountId ?? null,
    ]);
}
function encodeAuthProfileCredential(credential) {
    switch (credential.type) {
        case "api_key":
            return JSON.stringify([
                "api_key",
                credential.provider,
                credential.key ?? null,
                encodeUnknown(credential.keyRef),
                credential.email ?? null,
                credential.displayName ?? null,
                encodeUnknown(credential.metadata),
            ]);
        case "token":
            return JSON.stringify([
                "token",
                credential.provider,
                credential.token ?? null,
                encodeUnknown(credential.tokenRef),
                credential.expires ?? null,
                credential.email ?? null,
                credential.displayName ?? null,
            ]);
        case "oauth":
            return JSON.stringify([
                "oauth",
                credential.provider,
                credential.access,
                credential.refresh,
                credential.expires,
                credential.clientId ?? null,
                credential.email ?? null,
                credential.displayName ?? null,
                credential.enterpriseUrl ?? null,
                credential.projectId ?? null,
                credential.accountId ?? null,
            ]);
    }
    throw new Error("Unsupported auth profile credential type");
}
function getLocalCliCredentialFingerprint(provider) {
    switch (provider) {
        case "claude-cli": {
            const credential = cliAuthEpochDeps.readClaudeCliCredentialsCached({
                ttlMs: 5000,
                allowKeychainPrompt: false,
            });
            return credential ? hashCliAuthEpochPart(encodeClaudeCredential(credential)) : undefined;
        }
        case "codex-cli": {
            const credential = cliAuthEpochDeps.readCodexCliCredentialsCached({
                ttlMs: 5000,
            });
            return credential ? hashCliAuthEpochPart(encodeCodexCredential(credential)) : undefined;
        }
        default:
            return undefined;
    }
}
function getAuthProfileCredential(store, authProfileId) {
    if (!authProfileId) {
        return undefined;
    }
    return store.profiles[authProfileId];
}
async function resolveCliAuthEpoch(params) {
    const provider = params.provider.trim();
    const authProfileId = (0, string_coerce_js_1.normalizeOptionalString)(params.authProfileId);
    const parts = [];
    const localFingerprint = getLocalCliCredentialFingerprint(provider);
    if (localFingerprint) {
        parts.push(`local:${provider}:${localFingerprint}`);
    }
    if (authProfileId) {
        const store = cliAuthEpochDeps.loadAuthProfileStoreForRuntime(undefined, {
            readOnly: true,
            allowKeychainPrompt: false,
        });
        const credential = getAuthProfileCredential(store, authProfileId);
        if (credential) {
            parts.push(`profile:${authProfileId}:${hashCliAuthEpochPart(encodeAuthProfileCredential(credential))}`);
        }
    }
    if (parts.length === 0) {
        return undefined;
    }
    return hashCliAuthEpochPart(parts.join("\n"));
}
