"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeStrictOpenAIJsonSchema = normalizeStrictOpenAIJsonSchema;
exports.normalizeOpenAIStrictToolParameters = normalizeOpenAIStrictToolParameters;
exports.isStrictOpenAIJsonSchemaCompatible = isStrictOpenAIJsonSchemaCompatible;
exports.resolveOpenAIStrictToolFlagForInventory = resolveOpenAIStrictToolFlagForInventory;
exports.resolvesToNativeOpenAIStrictTools = resolvesToNativeOpenAIStrictTools;
exports.resolveOpenAIStrictToolSetting = resolveOpenAIStrictToolSetting;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const pi_tools_schema_js_1 = require("./pi-tools.schema.js");
const provider_attribution_js_1 = require("./provider-attribution.js");
const optionalString = string_coerce_js_1.readStringValue;
function normalizeStrictOpenAIJsonSchema(schema) {
    return normalizeStrictOpenAIJsonSchemaRecursive((0, pi_tools_schema_js_1.normalizeToolParameterSchema)(schema ?? {}));
}
function normalizeStrictOpenAIJsonSchemaRecursive(schema) {
    if (Array.isArray(schema)) {
        let changed = false;
        const normalized = schema.map((entry) => {
            const next = normalizeStrictOpenAIJsonSchemaRecursive(entry);
            changed || (changed = next !== entry);
            return next;
        });
        return changed ? normalized : schema;
    }
    if (!schema || typeof schema !== "object") {
        return schema;
    }
    const record = schema;
    let changed = false;
    const normalized = {};
    for (const [key, value] of Object.entries(record)) {
        const next = normalizeStrictOpenAIJsonSchemaRecursive(value);
        normalized[key] = next;
        changed || (changed = next !== value);
    }
    if (normalized.type === "object") {
        const properties = normalized.properties &&
            typeof normalized.properties === "object" &&
            !Array.isArray(normalized.properties)
            ? normalized.properties
            : undefined;
        if (properties && Object.keys(properties).length === 0 && !Array.isArray(normalized.required)) {
            normalized.required = [];
            changed = true;
        }
    }
    return changed ? normalized : schema;
}
function normalizeOpenAIStrictToolParameters(schema, strict) {
    if (!strict) {
        return (0, pi_tools_schema_js_1.normalizeToolParameterSchema)(schema ?? {});
    }
    return normalizeStrictOpenAIJsonSchema(schema);
}
function isStrictOpenAIJsonSchemaCompatible(schema) {
    return isStrictOpenAIJsonSchemaCompatibleRecursive(normalizeStrictOpenAIJsonSchema(schema));
}
function isStrictOpenAIJsonSchemaCompatibleRecursive(schema) {
    if (Array.isArray(schema)) {
        return schema.every((entry) => isStrictOpenAIJsonSchemaCompatibleRecursive(entry));
    }
    if (!schema || typeof schema !== "object") {
        return true;
    }
    const record = schema;
    if ("anyOf" in record || "oneOf" in record || "allOf" in record) {
        return false;
    }
    if (Array.isArray(record.type)) {
        return false;
    }
    if (record.type === "object" && record.additionalProperties !== false) {
        return false;
    }
    if (record.type === "object") {
        const properties = record.properties &&
            typeof record.properties === "object" &&
            !Array.isArray(record.properties)
            ? record.properties
            : {};
        const required = Array.isArray(record.required)
            ? record.required.filter((entry) => typeof entry === "string")
            : undefined;
        if (!required) {
            return false;
        }
        const requiredSet = new Set(required);
        if (Object.keys(properties).some((key) => !requiredSet.has(key))) {
            return false;
        }
    }
    return Object.entries(record).every(([key, entry]) => {
        if (key === "properties" && entry && typeof entry === "object" && !Array.isArray(entry)) {
            return Object.values(entry).every((value) => isStrictOpenAIJsonSchemaCompatibleRecursive(value));
        }
        return isStrictOpenAIJsonSchemaCompatibleRecursive(entry);
    });
}
function resolveOpenAIStrictToolFlagForInventory(tools, strict) {
    if (strict !== true) {
        return strict === false ? false : undefined;
    }
    return tools.every((tool) => isStrictOpenAIJsonSchemaCompatible(tool.parameters));
}
function resolvesToNativeOpenAIStrictTools(model, transport) {
    const capabilities = (0, provider_attribution_js_1.resolveProviderRequestCapabilities)({
        provider: optionalString(model.provider),
        api: optionalString(model.api),
        baseUrl: optionalString(model.baseUrl),
        capability: "llm",
        transport,
        modelId: optionalString(model.id),
        compat: model.compat && typeof model.compat === "object"
            ? model.compat
            : undefined,
    });
    if (!capabilities.usesKnownNativeOpenAIRoute) {
        return false;
    }
    return (capabilities.provider === "openai" ||
        capabilities.provider === "openai-codex" ||
        capabilities.provider === "azure-openai" ||
        capabilities.provider === "azure-openai-responses");
}
function resolveOpenAIStrictToolSetting(model, options) {
    if (resolvesToNativeOpenAIStrictTools(model, options?.transport ?? "stream")) {
        return true;
    }
    if (options?.supportsStrictMode) {
        return false;
    }
    return undefined;
}
