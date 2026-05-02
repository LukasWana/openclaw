"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildPlatformRuntimeLogHints = buildPlatformRuntimeLogHints;
exports.buildPlatformServiceStartHints = buildPlatformServiceStartHints;
const launchd_js_1 = require("./launchd.js");
const output_js_1 = require("./output.js");
function toDarwinDisplayPath(value) {
    return (0, output_js_1.toPosixPath)(value).replace(/^[A-Za-z]:/, "");
}
function buildPlatformRuntimeLogHints(params) {
    const platform = params.platform ?? process.platform;
    const env = params.env ?? process.env;
    if (platform === "darwin") {
        const logs = (0, launchd_js_1.resolveGatewayLogPaths)(env);
        return [
            `Launchd stdout (if installed): ${toDarwinDisplayPath(logs.stdoutPath)}`,
            `Launchd stderr (if installed): ${toDarwinDisplayPath(logs.stderrPath)}`,
        ];
    }
    if (platform === "linux") {
        return [`Logs: journalctl --user -u ${params.systemdServiceName}.service -n 200 --no-pager`];
    }
    if (platform === "win32") {
        return [`Logs: schtasks /Query /TN "${params.windowsTaskName}" /V /FO LIST`];
    }
    return [];
}
function buildPlatformServiceStartHints(params) {
    const platform = params.platform ?? process.platform;
    const base = [params.installCommand, params.startCommand];
    switch (platform) {
        case "darwin":
            return [...base, `launchctl bootstrap gui/$UID ${params.launchAgentPlistPath}`];
        case "linux":
            return [...base, `systemctl --user start ${params.systemdServiceName}.service`];
        case "win32":
            return [...base, `schtasks /Run /TN "${params.windowsTaskName}"`];
        default:
            return base;
    }
}
