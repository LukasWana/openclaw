"use strict";
/**
 * Global Plugin Hook Runner
 *
 * Singleton hook runner that's initialized when plugins are loaded
 * and can be called from anywhere in the codebase.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.initializeGlobalHookRunner = initializeGlobalHookRunner;
exports.getGlobalHookRunner = getGlobalHookRunner;
exports.getGlobalPluginRegistry = getGlobalPluginRegistry;
exports.hasGlobalHooks = hasGlobalHooks;
exports.runGlobalGatewayStopSafely = runGlobalGatewayStopSafely;
exports.resetGlobalHookRunner = resetGlobalHookRunner;
const subsystem_js_1 = require("../logging/subsystem.js");
const global_singleton_js_1 = require("../shared/global-singleton.js");
const hooks_js_1 = require("./hooks.js");
const hookRunnerGlobalStateKey = Symbol.for("openclaw.plugins.hook-runner-global-state");
const getState = () => (0, global_singleton_js_1.resolveGlobalSingleton)(hookRunnerGlobalStateKey, () => ({
    hookRunner: null,
    registry: null,
}));
const getLog = () => (0, subsystem_js_1.createSubsystemLogger)("plugins");
/**
 * Initialize the global hook runner with a plugin registry.
 * Called once when plugins are loaded during gateway startup.
 */
function initializeGlobalHookRunner(registry) {
    const state = getState();
    const log = getLog();
    state.registry = registry;
    state.hookRunner = (0, hooks_js_1.createHookRunner)(registry, {
        logger: {
            debug: (msg) => log.debug(msg),
            warn: (msg) => log.warn(msg),
            error: (msg) => log.error(msg),
        },
        catchErrors: true,
        failurePolicyByHook: {
            before_tool_call: "fail-closed",
        },
    });
    const hookCount = registry.hooks.length;
    if (hookCount > 0) {
        log.debug(`hook runner initialized with ${hookCount} registered hooks`);
    }
}
/**
 * Get the global hook runner.
 * Returns null if plugins haven't been loaded yet.
 */
function getGlobalHookRunner() {
    return getState().hookRunner;
}
/**
 * Get the global plugin registry.
 * Returns null if plugins haven't been loaded yet.
 */
function getGlobalPluginRegistry() {
    return getState().registry;
}
/**
 * Check if any hooks are registered for a given hook name.
 */
function hasGlobalHooks(hookName) {
    return getState().hookRunner?.hasHooks(hookName) ?? false;
}
async function runGlobalGatewayStopSafely(params) {
    const log = getLog();
    const hookRunner = getGlobalHookRunner();
    if (!hookRunner?.hasHooks("gateway_stop")) {
        return;
    }
    try {
        await hookRunner.runGatewayStop(params.event, params.ctx);
    }
    catch (err) {
        if (params.onError) {
            params.onError(err);
            return;
        }
        log.warn(`gateway_stop hook failed: ${String(err)}`);
    }
}
/**
 * Reset the global hook runner (for testing).
 */
function resetGlobalHookRunner() {
    const state = getState();
    state.hookRunner = null;
    state.registry = null;
}
