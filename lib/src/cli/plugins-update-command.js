"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runPluginUpdateCommand = runPluginUpdateCommand;
const config_js_1 = require("../config/config.js");
const update_js_1 = require("../hooks/update.js");
const update_js_2 = require("../plugins/update.js");
const runtime_js_1 = require("../runtime.js");
const theme_js_1 = require("../terminal/theme.js");
const plugins_update_selection_js_1 = require("./plugins-update-selection.js");
const prompt_js_1 = require("./prompt.js");
async function runPluginUpdateCommand(params) {
    const sourceSnapshotPromise = (0, config_js_1.readConfigFileSnapshot)().catch(() => null);
    const cfg = (0, config_js_1.loadConfig)();
    const logger = {
        info: (msg) => runtime_js_1.defaultRuntime.log(msg),
        warn: (msg) => runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(msg)),
    };
    const pluginSelection = (0, plugins_update_selection_js_1.resolvePluginUpdateSelection)({
        installs: cfg.plugins?.installs ?? {},
        rawId: params.id,
        all: params.opts.all,
    });
    const hookSelection = (0, plugins_update_selection_js_1.resolveHookPackUpdateSelection)({
        installs: cfg.hooks?.internal?.installs ?? {},
        rawId: params.id,
        all: params.opts.all,
    });
    if (pluginSelection.pluginIds.length === 0 && hookSelection.hookIds.length === 0) {
        if (params.opts.all) {
            runtime_js_1.defaultRuntime.log("No tracked plugins or hook packs to update.");
            return;
        }
        runtime_js_1.defaultRuntime.error("Provide a plugin or hook-pack id, or use --all.");
        return runtime_js_1.defaultRuntime.exit(1);
    }
    const pluginResult = await (0, update_js_2.updateNpmInstalledPlugins)({
        config: cfg,
        pluginIds: pluginSelection.pluginIds,
        specOverrides: pluginSelection.specOverrides,
        dryRun: params.opts.dryRun,
        dangerouslyForceUnsafeInstall: params.opts.dangerouslyForceUnsafeInstall,
        logger,
        onIntegrityDrift: async (drift) => {
            const specLabel = drift.resolvedSpec ?? drift.spec;
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(`Integrity drift detected for "${drift.pluginId}" (${specLabel})` +
                `\nExpected: ${drift.expectedIntegrity}` +
                `\nActual:   ${drift.actualIntegrity}`));
            if (drift.dryRun) {
                return true;
            }
            return await (0, prompt_js_1.promptYesNo)(`Continue updating "${drift.pluginId}" with this artifact?`);
        },
    });
    const hookResult = await (0, update_js_1.updateNpmInstalledHookPacks)({
        config: pluginResult.config,
        hookIds: hookSelection.hookIds,
        specOverrides: hookSelection.specOverrides,
        dryRun: params.opts.dryRun,
        logger,
        onIntegrityDrift: async (drift) => {
            const specLabel = drift.resolvedSpec ?? drift.spec;
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(`Integrity drift detected for hook pack "${drift.hookId}" (${specLabel})` +
                `\nExpected: ${drift.expectedIntegrity}` +
                `\nActual:   ${drift.actualIntegrity}`));
            if (drift.dryRun) {
                return true;
            }
            return await (0, prompt_js_1.promptYesNo)(`Continue updating hook pack "${drift.hookId}" with this artifact?`);
        },
    });
    for (const outcome of pluginResult.outcomes) {
        if (outcome.status === "error") {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.error(outcome.message));
            continue;
        }
        if (outcome.status === "skipped") {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(outcome.message));
            continue;
        }
        runtime_js_1.defaultRuntime.log(outcome.message);
    }
    for (const outcome of hookResult.outcomes) {
        if (outcome.status === "error") {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.error(outcome.message));
            continue;
        }
        if (outcome.status === "skipped") {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(outcome.message));
            continue;
        }
        runtime_js_1.defaultRuntime.log(outcome.message);
    }
    if (!params.opts.dryRun && (pluginResult.changed || hookResult.changed)) {
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: hookResult.config,
            baseHash: (await sourceSnapshotPromise)?.hash,
        });
        runtime_js_1.defaultRuntime.log("Restart the gateway to load plugins and hooks.");
    }
}
