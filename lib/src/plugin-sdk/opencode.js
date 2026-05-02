"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPENCODE_ZEN_DEFAULT_MODEL = exports.applyOpencodeZenModelDefault = void 0;
exports.createOpencodeCatalogApiKeyAuthMethod = createOpencodeCatalogApiKeyAuthMethod;
const provider_auth_api_key_js_1 = require("./provider-auth-api-key.js");
var provider_onboard_js_1 = require("./provider-onboard.js");
Object.defineProperty(exports, "applyOpencodeZenModelDefault", { enumerable: true, get: function () { return provider_onboard_js_1.applyOpencodeZenModelDefault; } });
Object.defineProperty(exports, "OPENCODE_ZEN_DEFAULT_MODEL", { enumerable: true, get: function () { return provider_onboard_js_1.OPENCODE_ZEN_DEFAULT_MODEL; } });
const OPENCODE_SHARED_PROFILE_IDS = ["opencode:default", "opencode-go:default"];
const OPENCODE_SHARED_HINT = "Shared API key for Zen + Go catalogs";
const OPENCODE_SHARED_WIZARD_GROUP = {
    groupId: "opencode",
    groupLabel: "OpenCode",
    groupHint: OPENCODE_SHARED_HINT,
};
function createOpencodeCatalogApiKeyAuthMethod(params) {
    return (0, provider_auth_api_key_js_1.createProviderApiKeyAuthMethod)({
        providerId: params.providerId,
        methodId: "api-key",
        label: params.label,
        hint: OPENCODE_SHARED_HINT,
        optionKey: params.optionKey,
        flagName: params.flagName,
        envVar: "OPENCODE_API_KEY",
        promptMessage: "Enter OpenCode API key",
        profileIds: [...OPENCODE_SHARED_PROFILE_IDS],
        defaultModel: params.defaultModel,
        expectedProviders: ["opencode", "opencode-go"],
        applyConfig: params.applyConfig,
        noteMessage: params.noteMessage,
        noteTitle: "OpenCode",
        wizard: {
            choiceId: params.choiceId,
            choiceLabel: params.choiceLabel,
            ...OPENCODE_SHARED_WIZARD_GROUP,
        },
    });
}
