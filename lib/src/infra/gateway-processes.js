"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readGatewayProcessArgsSync = readGatewayProcessArgsSync;
exports.signalVerifiedGatewayPidSync = signalVerifiedGatewayPidSync;
exports.findVerifiedGatewayListenerPidsOnPortSync = findVerifiedGatewayListenerPidsOnPortSync;
exports.formatGatewayPidList = formatGatewayPidList;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const gateway_process_argv_js_1 = require("./gateway-process-argv.js");
const restart_stale_pids_js_1 = require("./restart-stale-pids.js");
const windows_port_pids_js_1 = require("./windows-port-pids.js");
function readGatewayProcessArgsSync(pid) {
    if (process.platform === "linux") {
        try {
            return (0, gateway_process_argv_js_1.parseProcCmdline)(node_fs_1.default.readFileSync(`/proc/${pid}/cmdline`, "utf8"));
        }
        catch {
            return null;
        }
    }
    if (process.platform === "darwin") {
        const ps = (0, node_child_process_1.spawnSync)("ps", ["-o", "command=", "-p", String(pid)], {
            encoding: "utf8",
            timeout: 1000,
        });
        if (ps.error || ps.status !== 0) {
            return null;
        }
        const command = ps.stdout.trim();
        return command ? command.split(/\s+/) : null;
    }
    if (process.platform === "win32") {
        return (0, windows_port_pids_js_1.readWindowsProcessArgsSync)(pid);
    }
    return null;
}
function signalVerifiedGatewayPidSync(pid, signal) {
    const args = readGatewayProcessArgsSync(pid);
    if (!args || !(0, gateway_process_argv_js_1.isGatewayArgv)(args, { allowGatewayBinary: true })) {
        throw new Error(`refusing to signal non-gateway process pid ${pid}`);
    }
    process.kill(pid, signal);
}
function findVerifiedGatewayListenerPidsOnPortSync(port) {
    const rawPids = process.platform === "win32"
        ? (0, windows_port_pids_js_1.readWindowsListeningPidsOnPortSync)(port)
        : (0, restart_stale_pids_js_1.findGatewayPidsOnPortSync)(port);
    return Array.from(new Set(rawPids))
        .filter((pid) => Number.isFinite(pid) && pid > 0 && pid !== process.pid)
        .filter((pid) => {
        const args = readGatewayProcessArgsSync(pid);
        return args != null && (0, gateway_process_argv_js_1.isGatewayArgv)(args, { allowGatewayBinary: true });
    });
}
function formatGatewayPidList(pids) {
    return pids.join(", ");
}
