"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldMoveSingleAccountChannelKey = shouldMoveSingleAccountChannelKey;
exports.resolveSingleAccountKeysToMove = resolveSingleAccountKeysToMove;
exports.resolveSingleAccountPromotionTarget = resolveSingleAccountPromotionTarget;
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const bundled_js_1 = require("./bundled.js");
const registry_js_1 = require("./registry.js");
const COMMON_SINGLE_ACCOUNT_KEYS_TO_MOVE = new Set([
    "name",
    "token",
    "tokenFile",
    "botToken",
    "appToken",
    "account",
    "signalNumber",
    "authDir",
    "cliPath",
    "dbPath",
    "httpUrl",
    "httpHost",
    "httpPort",
    "webhookPath",
    "webhookUrl",
    "webhookSecret",
    "service",
    "region",
    "homeserver",
    "userId",
    "accessToken",
    "password",
    "deviceName",
    "url",
    "code",
    "dmPolicy",
    "allowFrom",
    "groupPolicy",
    "groupAllowFrom",
    "defaultTo",
]);
const BUNDLED_SINGLE_ACCOUNT_PROMOTION_FALLBACKS = {
    // Some setup/migration paths run before the channel setup surface has been loaded.
    telegram: ["streaming"],
};
const BUNDLED_NAMED_ACCOUNT_PROMOTION_FALLBACKS = {
    // Keep top-level Telegram policy fallback intact when only auth needs seeding.
    telegram: ["botToken", "tokenFile"],
};
function getChannelSetupPromotionSurface(channelKey) {
    const setup = (0, registry_js_1.getChannelPlugin)(channelKey)?.setup ?? (0, bundled_js_1.getBundledChannelPlugin)(channelKey)?.setup;
    if (!setup || typeof setup !== "object") {
        return null;
    }
    return setup;
}
function isStaticSingleAccountPromotionKey(channelKey, key) {
    if (COMMON_SINGLE_ACCOUNT_KEYS_TO_MOVE.has(key)) {
        return true;
    }
    return BUNDLED_SINGLE_ACCOUNT_PROMOTION_FALLBACKS[channelKey]?.includes(key) ?? false;
}
function shouldMoveSingleAccountChannelKey(params) {
    if (isStaticSingleAccountPromotionKey(params.channelKey, params.key)) {
        return true;
    }
    const contractKeys = getChannelSetupPromotionSurface(params.channelKey)?.singleAccountKeysToMove;
    if (contractKeys?.includes(params.key)) {
        return true;
    }
    return false;
}
function resolveSingleAccountKeysToMove(params) {
    const hasNamedAccounts = Object.keys(params.channel.accounts ?? {}).filter(Boolean).length >
        0;
    const entries = Object.entries(params.channel)
        .filter(([key, value]) => key !== "accounts" && key !== "enabled" && value !== undefined)
        .map(([key]) => key);
    if (entries.length === 0) {
        return [];
    }
    let setupSurface;
    const resolveSetupSurface = () => {
        setupSurface ?? (setupSurface = getChannelSetupPromotionSurface(params.channelKey));
        return setupSurface;
    };
    const keysToMove = entries.filter((key) => {
        if (isStaticSingleAccountPromotionKey(params.channelKey, key)) {
            return true;
        }
        return Boolean(resolveSetupSurface()?.singleAccountKeysToMove?.includes(key));
    });
    if (!hasNamedAccounts || keysToMove.length === 0) {
        return keysToMove;
    }
    const namedAccountPromotionKeys = resolveSetupSurface()?.namedAccountPromotionKeys ??
        BUNDLED_NAMED_ACCOUNT_PROMOTION_FALLBACKS[params.channelKey];
    if (!namedAccountPromotionKeys) {
        return keysToMove;
    }
    return keysToMove.filter((key) => namedAccountPromotionKeys.includes(key));
}
function resolveSingleAccountPromotionTarget(params) {
    const accounts = params.channel.accounts ?? {};
    const resolveExistingAccountId = (targetAccountId) => {
        const normalizedTargetAccountId = (0, session_key_js_1.normalizeAccountId)(targetAccountId);
        const matchedAccountId = Object.keys(accounts).find((accountId) => (0, session_key_js_1.normalizeAccountId)(accountId) === normalizedTargetAccountId);
        return matchedAccountId ?? normalizedTargetAccountId;
    };
    const surface = getChannelSetupPromotionSurface(params.channelKey);
    const resolved = surface?.resolveSingleAccountPromotionTarget?.({
        channel: params.channel,
    });
    const normalizedResolved = (0, string_coerce_js_1.normalizeOptionalString)(resolved);
    if (normalizedResolved) {
        return resolveExistingAccountId(normalizedResolved);
    }
    return resolveExistingAccountId(session_key_js_1.DEFAULT_ACCOUNT_ID);
}
