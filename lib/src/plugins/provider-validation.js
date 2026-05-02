"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeRegisteredProvider = normalizeRegisteredProvider;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
function pushProviderDiagnostic(params) {
    params.pushDiagnostic({
        level: params.level,
        pluginId: params.pluginId,
        source: params.source,
        message: params.message,
    });
}
function normalizeTextList(values) {
    const normalized = Array.from(new Set((0, string_normalization_js_1.normalizeTrimmedStringList)(values)));
    return normalized.length > 0 ? normalized : undefined;
}
function normalizeOnboardingScopes(values) {
    const normalized = Array.from(new Set((values ?? []).filter((value) => value === "text-inference" || value === "image-generation")));
    return normalized.length > 0 ? normalized : undefined;
}
function normalizeProviderOAuthProfileIdRepairs(values) {
    if (!Array.isArray(values)) {
        return undefined;
    }
    const normalized = values
        .map((value) => {
        const legacyProfileId = (0, string_coerce_js_1.normalizeOptionalString)(value?.legacyProfileId);
        const promptLabel = (0, string_coerce_js_1.normalizeOptionalString)(value?.promptLabel);
        if (!legacyProfileId && !promptLabel) {
            return null;
        }
        return {
            ...(legacyProfileId ? { legacyProfileId } : {}),
            ...(promptLabel ? { promptLabel } : {}),
        };
    })
        .filter((value) => value !== null);
    return normalized.length > 0 ? normalized : undefined;
}
function resolveWizardMethodId(params) {
    if (!params.methodId) {
        return undefined;
    }
    if (params.auth.some((method) => method.id === params.methodId)) {
        return params.methodId;
    }
    pushProviderDiagnostic({
        level: "warn",
        pluginId: params.pluginId,
        source: params.source,
        message: `provider "${params.providerId}" ${params.metadataKind} method "${params.methodId}" not found; falling back to available methods`,
        pushDiagnostic: params.pushDiagnostic,
    });
    return undefined;
}
function buildNormalizedModelAllowlist(modelAllowlist) {
    if (!modelAllowlist) {
        return undefined;
    }
    const allowedKeys = normalizeTextList(modelAllowlist.allowedKeys);
    const initialSelections = normalizeTextList(modelAllowlist.initialSelections);
    const message = (0, string_coerce_js_1.normalizeOptionalString)(modelAllowlist.message);
    if (!allowedKeys && !initialSelections && !message) {
        return undefined;
    }
    return {
        ...(allowedKeys ? { allowedKeys } : {}),
        ...(initialSelections ? { initialSelections } : {}),
        ...(message ? { message } : {}),
    };
}
function buildNormalizedWizardSetup(params) {
    const choiceId = (0, string_coerce_js_1.normalizeOptionalString)(params.setup.choiceId);
    const choiceLabel = (0, string_coerce_js_1.normalizeOptionalString)(params.setup.choiceLabel);
    const choiceHint = (0, string_coerce_js_1.normalizeOptionalString)(params.setup.choiceHint);
    const groupId = (0, string_coerce_js_1.normalizeOptionalString)(params.setup.groupId);
    const groupLabel = (0, string_coerce_js_1.normalizeOptionalString)(params.setup.groupLabel);
    const groupHint = (0, string_coerce_js_1.normalizeOptionalString)(params.setup.groupHint);
    const onboardingScopes = normalizeOnboardingScopes(params.setup.onboardingScopes);
    const modelAllowlist = buildNormalizedModelAllowlist(params.setup.modelAllowlist);
    return {
        ...(choiceId ? { choiceId } : {}),
        ...(choiceLabel ? { choiceLabel } : {}),
        ...(choiceHint ? { choiceHint } : {}),
        ...(typeof params.setup.assistantPriority === "number" &&
            Number.isFinite(params.setup.assistantPriority)
            ? { assistantPriority: params.setup.assistantPriority }
            : {}),
        ...(params.setup.assistantVisibility === "manual-only" ||
            params.setup.assistantVisibility === "visible"
            ? { assistantVisibility: params.setup.assistantVisibility }
            : {}),
        ...(groupId ? { groupId } : {}),
        ...(groupLabel ? { groupLabel } : {}),
        ...(groupHint ? { groupHint } : {}),
        ...(params.methodId ? { methodId: params.methodId } : {}),
        ...(onboardingScopes ? { onboardingScopes } : {}),
        ...(modelAllowlist ? { modelAllowlist } : {}),
    };
}
function buildNormalizedModelPicker(modelPicker, methodId) {
    const label = (0, string_coerce_js_1.normalizeOptionalString)(modelPicker.label);
    const hint = (0, string_coerce_js_1.normalizeOptionalString)(modelPicker.hint);
    return {
        ...(label ? { label } : {}),
        ...(hint ? { hint } : {}),
        ...(methodId ? { methodId } : {}),
    };
}
function normalizeProviderWizardSetup(params) {
    const hasAuthMethods = params.auth.length > 0;
    if (!params.setup) {
        return undefined;
    }
    if (!hasAuthMethods) {
        pushProviderDiagnostic({
            level: "warn",
            pluginId: params.pluginId,
            source: params.source,
            message: `provider "${params.providerId}" setup metadata ignored because it has no auth methods`,
            pushDiagnostic: params.pushDiagnostic,
        });
        return undefined;
    }
    const methodId = resolveWizardMethodId({
        providerId: params.providerId,
        pluginId: params.pluginId,
        source: params.source,
        auth: params.auth,
        methodId: (0, string_coerce_js_1.normalizeOptionalString)(params.setup.methodId),
        metadataKind: "setup",
        pushDiagnostic: params.pushDiagnostic,
    });
    return buildNormalizedWizardSetup({
        setup: params.setup,
        methodId,
    });
}
function normalizeProviderAuthMethods(params) {
    const seenMethodIds = new Set();
    const normalized = [];
    for (const method of params.auth) {
        const methodId = (0, string_coerce_js_1.normalizeOptionalString)(method.id);
        if (!methodId) {
            pushProviderDiagnostic({
                level: "error",
                pluginId: params.pluginId,
                source: params.source,
                message: `provider "${params.providerId}" auth method missing id`,
                pushDiagnostic: params.pushDiagnostic,
            });
            continue;
        }
        if (seenMethodIds.has(methodId)) {
            pushProviderDiagnostic({
                level: "error",
                pluginId: params.pluginId,
                source: params.source,
                message: `provider "${params.providerId}" auth method duplicated id "${methodId}"`,
                pushDiagnostic: params.pushDiagnostic,
            });
            continue;
        }
        seenMethodIds.add(methodId);
        const wizardSetup = method.wizard;
        const wizard = wizardSetup
            ? normalizeProviderWizardSetup({
                providerId: params.providerId,
                pluginId: params.pluginId,
                source: params.source,
                auth: [{ ...method, id: methodId }],
                setup: wizardSetup,
                pushDiagnostic: params.pushDiagnostic,
            })
            : undefined;
        normalized.push({
            ...method,
            id: methodId,
            label: (0, string_coerce_js_1.normalizeOptionalString)(method.label) ?? methodId,
            ...((0, string_coerce_js_1.normalizeOptionalString)(method.hint)
                ? { hint: (0, string_coerce_js_1.normalizeOptionalString)(method.hint) }
                : {}),
            ...(wizard ? { wizard } : {}),
        });
    }
    return normalized;
}
function normalizeProviderWizard(params) {
    if (!params.wizard) {
        return undefined;
    }
    const hasAuthMethods = params.auth.length > 0;
    const normalizeSetup = () => {
        const setup = params.wizard?.setup;
        if (!setup) {
            return undefined;
        }
        return normalizeProviderWizardSetup({
            providerId: params.providerId,
            pluginId: params.pluginId,
            source: params.source,
            auth: params.auth,
            setup,
            pushDiagnostic: params.pushDiagnostic,
        });
    };
    const normalizeModelPicker = () => {
        const modelPicker = params.wizard?.modelPicker;
        if (!modelPicker) {
            return undefined;
        }
        if (!hasAuthMethods) {
            pushProviderDiagnostic({
                level: "warn",
                pluginId: params.pluginId,
                source: params.source,
                message: `provider "${params.providerId}" model-picker metadata ignored because it has no auth methods`,
                pushDiagnostic: params.pushDiagnostic,
            });
            return undefined;
        }
        return buildNormalizedModelPicker(modelPicker, resolveWizardMethodId({
            providerId: params.providerId,
            pluginId: params.pluginId,
            source: params.source,
            auth: params.auth,
            methodId: (0, string_coerce_js_1.normalizeOptionalString)(modelPicker.methodId),
            metadataKind: "model-picker",
            pushDiagnostic: params.pushDiagnostic,
        }));
    };
    const setup = normalizeSetup();
    const modelPicker = normalizeModelPicker();
    if (!setup && !modelPicker) {
        return undefined;
    }
    return {
        ...(setup ? { setup } : {}),
        ...(modelPicker ? { modelPicker } : {}),
    };
}
function normalizeRegisteredProvider(params) {
    const id = (0, string_coerce_js_1.normalizeOptionalString)(params.provider.id);
    if (!id) {
        pushProviderDiagnostic({
            level: "error",
            pluginId: params.pluginId,
            source: params.source,
            message: "provider registration missing id",
            pushDiagnostic: params.pushDiagnostic,
        });
        return null;
    }
    const auth = normalizeProviderAuthMethods({
        providerId: id,
        pluginId: params.pluginId,
        source: params.source,
        auth: params.provider.auth ?? [],
        pushDiagnostic: params.pushDiagnostic,
    });
    const docsPath = (0, string_coerce_js_1.normalizeOptionalString)(params.provider.docsPath);
    const aliases = normalizeTextList(params.provider.aliases);
    const deprecatedProfileIds = normalizeTextList(params.provider.deprecatedProfileIds);
    const oauthProfileIdRepairs = normalizeProviderOAuthProfileIdRepairs(params.provider.oauthProfileIdRepairs);
    const envVars = normalizeTextList(params.provider.envVars);
    const wizard = normalizeProviderWizard({
        providerId: id,
        pluginId: params.pluginId,
        source: params.source,
        auth,
        wizard: params.provider.wizard,
        pushDiagnostic: params.pushDiagnostic,
    });
    const catalog = params.provider.catalog;
    const discovery = params.provider.discovery;
    if (catalog && discovery) {
        pushProviderDiagnostic({
            level: "warn",
            pluginId: params.pluginId,
            source: params.source,
            message: `provider "${id}" registered both catalog and discovery; using catalog`,
            pushDiagnostic: params.pushDiagnostic,
        });
    }
    const { wizard: _ignoredWizard, docsPath: _ignoredDocsPath, aliases: _ignoredAliases, envVars: _ignoredEnvVars, catalog: _ignoredCatalog, discovery: _ignoredDiscovery, ...restProvider } = params.provider;
    return {
        ...restProvider,
        id,
        label: (0, string_coerce_js_1.normalizeOptionalString)(params.provider.label) ?? id,
        ...(docsPath ? { docsPath } : {}),
        ...(aliases ? { aliases } : {}),
        ...(deprecatedProfileIds ? { deprecatedProfileIds } : {}),
        ...(oauthProfileIdRepairs ? { oauthProfileIdRepairs } : {}),
        ...(envVars ? { envVars } : {}),
        auth,
        ...(catalog ? { catalog } : {}),
        ...(!catalog && discovery ? { discovery } : {}),
        ...(wizard ? { wizard } : {}),
    };
}
