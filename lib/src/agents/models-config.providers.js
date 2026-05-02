"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOllamaApiBase = exports.enforceSourceManagedProviderSecrets = exports.applyNativeStreamingUsageCompat = exports.normalizeProviders = exports.resolveImplicitProviders = void 0;
__exportStar(require("./models-config.providers.static.js"), exports);
var models_config_providers_implicit_js_1 = require("./models-config.providers.implicit.js");
Object.defineProperty(exports, "resolveImplicitProviders", { enumerable: true, get: function () { return models_config_providers_implicit_js_1.resolveImplicitProviders; } });
var models_config_providers_normalize_js_1 = require("./models-config.providers.normalize.js");
Object.defineProperty(exports, "normalizeProviders", { enumerable: true, get: function () { return models_config_providers_normalize_js_1.normalizeProviders; } });
var models_config_providers_policy_js_1 = require("./models-config.providers.policy.js");
Object.defineProperty(exports, "applyNativeStreamingUsageCompat", { enumerable: true, get: function () { return models_config_providers_policy_js_1.applyNativeStreamingUsageCompat; } });
var models_config_providers_source_managed_js_1 = require("./models-config.providers.source-managed.js");
Object.defineProperty(exports, "enforceSourceManagedProviderSecrets", { enumerable: true, get: function () { return models_config_providers_source_managed_js_1.enforceSourceManagedProviderSecrets; } });
var ollama_js_1 = require("../plugin-sdk/ollama.js");
Object.defineProperty(exports, "resolveOllamaApiBase", { enumerable: true, get: function () { return ollama_js_1.resolveOllamaApiBase; } });
