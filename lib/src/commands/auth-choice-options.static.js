"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CORE_AUTH_CHOICE_OPTIONS = void 0;
exports.formatStaticAuthChoiceChoicesForCli = formatStaticAuthChoiceChoicesForCli;
const auth_choice_legacy_js_1 = require("./auth-choice-legacy.js");
exports.CORE_AUTH_CHOICE_OPTIONS = [
    {
        value: "custom-api-key",
        label: "Custom Provider",
        hint: "Any OpenAI or Anthropic compatible endpoint",
        groupId: "custom",
        groupLabel: "Custom Provider",
        groupHint: "Any OpenAI or Anthropic compatible endpoint",
    },
];
function formatStaticAuthChoiceChoicesForCli(params) {
    const includeSkip = params?.includeSkip ?? true;
    const includeLegacyAliases = params?.includeLegacyAliases ?? false;
    const values = exports.CORE_AUTH_CHOICE_OPTIONS.map((opt) => opt.value);
    if (includeSkip) {
        values.push("skip");
    }
    if (includeLegacyAliases) {
        values.push(...(0, auth_choice_legacy_js_1.resolveLegacyAuthChoiceAliasesForCli)(params));
    }
    return values.join("|");
}
