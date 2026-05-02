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
exports.resetModelCatalogCacheForTest = resetModelCatalogCacheForTest;
exports.__setModelCatalogImportForTest = __setModelCatalogImportForTest;
exports.loadModelCatalog = loadModelCatalog;
exports.modelSupportsVision = modelSupportsVision;
exports.modelSupportsDocument = modelSupportsDocument;
exports.findModelInCatalog = findModelInCatalog;
const config_js_1 = require("../config/config.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const provider_runtime_runtime_js_1 = require("../plugins/provider-runtime.runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const agent_paths_js_1 = require("./agent-paths.js");
const models_config_js_1 = require("./models-config.js");
const provider_id_js_1 = require("./provider-id.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("model-catalog");
let modelCatalogPromise = null;
let hasLoggedModelCatalogError = false;
const defaultImportPiSdk = () => Promise.resolve().then(() => __importStar(require("./pi-model-discovery-runtime.js")));
let importPiSdk = defaultImportPiSdk;
let modelSuppressionPromise;
function shouldLogModelCatalogTiming() {
    return process.env.OPENCLAW_DEBUG_INGRESS_TIMING === "1";
}
function loadModelSuppression() {
    modelSuppressionPromise ?? (modelSuppressionPromise = Promise.resolve().then(() => __importStar(require("./model-suppression.runtime.js"))));
    return modelSuppressionPromise;
}
function resetModelCatalogCacheForTest() {
    modelCatalogPromise = null;
    hasLoggedModelCatalogError = false;
    importPiSdk = defaultImportPiSdk;
}
// Test-only escape hatch: allow mocking the dynamic import to simulate transient failures.
function __setModelCatalogImportForTest(loader) {
    importPiSdk = loader ?? defaultImportPiSdk;
}
function instantiatePiModelRegistry(piSdk, authStorage, modelsFile) {
    const Registry = piSdk.ModelRegistry;
    if (typeof Registry.create === "function") {
        return Registry.create(authStorage, modelsFile);
    }
    return new Registry(authStorage, modelsFile);
}
async function loadModelCatalog(params) {
    if (params?.useCache === false) {
        modelCatalogPromise = null;
    }
    if (modelCatalogPromise) {
        return modelCatalogPromise;
    }
    modelCatalogPromise = (async () => {
        const models = [];
        const timingEnabled = shouldLogModelCatalogTiming();
        const startMs = timingEnabled ? Date.now() : 0;
        const logStage = (stage, extra) => {
            if (!timingEnabled) {
                return;
            }
            const suffix = extra ? ` ${extra}` : "";
            log.info(`model-catalog stage=${stage} elapsedMs=${Date.now() - startMs}${suffix}`);
        };
        const sortModels = (entries) => entries.sort((a, b) => {
            const p = a.provider.localeCompare(b.provider);
            if (p !== 0) {
                return p;
            }
            return a.name.localeCompare(b.name);
        });
        try {
            const cfg = params?.config ?? (0, config_js_1.loadConfig)();
            await (0, models_config_js_1.ensureOpenClawModelsJson)(cfg);
            logStage("models-json-ready");
            // IMPORTANT: keep the dynamic import *inside* the try/catch.
            // If this fails once (e.g. during a pnpm install that temporarily swaps node_modules),
            // we must not poison the cache with a rejected promise (otherwise all channel handlers
            // will keep failing until restart).
            const piSdk = await importPiSdk();
            logStage("pi-sdk-imported");
            const agentDir = (0, agent_paths_js_1.resolveOpenClawAgentDir)();
            const { shouldSuppressBuiltInModel } = await loadModelSuppression();
            logStage("catalog-deps-ready");
            const { join } = await Promise.resolve().then(() => __importStar(require("node:path")));
            const authStorage = piSdk.discoverAuthStorage(agentDir);
            logStage("auth-storage-ready");
            const registry = instantiatePiModelRegistry(piSdk, authStorage, join(agentDir, "models.json"));
            logStage("registry-ready");
            const entries = Array.isArray(registry) ? registry : registry.getAll();
            logStage("registry-read", `entries=${entries.length}`);
            for (const entry of entries) {
                const id = (0, string_coerce_js_1.normalizeOptionalString)(entry?.id) ?? "";
                if (!id) {
                    continue;
                }
                const provider = (0, string_coerce_js_1.normalizeOptionalString)(entry?.provider) ?? "";
                if (!provider) {
                    continue;
                }
                if (shouldSuppressBuiltInModel({ provider, id, config: cfg })) {
                    continue;
                }
                const name = (0, string_coerce_js_1.normalizeOptionalString)(entry?.name ?? id) || id;
                const contextWindow = typeof entry?.contextWindow === "number" && entry.contextWindow > 0
                    ? entry.contextWindow
                    : undefined;
                const reasoning = typeof entry?.reasoning === "boolean" ? entry.reasoning : undefined;
                const input = Array.isArray(entry?.input) ? entry.input : undefined;
                models.push({ id, name, provider, contextWindow, reasoning, input });
            }
            const supplemental = await (0, provider_runtime_runtime_js_1.augmentModelCatalogWithProviderPlugins)({
                config: cfg,
                env: process.env,
                context: {
                    config: cfg,
                    agentDir,
                    env: process.env,
                    entries: [...models],
                },
            });
            if (supplemental.length > 0) {
                const seen = new Set(models.map((entry) => `${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry.provider)}::${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry.id)}`));
                for (const entry of supplemental) {
                    const key = `${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry.provider)}::${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry.id)}`;
                    if (seen.has(key)) {
                        continue;
                    }
                    models.push(entry);
                    seen.add(key);
                }
            }
            logStage("plugin-models-merged", `entries=${models.length}`);
            if (models.length === 0) {
                // If we found nothing, don't cache this result so we can try again.
                modelCatalogPromise = null;
            }
            const sorted = sortModels(models);
            logStage("complete", `entries=${sorted.length}`);
            return sorted;
        }
        catch (error) {
            if (!hasLoggedModelCatalogError) {
                hasLoggedModelCatalogError = true;
                log.warn(`Failed to load model catalog: ${String(error)}`);
            }
            // Don't poison the cache on transient dependency/filesystem issues.
            modelCatalogPromise = null;
            if (models.length > 0) {
                return sortModels(models);
            }
            return [];
        }
    })();
    return modelCatalogPromise;
}
/**
 * Check if a model supports image input based on its catalog entry.
 */
function modelSupportsVision(entry) {
    return entry?.input?.includes("image") ?? false;
}
/**
 * Check if a model supports native document/PDF input based on its catalog entry.
 */
function modelSupportsDocument(entry) {
    return entry?.input?.includes("document") ?? false;
}
/**
 * Find a model in the catalog by provider and model ID.
 */
function findModelInCatalog(catalog, provider, modelId) {
    const normalizedProvider = (0, provider_id_js_1.normalizeProviderId)(provider);
    const normalizedModelId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId);
    return catalog.find((entry) => (0, provider_id_js_1.normalizeProviderId)(entry.provider) === normalizedProvider &&
        (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry.id) === normalizedModelId);
}
