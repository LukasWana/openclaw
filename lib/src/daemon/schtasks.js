"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTaskScriptPath = resolveTaskScriptPath;
exports.readScheduledTaskCommand = readScheduledTaskCommand;
exports.parseSchtasksQuery = parseSchtasksQuery;
exports.deriveScheduledTaskRuntimeStatus = deriveScheduledTaskRuntimeStatus;
exports.stageScheduledTask = stageScheduledTask;
exports.installScheduledTask = installScheduledTask;
exports.uninstallScheduledTask = uninstallScheduledTask;
exports.stopScheduledTask = stopScheduledTask;
exports.restartScheduledTask = restartScheduledTask;
exports.isScheduledTaskInstalled = isScheduledTaskInstalled;
exports.readScheduledTaskRuntime = readScheduledTaskRuntime;
const node_child_process_1 = require("node:child_process");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const gateway_process_argv_js_1 = require("../infra/gateway-process-argv.js");
const gateway_processes_js_1 = require("../infra/gateway-processes.js");
const ports_js_1 = require("../infra/ports.js");
const windows_install_roots_js_1 = require("../infra/windows-install-roots.js");
const kill_tree_js_1 = require("../process/kill-tree.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const cmd_argv_js_1 = require("./cmd-argv.js");
const cmd_set_js_1 = require("./cmd-set.js");
const constants_js_1 = require("./constants.js");
const output_js_1 = require("./output.js");
const paths_js_1 = require("./paths.js");
const runtime_parse_js_1 = require("./runtime-parse.js");
const schtasks_exec_js_1 = require("./schtasks-exec.js");
function resolveTaskName(env) {
    const override = env.OPENCLAW_WINDOWS_TASK_NAME?.trim();
    if (override) {
        return override;
    }
    return (0, constants_js_1.resolveGatewayWindowsTaskName)(env.OPENCLAW_PROFILE);
}
function shouldFallbackToStartupEntry(params) {
    return (/access is denied/i.test(params.detail) ||
        params.code === 124 ||
        /schtasks timed out/i.test(params.detail) ||
        /schtasks produced no output/i.test(params.detail));
}
function resolveTaskScriptPath(env) {
    const override = env.OPENCLAW_TASK_SCRIPT?.trim();
    if (override) {
        return override;
    }
    const scriptName = env.OPENCLAW_TASK_SCRIPT_NAME?.trim() || "gateway.cmd";
    const stateDir = (0, paths_js_1.resolveGatewayStateDir)(env);
    return node_path_1.default.join(stateDir, scriptName);
}
function resolveWindowsStartupDir(env) {
    const appData = env.APPDATA?.trim();
    if (appData) {
        return node_path_1.default.join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
    }
    const home = env.USERPROFILE?.trim() || env.HOME?.trim();
    if (!home) {
        throw new Error("Windows startup folder unavailable: APPDATA/USERPROFILE not set");
    }
    return node_path_1.default.join(home, "AppData", "Roaming", "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
}
function sanitizeWindowsFilename(value) {
    return value.replace(/[<>:"/\\|?*]/g, "_").replace(/\p{Cc}/gu, "_");
}
function resolveStartupEntryPath(env) {
    const taskName = resolveTaskName(env);
    return node_path_1.default.join(resolveWindowsStartupDir(env), `${sanitizeWindowsFilename(taskName)}.cmd`);
}
// `/TR` is parsed by schtasks itself, while the generated `gateway.cmd` line is parsed by cmd.exe.
// Keep their quoting strategies separate so each parser gets the encoding it expects.
function quoteSchtasksArg(value) {
    if (!/[ \t"]/g.test(value)) {
        return value;
    }
    return `"${value.replace(/"/g, '\\"')}"`;
}
function resolveTaskUser(env) {
    const username = env.USERNAME || env.USER || env.LOGNAME;
    if (!username) {
        return null;
    }
    if (username.includes("\\")) {
        return username;
    }
    const domain = env.USERDOMAIN;
    if (domain) {
        return `${domain}\\${username}`;
    }
    return username;
}
async function readScheduledTaskCommand(env) {
    const scriptPath = resolveTaskScriptPath(env);
    try {
        const content = await promises_1.default.readFile(scriptPath, "utf8");
        let workingDirectory = "";
        let commandLine = "";
        const environment = {};
        for (const rawLine of content.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (!line) {
                continue;
            }
            const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(line);
            if (line.startsWith("@echo")) {
                continue;
            }
            if (lower.startsWith("rem ")) {
                continue;
            }
            if (lower.startsWith("set ")) {
                const assignment = (0, cmd_set_js_1.parseCmdSetAssignment)(line.slice(4));
                if (assignment) {
                    environment[assignment.key] = assignment.value;
                }
                continue;
            }
            if (lower.startsWith("cd /d ")) {
                workingDirectory = line.slice("cd /d ".length).trim().replace(/^"|"$/g, "");
                continue;
            }
            commandLine = line;
            break;
        }
        if (!commandLine) {
            return null;
        }
        return {
            programArguments: (0, cmd_argv_js_1.parseCmdScriptCommandLine)(commandLine),
            ...(workingDirectory ? { workingDirectory } : {}),
            ...(Object.keys(environment).length > 0 ? { environment } : {}),
            sourcePath: scriptPath,
        };
    }
    catch {
        return null;
    }
}
function hasListenerPid(listener) {
    return typeof listener.pid === "number";
}
function parseSchtasksQuery(output) {
    const entries = (0, runtime_parse_js_1.parseKeyValueOutput)(output, ":");
    const info = {};
    const status = entries.status;
    if (status) {
        info.status = status;
    }
    const lastRunTime = entries["last run time"];
    if (lastRunTime) {
        info.lastRunTime = lastRunTime;
    }
    // Some Windows locales/versions emit "Last Result" instead of "Last Run Result".
    // Accept both so gateway status is not falsely reported as "unknown" (#47726).
    const lastRunResult = entries["last run result"] ?? entries["last result"];
    if (lastRunResult) {
        info.lastRunResult = lastRunResult;
    }
    return info;
}
function normalizeTaskResultCode(value) {
    if (!value) {
        return null;
    }
    const raw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
    if (!raw) {
        return null;
    }
    if (/^0x[0-9a-f]+$/.test(raw)) {
        return `0x${raw.slice(2).replace(/^0+/, "") || "0"}`;
    }
    if (/^\d+$/.test(raw)) {
        const numeric = Number.parseInt(raw, 10);
        if (Number.isFinite(numeric)) {
            return `0x${numeric.toString(16)}`;
        }
    }
    return null;
}
const RUNNING_RESULT_CODES = new Set(["0x41301"]);
const NOT_YET_RUN_RESULT_CODES = new Set(["0x41303"]);
const UNKNOWN_STATUS_DETAIL = "Task status is locale-dependent and no numeric Last Run Result was available.";
const SCHEDULED_TASK_FALLBACK_POLL_MS = 250;
const SCHEDULED_TASK_FALLBACK_TIMEOUT_MS = 15000;
function deriveScheduledTaskRuntimeStatus(parsed) {
    const normalizedResult = normalizeTaskResultCode(parsed.lastRunResult);
    if (normalizedResult != null) {
        if (RUNNING_RESULT_CODES.has(normalizedResult)) {
            return { status: "running" };
        }
        return {
            status: "stopped",
            detail: `Task Last Run Result=${parsed.lastRunResult}; treating as not running.`,
        };
    }
    if (parsed.status?.trim()) {
        return { status: "unknown", detail: UNKNOWN_STATUS_DETAIL };
    }
    return { status: "unknown" };
}
function buildTaskScript({ description, programArguments, workingDirectory, environment, }) {
    const lines = ["@echo off"];
    const trimmedDescription = description?.trim();
    if (trimmedDescription) {
        (0, cmd_set_js_1.assertNoCmdLineBreak)(trimmedDescription, "Task description");
        lines.push(`rem ${trimmedDescription}`);
    }
    if (workingDirectory) {
        lines.push(`cd /d ${(0, cmd_argv_js_1.quoteCmdScriptArg)(workingDirectory)}`);
    }
    if (environment) {
        for (const [key, value] of Object.entries(environment)) {
            if (!value) {
                continue;
            }
            if (key.toUpperCase() === "PATH") {
                continue;
            }
            lines.push((0, cmd_set_js_1.renderCmdSetAssignment)(key, value));
        }
    }
    const command = programArguments.map(cmd_argv_js_1.quoteCmdScriptArg).join(" ");
    lines.push(command);
    return `${lines.join("\r\n")}\r\n`;
}
function buildStartupLauncherScript(params) {
    const lines = ["@echo off"];
    const trimmedDescription = params.description?.trim();
    if (trimmedDescription) {
        (0, cmd_set_js_1.assertNoCmdLineBreak)(trimmedDescription, "Startup launcher description");
        lines.push(`rem ${trimmedDescription}`);
    }
    lines.push(`start "" /min cmd.exe /d /c ${(0, cmd_argv_js_1.quoteCmdScriptArg)(params.scriptPath)}`);
    return `${lines.join("\r\n")}\r\n`;
}
async function assertSchtasksAvailable() {
    const res = await (0, schtasks_exec_js_1.execSchtasks)(["/Query"]);
    if (res.code === 0) {
        return;
    }
    const detail = res.stderr || res.stdout;
    throw new Error(`schtasks unavailable: ${detail || "unknown error"}`.trim());
}
async function isStartupEntryInstalled(env) {
    try {
        await promises_1.default.access(resolveStartupEntryPath(env));
        return true;
    }
    catch {
        return false;
    }
}
async function isRegisteredScheduledTask(env) {
    const taskName = resolveTaskName(env);
    const res = await (0, schtasks_exec_js_1.execSchtasks)(["/Query", "/TN", taskName]).catch(() => ({
        code: 1,
        stdout: "",
        stderr: "",
    }));
    return res.code === 0;
}
function launchFallbackTaskScript(scriptPath) {
    const child = (0, node_child_process_1.spawn)("cmd.exe", ["/d", "/s", "/c", (0, cmd_argv_js_1.quoteCmdScriptArg)(scriptPath)], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
    });
    child.unref();
}
function resolveConfiguredGatewayPort(env) {
    const raw = env.OPENCLAW_GATEWAY_PORT?.trim();
    if (!raw) {
        return null;
    }
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
function parsePositivePort(raw) {
    const value = raw?.trim();
    if (!value) {
        return null;
    }
    if (!/^\d+$/.test(value)) {
        return null;
    }
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) && parsed > 0 && parsed <= 65535 ? parsed : null;
}
function parsePortFromProgramArguments(programArguments) {
    if (!programArguments?.length) {
        return null;
    }
    for (let i = 0; i < programArguments.length; i += 1) {
        const arg = programArguments[i];
        if (!arg) {
            continue;
        }
        const inlineMatch = arg.match(/^--port=(\d+)$/);
        if (inlineMatch) {
            return parsePositivePort(inlineMatch[1]);
        }
        if (arg === "--port") {
            return parsePositivePort(programArguments[i + 1]);
        }
    }
    return null;
}
async function resolveScheduledTaskPort(env) {
    const command = await readScheduledTaskCommand(env).catch(() => null);
    return (parsePortFromProgramArguments(command?.programArguments) ??
        parsePositivePort(command?.environment?.OPENCLAW_GATEWAY_PORT) ??
        resolveConfiguredGatewayPort(env));
}
async function resolveScheduledTaskGatewayListenerPids(port) {
    const verified = (0, gateway_processes_js_1.findVerifiedGatewayListenerPidsOnPortSync)(port);
    if (verified.length > 0) {
        return verified;
    }
    const diagnostics = await (0, ports_js_1.inspectPortUsage)(port).catch(() => null);
    if (diagnostics?.status !== "busy") {
        return [];
    }
    const matchedGatewayPids = Array.from(new Set(diagnostics.listeners
        .filter((listener) => typeof listener.pid === "number" &&
        listener.commandLine &&
        (0, gateway_process_argv_js_1.isGatewayArgv)((0, cmd_argv_js_1.parseCmdScriptCommandLine)(listener.commandLine), {
            allowGatewayBinary: true,
        }))
        .map((listener) => listener.pid)));
    if (matchedGatewayPids.length > 0) {
        return matchedGatewayPids;
    }
    return Array.from(new Set(diagnostics.listeners
        .map((listener) => listener.pid)
        .filter((pid) => typeof pid === "number" && Number.isFinite(pid) && pid > 0)));
}
async function resolveListenerBackedScheduledTaskRuntime(env) {
    const port = await resolveScheduledTaskPort(env);
    if (!port) {
        return null;
    }
    const pids = (0, gateway_processes_js_1.findVerifiedGatewayListenerPidsOnPortSync)(port);
    if (pids.length === 0) {
        return null;
    }
    return {
        status: "running",
        pid: pids[0],
        detail: `Verified gateway listener detected on port ${port} even though schtasks did not report a running task.`,
    };
}
async function terminateScheduledTaskGatewayListeners(env) {
    const port = await resolveScheduledTaskPort(env);
    if (!port) {
        return [];
    }
    const pids = await resolveScheduledTaskGatewayListenerPids(port);
    for (const pid of pids) {
        await terminateGatewayProcessTree(pid, 300);
    }
    return pids;
}
function isProcessAlive(pid) {
    try {
        process.kill(pid, 0);
        return true;
    }
    catch {
        return false;
    }
}
async function waitForProcessExit(pid, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (!isProcessAlive(pid)) {
            return true;
        }
        await (0, utils_js_1.sleep)(100);
    }
    return !isProcessAlive(pid);
}
async function terminateGatewayProcessTree(pid, graceMs) {
    if (process.platform !== "win32") {
        (0, kill_tree_js_1.killProcessTree)(pid, { graceMs });
        return;
    }
    const taskkillPath = node_path_1.default.join((0, windows_install_roots_js_1.getWindowsInstallRoots)().systemRoot, "System32", "taskkill.exe");
    (0, node_child_process_1.spawnSync)(taskkillPath, ["/T", "/PID", String(pid)], {
        stdio: "ignore",
        timeout: 5000,
        windowsHide: true,
    });
    if (await waitForProcessExit(pid, graceMs)) {
        return;
    }
    (0, node_child_process_1.spawnSync)(taskkillPath, ["/F", "/T", "/PID", String(pid)], {
        stdio: "ignore",
        timeout: 5000,
        windowsHide: true,
    });
    await waitForProcessExit(pid, 5000);
}
async function waitForGatewayPortRelease(port, timeoutMs = 5000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const diagnostics = await (0, ports_js_1.inspectPortUsage)(port).catch(() => null);
        if (diagnostics?.status === "free") {
            return true;
        }
        await (0, utils_js_1.sleep)(250);
    }
    return false;
}
async function terminateBusyPortListeners(port) {
    const diagnostics = await (0, ports_js_1.inspectPortUsage)(port).catch(() => null);
    if (diagnostics?.status !== "busy") {
        return [];
    }
    const pids = Array.from(new Set(diagnostics.listeners
        .map((listener) => listener.pid)
        .filter((pid) => typeof pid === "number" && Number.isFinite(pid) && pid > 0)));
    for (const pid of pids) {
        await terminateGatewayProcessTree(pid, 300);
    }
    return pids;
}
async function resolveFallbackRuntime(env) {
    const port = (await resolveScheduledTaskPort(env)) ?? resolveConfiguredGatewayPort(env);
    if (!port) {
        return {
            status: "unknown",
            detail: "Startup-folder login item installed; gateway port unknown.",
        };
    }
    const diagnostics = await (0, ports_js_1.inspectPortUsage)(port).catch(() => null);
    if (!diagnostics) {
        return {
            status: "unknown",
            detail: `Startup-folder login item installed; could not inspect port ${port}.`,
        };
    }
    const listener = diagnostics.listeners.find(hasListenerPid);
    return {
        status: diagnostics.status === "busy" ? "running" : "stopped",
        ...(listener?.pid ? { pid: listener.pid } : {}),
        detail: diagnostics.status === "busy"
            ? `Startup-folder login item installed; listener detected on port ${port}.`
            : `Startup-folder login item installed; no listener detected on port ${port}.`,
    };
}
async function stopStartupEntry(env, stdout) {
    const runtime = await resolveFallbackRuntime(env);
    if (typeof runtime.pid === "number" && runtime.pid > 0) {
        await terminateGatewayProcessTree(runtime.pid, 300);
    }
    stdout.write(`${(0, output_js_1.formatLine)("Stopped Windows login item", resolveTaskName(env))}\n`);
}
async function terminateInstalledStartupRuntime(env) {
    if (!(await isStartupEntryInstalled(env))) {
        return;
    }
    const runtime = await resolveFallbackRuntime(env);
    if (typeof runtime.pid === "number" && runtime.pid > 0) {
        await terminateGatewayProcessTree(runtime.pid, 300);
    }
}
async function restartStartupEntry(env, stdout) {
    const runtime = await resolveFallbackRuntime(env);
    if (typeof runtime.pid === "number" && runtime.pid > 0) {
        await terminateGatewayProcessTree(runtime.pid, 300);
    }
    launchFallbackTaskScript(resolveTaskScriptPath(env));
    stdout.write(`${(0, output_js_1.formatLine)("Restarted Windows login item", resolveTaskName(env))}\n`);
    return { outcome: "completed" };
}
async function writeScheduledTaskScript({ env, programArguments, workingDirectory, environment, description, }) {
    await assertSchtasksAvailable();
    const scriptPath = resolveTaskScriptPath(env);
    await promises_1.default.mkdir(node_path_1.default.dirname(scriptPath), { recursive: true });
    const taskDescription = (0, constants_js_1.resolveGatewayServiceDescription)({ env, environment, description });
    const script = buildTaskScript({
        description: taskDescription,
        programArguments,
        workingDirectory,
        environment,
    });
    await promises_1.default.writeFile(scriptPath, script, "utf8");
    return { scriptPath, taskDescription };
}
async function stageScheduledTask({ stdout, ...args }) {
    const { scriptPath } = await writeScheduledTaskScript(args);
    (0, output_js_1.writeFormattedLines)(stdout, [{ label: "Staged task script", value: scriptPath }], {
        leadingBlankLine: true,
    });
    return { scriptPath };
}
async function updateExistingScheduledTask(params) {
    if (!(await isRegisteredScheduledTask(params.env))) {
        return false;
    }
    const change = await (0, schtasks_exec_js_1.execSchtasks)([
        "/Change",
        "/TN",
        params.taskName,
        "/TR",
        params.quotedScript,
    ]);
    if (change.code !== 0) {
        return false;
    }
    await runScheduledTaskOrThrow({
        taskName: params.taskName,
        env: params.env,
        scriptPath: params.scriptPath,
    });
    (0, output_js_1.writeFormattedLines)(params.stdout, [
        { label: "Updated Scheduled Task", value: params.taskName },
        { label: "Task script", value: params.scriptPath },
    ], { leadingBlankLine: true });
    return true;
}
async function shouldFallbackScheduledTaskLaunch(params) {
    const readLaunchObservation = async () => {
        const runtime = await readScheduledTaskRuntime(params.env).catch(() => null);
        if (runtime?.status === "running") {
            return {
                state: "running",
                signature: [runtime.state, runtime.lastRunTime, runtime.lastRunResult, runtime.detail]
                    .filter(Boolean)
                    .join("|"),
            };
        }
        const normalizedResult = normalizeTaskResultCode(runtime?.lastRunResult);
        if (normalizedResult && NOT_YET_RUN_RESULT_CODES.has(normalizedResult)) {
            return {
                state: "not-yet-run",
                signature: [runtime?.state, runtime?.lastRunTime, runtime?.lastRunResult, runtime?.detail]
                    .filter(Boolean)
                    .join("|"),
            };
        }
        return {
            state: "other",
            signature: [runtime?.state, runtime?.lastRunTime, runtime?.lastRunResult, runtime?.detail]
                .filter(Boolean)
                .join("|"),
        };
    };
    const hasLaunchEvidence = async () => {
        const port = await resolveScheduledTaskPort(params.env);
        if (port) {
            const listenerPids = await resolveScheduledTaskGatewayListenerPids(port);
            if (listenerPids.length > 0) {
                return true;
            }
        }
        if (process.platform !== "win32") {
            return false;
        }
        const scriptPathNeedle = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.scriptPath.replaceAll("/", "\\"));
        if (!scriptPathNeedle) {
            return false;
        }
        const processSnapshot = (0, node_child_process_1.spawnSync)("powershell", [
            "-NoProfile",
            "-Command",
            "Get-CimInstance Win32_Process | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress",
        ], {
            encoding: "utf8",
            timeout: 1500,
            windowsHide: true,
        });
        if (processSnapshot.error || processSnapshot.status !== 0) {
            return false;
        }
        let parsedSnapshot;
        try {
            parsedSnapshot = JSON.parse(processSnapshot.stdout.trim() || "[]");
        }
        catch {
            return false;
        }
        const entries = (Array.isArray(parsedSnapshot) ? parsedSnapshot : [parsedSnapshot]).filter((entry) => typeof entry === "object" && entry !== null);
        const matchingTaskScriptProcess = entries.some((entry) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry.CommandLine ?? "")
            .replaceAll("/", "\\")
            .includes(scriptPathNeedle));
        if (matchingTaskScriptProcess) {
            return true;
        }
        if (!port) {
            return false;
        }
        return entries.some((entry) => {
            const commandLine = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry.CommandLine ?? "");
            if (!commandLine) {
                return false;
            }
            const argv = (0, cmd_argv_js_1.parseCmdScriptCommandLine)(entry.CommandLine ?? "");
            if (!(0, gateway_process_argv_js_1.isGatewayArgv)(argv, { allowGatewayBinary: true })) {
                return false;
            }
            return parsePortFromProgramArguments(argv) === port;
        });
    };
    const initial = await readLaunchObservation();
    if (initial.state !== "not-yet-run") {
        return false;
    }
    const deadline = Date.now() + SCHEDULED_TASK_FALLBACK_TIMEOUT_MS;
    while (Date.now() < deadline) {
        await (0, utils_js_1.sleep)(SCHEDULED_TASK_FALLBACK_POLL_MS);
        const current = await readLaunchObservation();
        if (current.state !== "not-yet-run") {
            return false;
        }
        if (current.signature !== initial.signature) {
            return false;
        }
    }
    return !(await hasLaunchEvidence());
}
async function runScheduledTaskOrThrow(params) {
    const run = await (0, schtasks_exec_js_1.execSchtasks)(["/Run", "/TN", params.taskName]);
    if (run.code !== 0) {
        throw new Error(`schtasks run failed: ${run.stderr || run.stdout}`.trim());
    }
    if (!(await shouldFallbackScheduledTaskLaunch({ env: params.env, scriptPath: params.scriptPath }))) {
        return;
    }
    launchFallbackTaskScript(params.scriptPath);
}
async function activateScheduledTask(params) {
    const taskDescription = params.description ?? "OpenClaw Gateway";
    const taskName = resolveTaskName(params.env);
    const quotedScript = quoteSchtasksArg(params.scriptPath);
    if (await updateExistingScheduledTask({ ...params, taskName, quotedScript })) {
        return;
    }
    const baseArgs = [
        "/Create",
        "/F",
        "/SC",
        "ONLOGON",
        "/RL",
        "LIMITED",
        "/TN",
        taskName,
        "/TR",
        quotedScript,
    ];
    const taskUser = resolveTaskUser(params.env);
    let create = await (0, schtasks_exec_js_1.execSchtasks)(taskUser ? [...baseArgs, "/RU", taskUser, "/NP", "/IT"] : baseArgs);
    if (create.code !== 0 && taskUser) {
        create = await (0, schtasks_exec_js_1.execSchtasks)(baseArgs);
    }
    if (create.code !== 0) {
        const detail = create.stderr || create.stdout;
        if (shouldFallbackToStartupEntry({ code: create.code, detail })) {
            const startupEntryPath = resolveStartupEntryPath(params.env);
            await promises_1.default.mkdir(node_path_1.default.dirname(startupEntryPath), { recursive: true });
            const launcher = buildStartupLauncherScript({
                description: taskDescription,
                scriptPath: params.scriptPath,
            });
            await promises_1.default.writeFile(startupEntryPath, launcher, "utf8");
            launchFallbackTaskScript(params.scriptPath);
            (0, output_js_1.writeFormattedLines)(params.stdout, [
                { label: "Installed Windows login item", value: startupEntryPath },
                { label: "Task script", value: params.scriptPath },
            ], { leadingBlankLine: true });
            return;
        }
        throw new Error(`schtasks create failed: ${detail}`.trim());
    }
    await runScheduledTaskOrThrow({
        taskName,
        env: params.env,
        scriptPath: params.scriptPath,
    });
    // Ensure we don't end up writing to a clack spinner line (wizards show progress without a newline).
    (0, output_js_1.writeFormattedLines)(params.stdout, [
        { label: "Installed Scheduled Task", value: taskName },
        { label: "Task script", value: params.scriptPath },
    ], { leadingBlankLine: true });
}
async function installScheduledTask(args) {
    const staged = await writeScheduledTaskScript(args);
    await activateScheduledTask({
        env: args.env,
        stdout: args.stdout,
        scriptPath: staged.scriptPath,
        description: staged.taskDescription,
    });
    return { scriptPath: staged.scriptPath };
}
async function uninstallScheduledTask({ env, stdout, }) {
    await assertSchtasksAvailable();
    const taskName = resolveTaskName(env);
    const taskInstalled = await isRegisteredScheduledTask(env).catch(() => false);
    if (taskInstalled) {
        await (0, schtasks_exec_js_1.execSchtasks)(["/Delete", "/F", "/TN", taskName]);
    }
    const startupEntryPath = resolveStartupEntryPath(env);
    try {
        await promises_1.default.unlink(startupEntryPath);
        stdout.write(`${(0, output_js_1.formatLine)("Removed Windows login item", startupEntryPath)}\n`);
    }
    catch { }
    const scriptPath = resolveTaskScriptPath(env);
    try {
        await promises_1.default.unlink(scriptPath);
        stdout.write(`${(0, output_js_1.formatLine)("Removed task script", scriptPath)}\n`);
    }
    catch {
        stdout.write(`Task script not found at ${scriptPath}\n`);
    }
}
function isTaskNotRunning(res) {
    const detail = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(res.stderr || res.stdout);
    return detail.includes("not running");
}
async function stopScheduledTask({ stdout, env }) {
    const effectiveEnv = env ?? process.env;
    try {
        await assertSchtasksAvailable();
    }
    catch (err) {
        if (await isStartupEntryInstalled(effectiveEnv)) {
            await stopStartupEntry(effectiveEnv, stdout);
            return;
        }
        throw err;
    }
    if (!(await isRegisteredScheduledTask(effectiveEnv))) {
        if (await isStartupEntryInstalled(effectiveEnv)) {
            await stopStartupEntry(effectiveEnv, stdout);
            return;
        }
    }
    const taskName = resolveTaskName(effectiveEnv);
    const res = await (0, schtasks_exec_js_1.execSchtasks)(["/End", "/TN", taskName]);
    if (res.code !== 0 && !isTaskNotRunning(res)) {
        throw new Error(`schtasks end failed: ${res.stderr || res.stdout}`.trim());
    }
    const stopPort = await resolveScheduledTaskPort(effectiveEnv);
    await terminateScheduledTaskGatewayListeners(effectiveEnv);
    await terminateInstalledStartupRuntime(effectiveEnv);
    if (stopPort) {
        const released = await waitForGatewayPortRelease(stopPort);
        if (!released) {
            await terminateBusyPortListeners(stopPort);
            const releasedAfterForce = await waitForGatewayPortRelease(stopPort, 2000);
            if (!releasedAfterForce) {
                throw new Error(`gateway port ${stopPort} is still busy after stop`);
            }
        }
    }
    stdout.write(`${(0, output_js_1.formatLine)("Stopped Scheduled Task", taskName)}\n`);
}
async function restartScheduledTask({ stdout, env, }) {
    const effectiveEnv = env ?? process.env;
    try {
        await assertSchtasksAvailable();
    }
    catch (err) {
        if (await isStartupEntryInstalled(effectiveEnv)) {
            return await restartStartupEntry(effectiveEnv, stdout);
        }
        throw err;
    }
    if (!(await isRegisteredScheduledTask(effectiveEnv))) {
        if (await isStartupEntryInstalled(effectiveEnv)) {
            return await restartStartupEntry(effectiveEnv, stdout);
        }
    }
    const taskName = resolveTaskName(effectiveEnv);
    await (0, schtasks_exec_js_1.execSchtasks)(["/End", "/TN", taskName]);
    const restartPort = await resolveScheduledTaskPort(effectiveEnv);
    await terminateScheduledTaskGatewayListeners(effectiveEnv);
    await terminateInstalledStartupRuntime(effectiveEnv);
    if (restartPort) {
        const released = await waitForGatewayPortRelease(restartPort);
        if (!released) {
            await terminateBusyPortListeners(restartPort);
            const releasedAfterForce = await waitForGatewayPortRelease(restartPort, 2000);
            if (!releasedAfterForce) {
                throw new Error(`gateway port ${restartPort} is still busy before restart`);
            }
        }
    }
    await runScheduledTaskOrThrow({
        taskName,
        env: effectiveEnv,
        scriptPath: resolveTaskScriptPath(effectiveEnv),
    });
    stdout.write(`${(0, output_js_1.formatLine)("Restarted Scheduled Task", taskName)}\n`);
    return { outcome: "completed" };
}
async function isScheduledTaskInstalled(args) {
    const effectiveEnv = args.env ?? process.env;
    if (await isRegisteredScheduledTask(effectiveEnv)) {
        return true;
    }
    return await isStartupEntryInstalled(effectiveEnv);
}
async function readScheduledTaskRuntime(env = process.env) {
    try {
        await assertSchtasksAvailable();
    }
    catch (err) {
        if (await isStartupEntryInstalled(env)) {
            return await resolveFallbackRuntime(env);
        }
        return {
            status: "unknown",
            detail: String(err),
        };
    }
    const taskName = resolveTaskName(env);
    const res = await (0, schtasks_exec_js_1.execSchtasks)(["/Query", "/TN", taskName, "/V", "/FO", "LIST"]);
    if (res.code !== 0) {
        if (await isStartupEntryInstalled(env)) {
            return await resolveFallbackRuntime(env);
        }
        const detail = (res.stderr || res.stdout).trim();
        const missing = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(detail).includes("cannot find the file");
        return {
            status: missing ? "stopped" : "unknown",
            detail: detail || undefined,
            missingUnit: missing,
        };
    }
    const parsed = parseSchtasksQuery(res.stdout || "");
    const derived = deriveScheduledTaskRuntimeStatus(parsed);
    if (derived.status !== "running") {
        const observedRuntime = await resolveListenerBackedScheduledTaskRuntime(env);
        if (observedRuntime) {
            return {
                ...observedRuntime,
                state: parsed.status,
                lastRunTime: parsed.lastRunTime,
                lastRunResult: parsed.lastRunResult,
            };
        }
    }
    return {
        status: derived.status,
        state: parsed.status,
        lastRunTime: parsed.lastRunTime,
        lastRunResult: parsed.lastRunResult,
        ...(derived.detail ? { detail: derived.detail } : {}),
    };
}
