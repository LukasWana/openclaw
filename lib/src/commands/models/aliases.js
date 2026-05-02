"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modelsAliasesListCommand = modelsAliasesListCommand;
exports.modelsAliasesAddCommand = modelsAliasesAddCommand;
exports.modelsAliasesRemoveCommand = modelsAliasesRemoveCommand;
const logging_js_1 = require("../../config/logging.js");
const runtime_js_1 = require("../../runtime.js");
const load_config_js_1 = require("./load-config.js");
const shared_js_1 = require("./shared.js");
async function modelsAliasesListCommand(opts, runtime) {
    (0, shared_js_1.ensureFlagCompatibility)(opts);
    const cfg = await (0, load_config_js_1.loadModelsConfig)({ commandName: "models aliases list", runtime });
    const models = cfg.agents?.defaults?.models ?? {};
    const aliases = Object.entries(models).reduce((acc, [modelKey, entry]) => {
        const alias = entry?.alias?.trim();
        if (alias) {
            acc[alias] = modelKey;
        }
        return acc;
    }, {});
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, { aliases });
        return;
    }
    if (opts.plain) {
        for (const [alias, target] of Object.entries(aliases)) {
            runtime.log(`${alias} ${target}`);
        }
        return;
    }
    runtime.log(`Aliases (${Object.keys(aliases).length}):`);
    if (Object.keys(aliases).length === 0) {
        runtime.log("- none");
        return;
    }
    for (const [alias, target] of Object.entries(aliases)) {
        runtime.log(`- ${alias} -> ${target}`);
    }
}
async function modelsAliasesAddCommand(aliasRaw, modelRaw, runtime) {
    const alias = (0, shared_js_1.normalizeAlias)(aliasRaw);
    const cfg = await (0, load_config_js_1.loadModelsConfig)({ commandName: "models aliases add", runtime });
    const resolved = (0, shared_js_1.resolveModelTarget)({ raw: modelRaw, cfg });
    const _updated = await (0, shared_js_1.updateConfig)((cfg) => {
        const modelKey = `${resolved.provider}/${resolved.model}`;
        const nextModels = { ...cfg.agents?.defaults?.models };
        for (const [key, entry] of Object.entries(nextModels)) {
            const existing = entry?.alias?.trim();
            if (existing && existing === alias && key !== modelKey) {
                throw new Error(`Alias ${alias} already points to ${key}.`);
            }
        }
        const existing = nextModels[modelKey] ?? {};
        nextModels[modelKey] = { ...existing, alias };
        return {
            ...cfg,
            agents: {
                ...cfg.agents,
                defaults: {
                    ...cfg.agents?.defaults,
                    models: nextModels,
                },
            },
        };
    });
    (0, logging_js_1.logConfigUpdated)(runtime);
    runtime.log(`Alias ${alias} -> ${resolved.provider}/${resolved.model}`);
}
async function modelsAliasesRemoveCommand(aliasRaw, runtime) {
    const alias = (0, shared_js_1.normalizeAlias)(aliasRaw);
    const updated = await (0, shared_js_1.updateConfig)((cfg) => {
        const nextModels = { ...cfg.agents?.defaults?.models };
        let found = false;
        for (const [key, entry] of Object.entries(nextModels)) {
            if (entry?.alias?.trim() === alias) {
                nextModels[key] = { ...entry, alias: undefined };
                found = true;
                break;
            }
        }
        if (!found) {
            throw new Error(`Alias not found: ${alias}`);
        }
        return {
            ...cfg,
            agents: {
                ...cfg.agents,
                defaults: {
                    ...cfg.agents?.defaults,
                    models: nextModels,
                },
            },
        };
    });
    (0, logging_js_1.logConfigUpdated)(runtime);
    if (!updated.agents?.defaults?.models ||
        Object.values(updated.agents.defaults.models).every((entry) => !entry?.alias?.trim())) {
        runtime.log("No aliases configured.");
    }
}
