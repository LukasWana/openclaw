"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveManagerRuntimeCapabilities = resolveManagerRuntimeCapabilities;
exports.applyManagerRuntimeControls = applyManagerRuntimeControls;
const errors_js_1 = require("../runtime/errors.js");
const manager_utils_js_1 = require("./manager.utils.js");
const runtime_options_js_1 = require("./runtime-options.js");
async function resolveManagerRuntimeCapabilities(params) {
    let reported;
    if (params.runtime.getCapabilities) {
        reported = await (0, errors_js_1.withAcpRuntimeErrorBoundary)({
            run: async () => await params.runtime.getCapabilities({ handle: params.handle }),
            fallbackCode: "ACP_TURN_FAILED",
            fallbackMessage: "Could not read ACP runtime capabilities.",
        });
    }
    const controls = new Set(reported?.controls ?? []);
    if (params.runtime.setMode) {
        controls.add("session/set_mode");
    }
    if (params.runtime.setConfigOption) {
        controls.add("session/set_config_option");
    }
    if (params.runtime.getStatus) {
        controls.add("session/status");
    }
    const normalizedKeys = (reported?.configOptionKeys ?? [])
        .map((entry) => (0, runtime_options_js_1.normalizeText)(entry))
        .filter(Boolean);
    return {
        controls: [...controls].toSorted(),
        ...(normalizedKeys.length > 0 ? { configOptionKeys: normalizedKeys } : {}),
    };
}
async function applyManagerRuntimeControls(params) {
    const options = (0, runtime_options_js_1.resolveRuntimeOptionsFromMeta)(params.meta);
    const signature = (0, runtime_options_js_1.buildRuntimeControlSignature)(options);
    const cached = params.getCachedRuntimeState(params.sessionKey);
    if (cached?.appliedControlSignature === signature) {
        return;
    }
    const capabilities = await resolveManagerRuntimeCapabilities({
        runtime: params.runtime,
        handle: params.handle,
    });
    const backend = params.handle.backend || params.meta.backend;
    const runtimeMode = (0, runtime_options_js_1.normalizeText)(options.runtimeMode);
    const configOptions = (0, runtime_options_js_1.buildRuntimeConfigOptionPairs)(options);
    const advertisedKeys = new Set((capabilities.configOptionKeys ?? [])
        .map((entry) => (0, runtime_options_js_1.normalizeText)(entry))
        .filter(Boolean));
    await (0, errors_js_1.withAcpRuntimeErrorBoundary)({
        run: async () => {
            if (runtimeMode) {
                if (!capabilities.controls.includes("session/set_mode") || !params.runtime.setMode) {
                    throw (0, manager_utils_js_1.createUnsupportedControlError)({
                        backend,
                        control: "session/set_mode",
                    });
                }
                await params.runtime.setMode({
                    handle: params.handle,
                    mode: runtimeMode,
                });
            }
            if (configOptions.length > 0) {
                if (!capabilities.controls.includes("session/set_config_option") ||
                    !params.runtime.setConfigOption) {
                    throw (0, manager_utils_js_1.createUnsupportedControlError)({
                        backend,
                        control: "session/set_config_option",
                    });
                }
                for (const [key, value] of configOptions) {
                    if (advertisedKeys.size > 0 && !advertisedKeys.has(key)) {
                        throw new errors_js_1.AcpRuntimeError("ACP_BACKEND_UNSUPPORTED_CONTROL", `ACP backend "${backend}" does not accept config key "${key}".`);
                    }
                    await params.runtime.setConfigOption({
                        handle: params.handle,
                        key,
                        value,
                    });
                }
            }
        },
        fallbackCode: "ACP_TURN_FAILED",
        fallbackMessage: "Could not apply ACP runtime options before turn execution.",
    });
    if (cached) {
        cached.appliedControlSignature = signature;
    }
}
