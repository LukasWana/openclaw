"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadModelRegistry = loadModelRegistry;
exports.toModelRow = toModelRow;
const model_suppression_js_1 = require("../../agents/model-suppression.js");
const list_errors_js_1 = require("./list.errors.js");
const list_model_row_js_1 = require("./list.model-row.js");
const list_runtime_js_1 = require("./list.runtime.js");
const shared_js_1 = require("./shared.js");
const hasAuthForProvider = (provider, cfg, authStore) => {
    if (!cfg || !authStore) {
        return false;
    }
    if ((0, list_runtime_js_1.listProfilesForProvider)(authStore, provider).length > 0) {
        return true;
    }
    if (provider === "amazon-bedrock" && (0, list_runtime_js_1.resolveAwsSdkEnvVarName)()) {
        return true;
    }
    if ((0, list_runtime_js_1.resolveEnvApiKey)(provider)) {
        return true;
    }
    if ((0, list_runtime_js_1.hasUsableCustomProviderApiKey)(cfg, provider)) {
        return true;
    }
    return false;
};
function createAvailabilityUnavailableError(message) {
    const err = new Error(message);
    err.code = list_errors_js_1.MODEL_AVAILABILITY_UNAVAILABLE_CODE;
    return err;
}
function normalizeAvailabilityError(err) {
    if ((0, list_errors_js_1.shouldFallbackToAuthHeuristics)(err) && err instanceof Error) {
        return err;
    }
    return createAvailabilityUnavailableError(`Model availability unavailable: getAvailable() failed.\n${(0, list_errors_js_1.formatErrorWithStack)(err)}`);
}
function validateAvailableModels(availableModels) {
    if (!Array.isArray(availableModels)) {
        throw createAvailabilityUnavailableError("Model availability unavailable: getAvailable() returned a non-array value.");
    }
    for (const model of availableModels) {
        if (!model ||
            typeof model !== "object" ||
            typeof model.provider !== "string" ||
            typeof model.id !== "string") {
            throw createAvailabilityUnavailableError("Model availability unavailable: getAvailable() returned invalid model entries.");
        }
    }
    return availableModels;
}
function loadAvailableModels(registry, cfg) {
    let availableModels;
    try {
        availableModels = registry.getAvailable();
    }
    catch (err) {
        throw normalizeAvailabilityError(err);
    }
    try {
        return validateAvailableModels(availableModels).filter((model) => !(0, model_suppression_js_1.shouldSuppressBuiltInModel)({
            provider: model.provider,
            id: model.id,
            baseUrl: model.baseUrl,
            config: cfg,
        }));
    }
    catch (err) {
        throw normalizeAvailabilityError(err);
    }
}
async function loadModelRegistry(cfg, _opts) {
    const agentDir = (0, list_runtime_js_1.resolveOpenClawAgentDir)();
    const authStorage = (0, list_runtime_js_1.discoverAuthStorage)(agentDir);
    const registry = (0, list_runtime_js_1.discoverModels)(authStorage, agentDir);
    const models = registry.getAll().filter((model) => !(0, model_suppression_js_1.shouldSuppressBuiltInModel)({
        provider: model.provider,
        id: model.id,
        baseUrl: model.baseUrl,
        config: cfg,
    }));
    let availableKeys;
    let availabilityErrorMessage;
    try {
        const availableModels = loadAvailableModels(registry, cfg);
        availableKeys = new Set(availableModels.map((model) => (0, shared_js_1.modelKey)(model.provider, model.id)));
    }
    catch (err) {
        if (!(0, list_errors_js_1.shouldFallbackToAuthHeuristics)(err)) {
            throw err;
        }
        // Some providers can report model-level availability as unavailable.
        // Fall back to provider-level auth heuristics when availability is undefined.
        availableKeys = undefined;
        if (!availabilityErrorMessage) {
            availabilityErrorMessage = (0, list_errors_js_1.formatErrorWithStack)(err);
        }
    }
    return { registry, models, availableKeys, availabilityErrorMessage };
}
function toModelRow(params) {
    return (0, list_model_row_js_1.toModelRow)({
        ...params,
        hasAuthForProvider: ({ provider, cfg, authStore }) => hasAuthForProvider(provider, cfg, authStore),
    });
}
