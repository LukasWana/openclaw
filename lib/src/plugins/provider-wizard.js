"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROVIDER_PLUGIN_CHOICE_PREFIX = void 0;
exports.buildProviderPluginMethodChoice = buildProviderPluginMethodChoice;
exports.resolveProviderWizardOptions = resolveProviderWizardOptions;
exports.resolveProviderModelPickerEntries = resolveProviderModelPickerEntries;
exports.resolveProviderPluginChoice = resolveProviderPluginChoice;
exports.runProviderModelSelectedHook = runProviderModelSelectedHook;
const defaults_js_1 = require("../agents/defaults.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const providers_runtime_js_1 = require("./providers.runtime.js");
exports.PROVIDER_PLUGIN_CHOICE_PREFIX = "provider-plugin:";
function resolveWizardSetupChoiceId(provider, wizard) {
    const explicit = (0, string_coerce_js_1.normalizeOptionalString)(wizard.choiceId);
    if (explicit) {
        return explicit;
    }
    const explicitMethodId = (0, string_coerce_js_1.normalizeOptionalString)(wizard.methodId);
    if (explicitMethodId) {
        return buildProviderPluginMethodChoice(provider.id, explicitMethodId);
    }
    if (provider.auth.length === 1) {
        return provider.id;
    }
    return buildProviderPluginMethodChoice(provider.id, provider.auth[0]?.id ?? "default");
}
function resolveMethodById(provider, methodId) {
    const normalizedMethodId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(methodId);
    if (!normalizedMethodId) {
        return provider.auth[0];
    }
    return provider.auth.find((method) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(method.id) === normalizedMethodId);
}
function listMethodWizardSetups(provider) {
    return provider.auth
        .map((method) => (method.wizard ? { method, wizard: method.wizard } : null))
        .filter((entry) => Boolean(entry));
}
function buildSetupOptionForMethod(params) {
    const normalizedGroupId = (0, string_coerce_js_1.normalizeOptionalString)(params.wizard.groupId) || params.provider.id;
    return {
        value: (0, string_coerce_js_1.normalizeOptionalString)(params.value) ?? "",
        label: (0, string_coerce_js_1.normalizeOptionalString)(params.wizard.choiceLabel) ||
            (params.provider.auth.length === 1 ? params.provider.label : params.method.label),
        hint: (0, string_coerce_js_1.normalizeOptionalString)(params.wizard.choiceHint) || params.method.hint,
        groupId: normalizedGroupId,
        groupLabel: (0, string_coerce_js_1.normalizeOptionalString)(params.wizard.groupLabel) || params.provider.label,
        groupHint: (0, string_coerce_js_1.normalizeOptionalString)(params.wizard.groupHint),
        ...(params.wizard.onboardingScopes ? { onboardingScopes: params.wizard.onboardingScopes } : {}),
        ...(typeof params.wizard.assistantPriority === "number" &&
            Number.isFinite(params.wizard.assistantPriority)
            ? { assistantPriority: params.wizard.assistantPriority }
            : {}),
        ...(params.wizard.assistantVisibility
            ? { assistantVisibility: params.wizard.assistantVisibility }
            : {}),
    };
}
function buildProviderPluginMethodChoice(providerId, methodId) {
    return `${exports.PROVIDER_PLUGIN_CHOICE_PREFIX}${(0, string_coerce_js_1.normalizeOptionalString)(providerId) ?? ""}:${(0, string_coerce_js_1.normalizeOptionalString)(methodId) ?? ""}`;
}
function resolveProviderWizardProviders(params) {
    return (0, providers_runtime_js_1.resolvePluginProviders)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        mode: "setup",
    });
}
function resolveProviderWizardOptions(params) {
    const providers = resolveProviderWizardProviders(params);
    const options = [];
    for (const provider of providers) {
        const methodSetups = listMethodWizardSetups(provider);
        for (const { method, wizard } of methodSetups) {
            options.push(buildSetupOptionForMethod({
                provider,
                wizard,
                method,
                value: (0, string_coerce_js_1.normalizeOptionalString)(wizard.choiceId) ||
                    buildProviderPluginMethodChoice(provider.id, method.id),
            }));
        }
        if (methodSetups.length > 0) {
            continue;
        }
        const setup = provider.wizard?.setup;
        if (!setup) {
            continue;
        }
        const explicitMethod = resolveMethodById(provider, setup.methodId);
        if (explicitMethod) {
            options.push(buildSetupOptionForMethod({
                provider,
                wizard: setup,
                method: explicitMethod,
                value: resolveWizardSetupChoiceId(provider, setup),
            }));
            continue;
        }
        for (const method of provider.auth) {
            options.push(buildSetupOptionForMethod({
                provider,
                wizard: setup,
                method,
                value: buildProviderPluginMethodChoice(provider.id, method.id),
            }));
        }
    }
    return options;
}
function resolveModelPickerChoiceValue(provider, modelPicker) {
    const explicitMethodId = (0, string_coerce_js_1.normalizeOptionalString)(modelPicker.methodId);
    if (explicitMethodId) {
        return buildProviderPluginMethodChoice(provider.id, explicitMethodId);
    }
    if (provider.auth.length === 1) {
        return provider.id;
    }
    return buildProviderPluginMethodChoice(provider.id, provider.auth[0]?.id ?? "default");
}
function resolveProviderModelPickerEntries(params) {
    const providers = resolveProviderWizardProviders(params);
    const entries = [];
    for (const provider of providers) {
        const modelPicker = provider.wizard?.modelPicker;
        if (!modelPicker) {
            continue;
        }
        entries.push({
            value: resolveModelPickerChoiceValue(provider, modelPicker),
            label: (0, string_coerce_js_1.normalizeOptionalString)(modelPicker.label) || `${provider.label} (custom)`,
            hint: (0, string_coerce_js_1.normalizeOptionalString)(modelPicker.hint),
        });
    }
    return entries;
}
function resolveProviderPluginChoice(params) {
    const choice = (0, string_coerce_js_1.normalizeOptionalString)(params.choice) ?? "";
    if (!choice) {
        return null;
    }
    if (choice.startsWith(exports.PROVIDER_PLUGIN_CHOICE_PREFIX)) {
        const payload = choice.slice(exports.PROVIDER_PLUGIN_CHOICE_PREFIX.length);
        const separator = payload.indexOf(":");
        const providerId = separator >= 0 ? payload.slice(0, separator) : payload;
        const methodId = separator >= 0 ? payload.slice(separator + 1) : undefined;
        const provider = params.providers.find((entry) => (0, model_selection_js_1.normalizeProviderId)(entry.id) === (0, model_selection_js_1.normalizeProviderId)(providerId));
        if (!provider) {
            return null;
        }
        const method = resolveMethodById(provider, methodId);
        return method ? { provider, method } : null;
    }
    for (const provider of params.providers) {
        for (const { method, wizard } of listMethodWizardSetups(provider)) {
            const choiceId = (0, string_coerce_js_1.normalizeOptionalString)(wizard.choiceId) ||
                buildProviderPluginMethodChoice(provider.id, method.id);
            if (((0, string_coerce_js_1.normalizeOptionalString)(choiceId) ?? "") === choice) {
                return { provider, method, wizard };
            }
        }
        const setup = provider.wizard?.setup;
        if (setup) {
            const setupChoiceId = resolveWizardSetupChoiceId(provider, setup);
            if (((0, string_coerce_js_1.normalizeOptionalString)(setupChoiceId) ?? "") === choice) {
                const method = resolveMethodById(provider, setup.methodId);
                if (method) {
                    return { provider, method, wizard: setup };
                }
            }
        }
        if ((0, model_selection_js_1.normalizeProviderId)(provider.id) === (0, model_selection_js_1.normalizeProviderId)(choice) &&
            provider.auth.length > 0) {
            return { provider, method: provider.auth[0] };
        }
    }
    return null;
}
async function runProviderModelSelectedHook(params) {
    const rawModel = params.model.trim();
    if (!rawModel) {
        return;
    }
    const slashIndex = rawModel.indexOf("/");
    const selectedProviderId = slashIndex === -1
        ? defaults_js_1.DEFAULT_PROVIDER
        : (0, model_selection_js_1.normalizeProviderId)(rawModel.slice(0, slashIndex).trim());
    if (!selectedProviderId || (slashIndex !== -1 && !rawModel.slice(slashIndex + 1).trim())) {
        return;
    }
    const providers = resolveProviderWizardProviders({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const provider = providers.find((entry) => (0, model_selection_js_1.normalizeProviderId)(entry.id) === selectedProviderId);
    if (!provider?.onModelSelected) {
        return;
    }
    await provider.onModelSelected({
        config: params.config,
        model: params.model,
        prompter: params.prompter,
        agentDir: params.agentDir,
        workspaceDir: params.workspaceDir,
    });
}
