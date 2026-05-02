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
exports.modelsListCommand = modelsListCommand;
const model_selection_js_1 = require("../../agents/model-selection.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const list_configured_js_1 = require("./list.configured.js");
const list_errors_js_1 = require("./list.errors.js");
const list_rows_js_1 = require("./list.rows.js");
const list_table_js_1 = require("./list.table.js");
const load_config_js_1 = require("./load-config.js");
const shared_js_1 = require("./shared.js");
async function modelsListCommand(opts, runtime) {
    (0, shared_js_1.ensureFlagCompatibility)(opts);
    const { ensureAuthProfileStore, ensureOpenClawModelsJson } = await Promise.resolve().then(() => __importStar(require("./list.runtime.js")));
    const { sourceConfig, resolvedConfig: cfg } = await (0, load_config_js_1.loadModelsConfigWithSource)({
        commandName: "models list",
        runtime,
    });
    const authStore = ensureAuthProfileStore();
    const providerFilter = (() => {
        const raw = opts.provider?.trim();
        if (!raw) {
            return undefined;
        }
        const parsed = (0, model_selection_js_1.parseModelRef)(`${raw}/_`, shared_js_1.DEFAULT_PROVIDER);
        return parsed?.provider ?? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    })();
    let modelRegistry;
    let discoveredKeys = new Set();
    let availableKeys;
    let availabilityErrorMessage;
    try {
        // Keep command behavior explicit: sync models.json from the source config
        // before building the read-only model registry view.
        await ensureOpenClawModelsJson(sourceConfig ?? cfg);
        const loaded = await (0, list_rows_js_1.loadListModelRegistry)(cfg, { sourceConfig });
        modelRegistry = loaded.registry;
        discoveredKeys = loaded.discoveredKeys;
        availableKeys = loaded.availableKeys;
        availabilityErrorMessage = loaded.availabilityErrorMessage;
    }
    catch (err) {
        runtime.error(`Model registry unavailable:\n${(0, list_errors_js_1.formatErrorWithStack)(err)}`);
        process.exitCode = 1;
        return;
    }
    if (availabilityErrorMessage !== undefined) {
        runtime.error(`Model availability lookup failed; falling back to auth heuristics for discovered models: ${availabilityErrorMessage}`);
    }
    const { entries } = (0, list_configured_js_1.resolveConfiguredEntries)(cfg);
    const configuredByKey = new Map(entries.map((entry) => [entry.key, entry]));
    const rows = [];
    const rowContext = {
        cfg,
        authStore,
        availableKeys,
        configuredByKey,
        discoveredKeys,
        filter: {
            provider: providerFilter,
            local: opts.local,
        },
    };
    if (opts.all) {
        const seenKeys = (0, list_rows_js_1.appendDiscoveredRows)({
            rows,
            models: modelRegistry?.getAll() ?? [],
            context: rowContext,
        });
        if (modelRegistry) {
            await (0, list_rows_js_1.appendCatalogSupplementRows)({
                rows,
                modelRegistry,
                context: rowContext,
                seenKeys,
            });
        }
    }
    else {
        const registry = modelRegistry;
        if (!registry) {
            runtime.error("Model registry unavailable.");
            process.exitCode = 1;
            return;
        }
        (0, list_rows_js_1.appendConfiguredRows)({
            rows,
            entries,
            modelRegistry: registry,
            context: rowContext,
        });
    }
    if (rows.length === 0) {
        runtime.log("No models found.");
        return;
    }
    (0, list_table_js_1.printModelTable)(rows, runtime, opts);
}
