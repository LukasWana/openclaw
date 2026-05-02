"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectProviderApiKeysForExecution = collectProviderApiKeysForExecution;
exports.executeWithApiKeyRotation = executeWithApiKeyRotation;
const errors_js_1 = require("../infra/errors.js");
const live_auth_keys_js_1 = require("./live-auth-keys.js");
function dedupeApiKeys(raw) {
    const seen = new Set();
    const keys = [];
    for (const value of raw) {
        const apiKey = value.trim();
        if (!apiKey || seen.has(apiKey)) {
            continue;
        }
        seen.add(apiKey);
        keys.push(apiKey);
    }
    return keys;
}
function collectProviderApiKeysForExecution(params) {
    const { primaryApiKey, provider } = params;
    return dedupeApiKeys([primaryApiKey?.trim() ?? "", ...(0, live_auth_keys_js_1.collectProviderApiKeys)(provider)]);
}
async function executeWithApiKeyRotation(params) {
    const keys = dedupeApiKeys(params.apiKeys);
    if (keys.length === 0) {
        throw new Error(`No API keys configured for provider "${params.provider}".`);
    }
    let lastError;
    for (let attempt = 0; attempt < keys.length; attempt += 1) {
        const apiKey = keys[attempt];
        try {
            return await params.execute(apiKey);
        }
        catch (error) {
            lastError = error;
            const message = (0, errors_js_1.formatErrorMessage)(error);
            const retryable = params.shouldRetry
                ? params.shouldRetry({ apiKey, error, attempt, message })
                : (0, live_auth_keys_js_1.isApiKeyRateLimitError)(message);
            if (!retryable || attempt + 1 >= keys.length) {
                break;
            }
            params.onRetry?.({ apiKey, error, attempt, message });
        }
    }
    if (lastError === undefined) {
        throw new Error(`Failed to run API request for ${params.provider}.`);
    }
    throw lastError;
}
