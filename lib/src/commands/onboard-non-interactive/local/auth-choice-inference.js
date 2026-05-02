"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inferAuthChoiceFromFlags = inferAuthChoiceFromFlags;
const provider_auth_choices_js_1 = require("../../../plugins/provider-auth-choices.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const onboard_core_auth_flags_js_1 = require("../../onboard-core-auth-flags.js");
function hasStringValue(value) {
    return typeof value === "string" ? Boolean((0, string_coerce_js_1.normalizeOptionalString)(value)) : Boolean(value);
}
// Infer auth choice from explicit provider API key flags.
function inferAuthChoiceFromFlags(opts, params) {
    const flags = [
        ...onboard_core_auth_flags_js_1.CORE_ONBOARD_AUTH_FLAGS,
        ...(0, provider_auth_choices_js_1.resolveManifestProviderOnboardAuthFlags)({
            config: params?.config,
            workspaceDir: params?.workspaceDir,
            env: params?.env,
            includeUntrustedWorkspacePlugins: false,
        }),
    ];
    const matches = flags
        .filter(({ optionKey }) => hasStringValue(opts[optionKey]))
        .map((flag) => ({
        optionKey: flag.optionKey,
        authChoice: flag.authChoice,
        label: flag.cliFlag,
    }));
    if (hasStringValue(opts.customBaseUrl) ||
        hasStringValue(opts.customModelId) ||
        hasStringValue(opts.customApiKey)) {
        matches.push({
            optionKey: "customBaseUrl",
            authChoice: "custom-api-key",
            label: "--custom-base-url/--custom-model-id/--custom-api-key",
        });
    }
    return {
        choice: matches[0]?.authChoice,
        matches,
    };
}
