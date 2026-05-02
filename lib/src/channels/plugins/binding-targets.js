"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureConfiguredBindingTargetReady = ensureConfiguredBindingTargetReady;
exports.resetConfiguredBindingTargetInPlace = resetConfiguredBindingTargetInPlace;
exports.ensureConfiguredBindingTargetSession = ensureConfiguredBindingTargetSession;
const stateful_target_builtins_js_1 = require("./stateful-target-builtins.js");
const stateful_target_drivers_js_1 = require("./stateful-target-drivers.js");
async function ensureConfiguredBindingTargetReady(params) {
    if (!params.bindingResolution) {
        return { ok: true };
    }
    const driverId = params.bindingResolution.statefulTarget.driverId;
    let driver = (0, stateful_target_drivers_js_1.getStatefulBindingTargetDriver)(driverId);
    if (!driver && (0, stateful_target_builtins_js_1.isStatefulTargetBuiltinDriverId)(driverId)) {
        await (0, stateful_target_builtins_js_1.ensureStatefulTargetBuiltinsRegistered)();
        driver = (0, stateful_target_drivers_js_1.getStatefulBindingTargetDriver)(driverId);
    }
    if (!driver) {
        return {
            ok: false,
            error: `Configured binding target driver unavailable: ${driverId}`,
        };
    }
    return await driver.ensureReady({
        cfg: params.cfg,
        bindingResolution: params.bindingResolution,
    });
}
async function resetConfiguredBindingTargetInPlace(params) {
    let resolved = (0, stateful_target_drivers_js_1.resolveStatefulBindingTargetBySessionKey)({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
    });
    if (!resolved) {
        await (0, stateful_target_builtins_js_1.ensureStatefulTargetBuiltinsRegistered)();
        resolved = (0, stateful_target_drivers_js_1.resolveStatefulBindingTargetBySessionKey)({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
        });
    }
    if (!resolved?.driver.resetInPlace) {
        return {
            ok: false,
            skipped: true,
        };
    }
    return await resolved.driver.resetInPlace({
        ...params,
        bindingTarget: resolved.bindingTarget,
    });
}
async function ensureConfiguredBindingTargetSession(params) {
    const driverId = params.bindingResolution.statefulTarget.driverId;
    let driver = (0, stateful_target_drivers_js_1.getStatefulBindingTargetDriver)(driverId);
    if (!driver && (0, stateful_target_builtins_js_1.isStatefulTargetBuiltinDriverId)(driverId)) {
        await (0, stateful_target_builtins_js_1.ensureStatefulTargetBuiltinsRegistered)();
        driver = (0, stateful_target_drivers_js_1.getStatefulBindingTargetDriver)(driverId);
    }
    if (!driver) {
        return {
            ok: false,
            sessionKey: params.bindingResolution.statefulTarget.sessionKey,
            error: `Configured binding target driver unavailable: ${driverId}`,
        };
    }
    return await driver.ensureSession({
        cfg: params.cfg,
        bindingResolution: params.bindingResolution,
    });
}
