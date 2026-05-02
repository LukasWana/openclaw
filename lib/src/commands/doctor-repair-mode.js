"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveDoctorRepairMode = resolveDoctorRepairMode;
exports.isDoctorUpdateRepairMode = isDoctorUpdateRepairMode;
exports.shouldAutoApproveDoctorFix = shouldAutoApproveDoctorFix;
const env_js_1 = require("../infra/env.js");
function resolveDoctorRepairMode(options) {
    const yes = options.yes === true;
    const requestedNonInteractive = options.nonInteractive === true;
    const shouldRepair = options.repair === true || yes;
    const shouldForce = options.force === true;
    const isTty = process.stdin.isTTY;
    const nonInteractive = requestedNonInteractive || (!isTty && !yes);
    const updateInProgress = (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_UPDATE_IN_PROGRESS);
    const canPrompt = isTty && !yes && !nonInteractive;
    return {
        shouldRepair,
        shouldForce,
        nonInteractive,
        canPrompt,
        updateInProgress,
    };
}
function isDoctorUpdateRepairMode(mode) {
    return mode.updateInProgress && mode.nonInteractive;
}
function shouldAutoApproveDoctorFix(mode, params = {}) {
    if (!mode.shouldRepair) {
        return false;
    }
    if (params.requiresForce && !mode.shouldForce) {
        return false;
    }
    if (params.blockDuringUpdate && isDoctorUpdateRepairMode(mode)) {
        return false;
    }
    return true;
}
