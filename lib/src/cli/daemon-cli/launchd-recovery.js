"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LAUNCH_AGENT_RECOVERY_MESSAGE = void 0;
exports.recoverInstalledLaunchAgent = recoverInstalledLaunchAgent;
const launchd_js_1 = require("../../daemon/launchd.js");
const LAUNCH_AGENT_RECOVERY_MESSAGE = "Gateway LaunchAgent was installed but not loaded; re-bootstrapped launchd service.";
exports.LAUNCH_AGENT_RECOVERY_MESSAGE = LAUNCH_AGENT_RECOVERY_MESSAGE;
async function recoverInstalledLaunchAgent(params) {
    if (process.platform !== "darwin") {
        return null;
    }
    const env = params.env ?? process.env;
    const plistExists = await (0, launchd_js_1.launchAgentPlistExists)(env).catch(() => false);
    if (!plistExists) {
        return null;
    }
    const repaired = await (0, launchd_js_1.repairLaunchAgentBootstrap)({ env }).catch(() => ({
        ok: false,
        status: "bootstrap-failed",
    }));
    if (!repaired.ok) {
        return null;
    }
    return {
        result: params.result,
        loaded: true,
        message: LAUNCH_AGENT_RECOVERY_MESSAGE,
    };
}
