"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stripPromptMutationFieldsFromLegacyHookResult = exports.PLUGIN_PROMPT_MUTATION_RESULT_FIELDS = void 0;
exports.PLUGIN_PROMPT_MUTATION_RESULT_FIELDS = [
    "systemPrompt",
    "prependContext",
    "prependSystemContext",
    "appendSystemContext",
];
const assertAllPluginPromptMutationResultFieldsListed = true;
void assertAllPluginPromptMutationResultFieldsListed;
const stripPromptMutationFieldsFromLegacyHookResult = (result) => {
    if (!result || typeof result !== "object") {
        return result;
    }
    const remaining = { ...result };
    for (const field of exports.PLUGIN_PROMPT_MUTATION_RESULT_FIELDS) {
        delete remaining[field];
    }
    return Object.keys(remaining).length > 0
        ? remaining
        : undefined;
};
exports.stripPromptMutationFieldsFromLegacyHookResult = stripPromptMutationFieldsFromLegacyHookResult;
