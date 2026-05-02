"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.relaunchGatewayScheduledTask = relaunchGatewayScheduledTask;
const node_child_process_1 = require("node:child_process");
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const cmd_argv_js_1 = require("../daemon/cmd-argv.js");
const constants_js_1 = require("../daemon/constants.js");
const schtasks_js_1 = require("../daemon/schtasks.js");
const errors_js_1 = require("./errors.js");
const tmp_openclaw_dir_js_1 = require("./tmp-openclaw-dir.js");
const TASK_RESTART_RETRY_LIMIT = 12;
const TASK_RESTART_RETRY_DELAY_SEC = 1;
function resolveWindowsTaskName(env) {
    const override = env.OPENCLAW_WINDOWS_TASK_NAME?.trim();
    if (override) {
        return override;
    }
    return (0, constants_js_1.resolveGatewayWindowsTaskName)(env.OPENCLAW_PROFILE);
}
function buildScheduledTaskRestartScript(taskName, taskScriptPath) {
    const quotedTaskName = (0, cmd_argv_js_1.quoteCmdScriptArg)(taskName);
    const lines = [
        "@echo off",
        "setlocal",
        `schtasks /Query /TN ${quotedTaskName} >nul 2>&1`,
        "if errorlevel 1 goto fallback",
        "set /a attempts=0",
        ":retry",
        `timeout /t ${TASK_RESTART_RETRY_DELAY_SEC} /nobreak >nul`,
        "set /a attempts+=1",
        `schtasks /Run /TN ${quotedTaskName} >nul 2>&1`,
        "if not errorlevel 1 goto cleanup",
        `if %attempts% GEQ ${TASK_RESTART_RETRY_LIMIT} goto fallback`,
        "goto retry",
        ":fallback",
    ];
    if (taskScriptPath) {
        const quotedScript = (0, cmd_argv_js_1.quoteCmdScriptArg)(taskScriptPath);
        lines.push(`if exist ${quotedScript} (`, `  start "" /min cmd.exe /d /c ${quotedScript}`, ")");
    }
    lines.push(":cleanup", 'del "%~f0" >nul 2>&1');
    return lines.join("\r\n");
}
function relaunchGatewayScheduledTask(env = process.env) {
    const taskName = resolveWindowsTaskName(env);
    const taskScriptPath = (0, schtasks_js_1.resolveTaskScriptPath)(env);
    const scriptPath = node_path_1.default.join((0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)(), `openclaw-schtasks-restart-${(0, node_crypto_1.randomUUID)()}.cmd`);
    const quotedScriptPath = (0, cmd_argv_js_1.quoteCmdScriptArg)(scriptPath);
    try {
        node_fs_1.default.writeFileSync(scriptPath, `${buildScheduledTaskRestartScript(taskName, taskScriptPath)}\r\n`, "utf8");
        const child = (0, node_child_process_1.spawn)("cmd.exe", ["/d", "/s", "/c", quotedScriptPath], {
            detached: true,
            stdio: "ignore",
            windowsHide: true,
        });
        child.unref();
        return {
            ok: true,
            method: "schtasks",
            tried: [`schtasks /Run /TN "${taskName}"`, `cmd.exe /d /s /c ${quotedScriptPath}`],
        };
    }
    catch (err) {
        try {
            node_fs_1.default.unlinkSync(scriptPath);
        }
        catch {
            // Best-effort cleanup; keep the original restart failure.
        }
        return {
            ok: false,
            method: "schtasks",
            detail: (0, errors_js_1.formatErrorMessage)(err),
            tried: [`schtasks /Run /TN "${taskName}"`],
        };
    }
}
