"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCodexNativeWebSearchConfig = exports.describeCodexNativeWebSearch = void 0;
exports.isCodexNativeSearchEligibleModel = isCodexNativeSearchEligibleModel;
exports.hasCodexNativeWebSearchTool = hasCodexNativeWebSearchTool;
exports.hasAvailableCodexAuth = hasAvailableCodexAuth;
exports.resolveCodexNativeSearchActivation = resolveCodexNativeSearchActivation;
exports.buildCodexNativeWebSearchTool = buildCodexNativeWebSearchTool;
exports.patchCodexNativeWebSearchPayload = patchCodexNativeWebSearchPayload;
exports.shouldSuppressManagedWebSearchTool = shouldSuppressManagedWebSearchTool;
exports.isCodexNativeWebSearchRelevant = isCodexNativeWebSearchRelevant;
const utils_js_1 = require("../utils.js");
const auth_profiles_js_1 = require("./auth-profiles.js");
const codex_native_web_search_shared_js_1 = require("./codex-native-web-search.shared.js");
const model_selection_js_1 = require("./model-selection.js");
var codex_native_web_search_shared_js_2 = require("./codex-native-web-search.shared.js");
Object.defineProperty(exports, "describeCodexNativeWebSearch", { enumerable: true, get: function () { return codex_native_web_search_shared_js_2.describeCodexNativeWebSearch; } });
Object.defineProperty(exports, "resolveCodexNativeWebSearchConfig", { enumerable: true, get: function () { return codex_native_web_search_shared_js_2.resolveCodexNativeWebSearchConfig; } });
function isCodexNativeSearchEligibleModel(params) {
    return params.modelProvider === "openai-codex" || params.modelApi === "openai-codex-responses";
}
function hasCodexNativeWebSearchTool(tools) {
    if (!Array.isArray(tools)) {
        return false;
    }
    return tools.some((tool) => (0, utils_js_1.isRecord)(tool) && typeof tool.type === "string" && tool.type === "web_search");
}
function hasAvailableCodexAuth(params) {
    if (Object.values(params.config?.auth?.profiles ?? {}).some((profile) => (0, utils_js_1.isRecord)(profile) && profile.provider === "openai-codex")) {
        return true;
    }
    if (params.agentDir) {
        try {
            if ((0, auth_profiles_js_1.listProfilesForProvider)((0, auth_profiles_js_1.ensureAuthProfileStore)(params.agentDir), "openai-codex").length > 0) {
                return true;
            }
        }
        catch {
            // Fall back to config-based detection below.
        }
    }
    return false;
}
function resolveCodexNativeSearchActivation(params) {
    const globalWebSearchEnabled = params.config?.tools?.web?.search?.enabled !== false;
    const codexConfig = (0, codex_native_web_search_shared_js_1.resolveCodexNativeWebSearchConfig)(params.config);
    const nativeEligible = isCodexNativeSearchEligibleModel(params);
    const hasRequiredAuth = params.modelProvider !== "openai-codex" || hasAvailableCodexAuth(params);
    if (!globalWebSearchEnabled) {
        return {
            globalWebSearchEnabled,
            codexNativeEnabled: codexConfig.enabled,
            codexMode: codexConfig.mode,
            nativeEligible,
            hasRequiredAuth,
            state: "managed_only",
            inactiveReason: "globally_disabled",
        };
    }
    if (!codexConfig.enabled) {
        return {
            globalWebSearchEnabled,
            codexNativeEnabled: false,
            codexMode: codexConfig.mode,
            nativeEligible,
            hasRequiredAuth,
            state: "managed_only",
            inactiveReason: "codex_not_enabled",
        };
    }
    if (!nativeEligible) {
        return {
            globalWebSearchEnabled,
            codexNativeEnabled: true,
            codexMode: codexConfig.mode,
            nativeEligible: false,
            hasRequiredAuth,
            state: "managed_only",
            inactiveReason: "model_not_eligible",
        };
    }
    if (!hasRequiredAuth) {
        return {
            globalWebSearchEnabled,
            codexNativeEnabled: true,
            codexMode: codexConfig.mode,
            nativeEligible: true,
            hasRequiredAuth: false,
            state: "managed_only",
            inactiveReason: "codex_auth_missing",
        };
    }
    return {
        globalWebSearchEnabled,
        codexNativeEnabled: true,
        codexMode: codexConfig.mode,
        nativeEligible: true,
        hasRequiredAuth: true,
        state: "native_active",
    };
}
function buildCodexNativeWebSearchTool(config) {
    const nativeConfig = (0, codex_native_web_search_shared_js_1.resolveCodexNativeWebSearchConfig)(config);
    const tool = {
        type: "web_search",
        external_web_access: nativeConfig.mode === "live",
    };
    if (nativeConfig.allowedDomains) {
        tool.filters = {
            allowed_domains: nativeConfig.allowedDomains,
        };
    }
    if (nativeConfig.contextSize) {
        tool.search_context_size = nativeConfig.contextSize;
    }
    if (nativeConfig.userLocation) {
        tool.user_location = {
            type: "approximate",
            ...nativeConfig.userLocation,
        };
    }
    return tool;
}
function patchCodexNativeWebSearchPayload(params) {
    if (!(0, utils_js_1.isRecord)(params.payload)) {
        return { status: "payload_not_object" };
    }
    const payload = params.payload;
    if (hasCodexNativeWebSearchTool(payload.tools)) {
        return { status: "native_tool_already_present" };
    }
    const tools = Array.isArray(payload.tools) ? [...payload.tools] : [];
    tools.push(buildCodexNativeWebSearchTool(params.config));
    payload.tools = tools;
    return { status: "injected" };
}
function shouldSuppressManagedWebSearchTool(params) {
    return resolveCodexNativeSearchActivation(params).state === "native_active";
}
function isCodexNativeWebSearchRelevant(params) {
    if ((0, codex_native_web_search_shared_js_1.resolveCodexNativeWebSearchConfig)(params.config).enabled) {
        return true;
    }
    if (hasAvailableCodexAuth(params)) {
        return true;
    }
    const defaultModel = (0, model_selection_js_1.resolveDefaultModelForAgent)({
        cfg: params.config,
        agentId: params.agentId,
    });
    const configuredProvider = params.config.models?.providers?.[defaultModel.provider];
    const configuredModelApi = configuredProvider?.models?.find((candidate) => candidate.id === defaultModel.model)?.api;
    return isCodexNativeSearchEligibleModel({
        modelProvider: defaultModel.provider,
        modelApi: configuredModelApi ?? configuredProvider?.api,
    });
}
