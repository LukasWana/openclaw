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
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.augmentModelCatalogWithProviderPlugins = augmentModelCatalogWithProviderPlugins;
exports.buildProviderAuthDoctorHintWithPlugin = buildProviderAuthDoctorHintWithPlugin;
exports.buildProviderMissingAuthMessageWithPlugin = buildProviderMissingAuthMessageWithPlugin;
exports.formatProviderAuthProfileApiKeyWithPlugin = formatProviderAuthProfileApiKeyWithPlugin;
exports.prepareProviderRuntimeAuth = prepareProviderRuntimeAuth;
exports.refreshProviderOAuthCredentialWithPlugin = refreshProviderOAuthCredentialWithPlugin;
let providerRuntimePromise;
async function loadProviderRuntime() {
    // Keep the heavy provider runtime behind an actual async boundary so callers
    // can import this wrapper eagerly without collapsing the lazy chunk.
    providerRuntimePromise ?? (providerRuntimePromise = Promise.resolve().then(() => __importStar(require("./provider-runtime.js"))));
    return providerRuntimePromise;
}
async function augmentModelCatalogWithProviderPlugins(...args) {
    const runtime = await loadProviderRuntime();
    return runtime.augmentModelCatalogWithProviderPlugins(...args);
}
async function buildProviderAuthDoctorHintWithPlugin(...args) {
    const runtime = await loadProviderRuntime();
    return runtime.buildProviderAuthDoctorHintWithPlugin(...args);
}
async function buildProviderMissingAuthMessageWithPlugin(...args) {
    const runtime = await loadProviderRuntime();
    return runtime.buildProviderMissingAuthMessageWithPlugin(...args);
}
async function formatProviderAuthProfileApiKeyWithPlugin(...args) {
    const runtime = await loadProviderRuntime();
    return runtime.formatProviderAuthProfileApiKeyWithPlugin(...args);
}
async function prepareProviderRuntimeAuth(...args) {
    const runtime = await loadProviderRuntime();
    return runtime.prepareProviderRuntimeAuth(...args);
}
async function refreshProviderOAuthCredentialWithPlugin(...args) {
    const runtime = await loadProviderRuntime();
    return runtime.refreshProviderOAuthCredentialWithPlugin(...args);
}
