"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProviderSetupFlowOptions = resolveProviderSetupFlowOptions;
exports.resolveProviderSetupFlowContributions = resolveProviderSetupFlowContributions;
exports.resolveProviderModelPickerFlowEntries = resolveProviderModelPickerFlowEntries;
exports.resolveProviderModelPickerFlowContributions = resolveProviderModelPickerFlowContributions;
exports.includesProviderFlowScope = includesProviderFlowScope;
const provider_wizard_js_1 = require("../plugins/provider-wizard.js");
const providers_runtime_js_1 = require("../plugins/providers.runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const types_js_1 = require("./types.js");
const DEFAULT_PROVIDER_FLOW_SCOPE = "text-inference";
function includesProviderFlowScope(scopes, scope) {
    return scopes ? scopes.includes(scope) : scope === DEFAULT_PROVIDER_FLOW_SCOPE;
}
function resolveProviderDocsById(params) {
    return new Map((0, providers_runtime_js_1.resolvePluginProviders)({
        config: params?.config,
        workspaceDir: params?.workspaceDir,
        env: params?.env,
        mode: "setup",
    })
        .filter((provider) => Boolean((0, string_coerce_js_1.normalizeOptionalString)(provider.docsPath)))
        .map((provider) => [provider.id, (0, string_coerce_js_1.normalizeOptionalString)(provider.docsPath)]));
}
function resolveProviderSetupFlowOptions(params) {
    return resolveProviderSetupFlowContributions(params).map((contribution) => contribution.option);
}
function resolveProviderSetupFlowContributions(params) {
    const scope = params?.scope ?? DEFAULT_PROVIDER_FLOW_SCOPE;
    const docsByProvider = resolveProviderDocsById(params ?? {});
    return (0, types_js_1.sortFlowContributionsByLabel)((0, provider_wizard_js_1.resolveProviderWizardOptions)(params ?? {})
        .filter((option) => includesProviderFlowScope(option.onboardingScopes, scope))
        .map((option) => ({
        id: `provider:setup:${option.value}`,
        kind: "provider",
        surface: "setup",
        providerId: option.groupId,
        option: {
            value: option.value,
            label: option.label,
            ...(option.hint ? { hint: option.hint } : {}),
            ...(option.assistantPriority !== undefined
                ? { assistantPriority: option.assistantPriority }
                : {}),
            ...(option.assistantVisibility
                ? { assistantVisibility: option.assistantVisibility }
                : {}),
            group: {
                id: option.groupId,
                label: option.groupLabel,
                ...(option.groupHint ? { hint: option.groupHint } : {}),
            },
            ...(docsByProvider.get(option.groupId)
                ? { docs: { path: docsByProvider.get(option.groupId) } }
                : {}),
        },
        ...(option.onboardingScopes ? { onboardingScopes: [...option.onboardingScopes] } : {}),
        source: "runtime",
    })));
}
function resolveProviderModelPickerFlowEntries(params) {
    return resolveProviderModelPickerFlowContributions(params).map((contribution) => contribution.option);
}
function resolveProviderModelPickerFlowContributions(params) {
    const docsByProvider = resolveProviderDocsById(params ?? {});
    return (0, types_js_1.sortFlowContributionsByLabel)((0, provider_wizard_js_1.resolveProviderModelPickerEntries)(params ?? {}).map((entry) => {
        const providerId = entry.value.startsWith("provider-plugin:")
            ? entry.value.slice("provider-plugin:".length).split(":")[0]
            : entry.value;
        return {
            id: `provider:model-picker:${entry.value}`,
            kind: "provider",
            surface: "model-picker",
            providerId,
            option: {
                value: entry.value,
                label: entry.label,
                ...(entry.hint ? { hint: entry.hint } : {}),
                ...(docsByProvider.get(providerId)
                    ? { docs: { path: docsByProvider.get(providerId) } }
                    : {}),
            },
            source: "runtime",
        };
    }));
}
