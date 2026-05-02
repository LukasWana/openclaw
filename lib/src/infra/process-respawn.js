"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.restartGatewayProcessWithFreshPid = restartGatewayProcessWithFreshPid;
const node_child_process_1 = require("node:child_process");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const errors_js_1 = require("./errors.js");
const restart_js_1 = require("./restart.js");
const supervisor_markers_js_1 = require("./supervisor-markers.js");
function isTruthy(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}
/**
 * Attempt to restart this process with a fresh PID.
 * - supervised environments (launchd/systemd/schtasks): caller should exit and let supervisor restart
 * - OPENCLAW_NO_RESPAWN=1: caller should keep in-process restart behavior (tests/dev)
 * - otherwise: spawn detached child with current argv/execArgv, then caller exits
 */
function restartGatewayProcessWithFreshPid() {
    if (isTruthy(process.env.OPENCLAW_NO_RESPAWN)) {
        return { mode: "disabled" };
    }
    const supervisor = (0, supervisor_markers_js_1.detectRespawnSupervisor)(process.env);
    if (supervisor) {
        // On macOS launchd, exit cleanly and let KeepAlive relaunch the service.
        // Avoid detached kickstart/start handoffs here so restart timing stays tied
        // to launchd's native supervision rather than a second helper process.
        if (supervisor === "schtasks") {
            const restart = (0, restart_js_1.triggerOpenClawRestart)();
            if (!restart.ok) {
                return {
                    mode: "failed",
                    detail: restart.detail ?? `${restart.method} restart failed`,
                };
            }
        }
        return { mode: "supervised" };
    }
    if (process.platform === "win32") {
        // Detached respawn is unsafe on Windows without an identified Scheduled Task:
        // the child becomes orphaned if the original process exits.
        return {
            mode: "disabled",
            detail: "win32: detached respawn unsupported without Scheduled Task markers",
        };
    }
    try {
        const args = [...process.execArgv, ...process.argv.slice(1)];
        const child = (0, node_child_process_1.spawn)(process.execPath, args, {
            env: process.env,
            detached: true,
            stdio: "inherit",
        });
        child.unref();
        return { mode: "spawned", pid: child.pid ?? undefined };
    }
    catch (err) {
        const detail = (0, errors_js_1.formatErrorMessage)(err);
        return { mode: "failed", detail };
    }
}
