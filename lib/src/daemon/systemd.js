"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readSystemdUserLingerStatus = exports.enableSystemdUserLinger = void 0;
exports.resolveSystemdUserUnitPath = resolveSystemdUserUnitPath;
exports.readSystemdServiceExecStart = readSystemdServiceExecStart;
exports.parseSystemdShow = parseSystemdShow;
exports.isNonFatalSystemdInstallProbeError = isNonFatalSystemdInstallProbeError;
exports.isSystemdUserServiceAvailable = isSystemdUserServiceAvailable;
exports.stageSystemdService = stageSystemdService;
exports.installSystemdService = installSystemdService;
exports.uninstallSystemdService = uninstallSystemdService;
exports.stopSystemdService = stopSystemdService;
exports.restartSystemdService = restartSystemdService;
exports.isSystemdServiceEnabled = isSystemdServiceEnabled;
exports.readSystemdServiceRuntime = readSystemdServiceRuntime;
exports.findLegacySystemdUnits = findLegacySystemdUnits;
exports.uninstallLegacySystemdUnits = uninstallLegacySystemdUnits;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const state_dir_dotenv_js_1 = require("../config/state-dir-dotenv.js");
const errors_js_1 = require("../infra/errors.js");
const parse_finite_number_js_1 = require("../infra/parse-finite-number.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const arg_split_js_1 = require("./arg-split.js");
const constants_js_1 = require("./constants.js");
const exec_file_js_1 = require("./exec-file.js");
const output_js_1 = require("./output.js");
const paths_js_2 = require("./paths.js");
const runtime_parse_js_1 = require("./runtime-parse.js");
const systemd_linger_js_1 = require("./systemd-linger.js");
Object.defineProperty(exports, "enableSystemdUserLinger", { enumerable: true, get: function () { return systemd_linger_js_1.enableSystemdUserLinger; } });
Object.defineProperty(exports, "readSystemdUserLingerStatus", { enumerable: true, get: function () { return systemd_linger_js_1.readSystemdUserLingerStatus; } });
const systemd_unavailable_js_1 = require("./systemd-unavailable.js");
const systemd_unit_js_1 = require("./systemd-unit.js");
const SYSTEMD_GATEWAY_DOTENV_FILENAME = "gateway.systemd.env";
function resolveSystemdUnitPathForName(env, name) {
    const home = (0, output_js_1.toPosixPath)((0, paths_js_2.resolveHomeDir)(env));
    return node_path_1.default.posix.join(home, ".config", "systemd", "user", `${name}.service`);
}
function resolveSystemdServiceName(env) {
    const override = env.OPENCLAW_SYSTEMD_UNIT?.trim();
    if (override) {
        return override.endsWith(".service") ? override.slice(0, -".service".length) : override;
    }
    return (0, constants_js_1.resolveGatewaySystemdServiceName)(env.OPENCLAW_PROFILE);
}
function resolveSystemdUnitPath(env) {
    return resolveSystemdUnitPathForName(env, resolveSystemdServiceName(env));
}
function resolveSystemdUserUnitPath(env) {
    return resolveSystemdUnitPath(env);
}
// Unit file parsing/rendering: see systemd-unit.ts
async function readSystemdServiceExecStart(env) {
    const unitPath = resolveSystemdUnitPath(env);
    try {
        const content = await promises_1.default.readFile(unitPath, "utf8");
        let execStart = "";
        let workingDirectory = "";
        const inlineEnvironment = {};
        const environmentFileSpecs = [];
        for (const rawLine of content.split("\n")) {
            const line = rawLine.trim();
            if (!line || line.startsWith("#")) {
                continue;
            }
            if (line.startsWith("ExecStart=")) {
                execStart = line.slice("ExecStart=".length).trim();
            }
            else if (line.startsWith("WorkingDirectory=")) {
                workingDirectory = line.slice("WorkingDirectory=".length).trim();
            }
            else if (line.startsWith("Environment=")) {
                const raw = line.slice("Environment=".length).trim();
                const parsed = (0, systemd_unit_js_1.parseSystemdEnvAssignment)(raw);
                if (parsed) {
                    inlineEnvironment[parsed.key] = parsed.value;
                }
            }
            else if (line.startsWith("EnvironmentFile=")) {
                const raw = line.slice("EnvironmentFile=".length).trim();
                if (raw) {
                    environmentFileSpecs.push(raw);
                }
            }
        }
        if (!execStart) {
            return null;
        }
        const environmentFromFiles = await resolveSystemdEnvironmentFiles({
            environmentFileSpecs,
            env,
            unitPath,
        });
        const mergedEnvironment = {
            ...inlineEnvironment,
            ...environmentFromFiles.environment,
        };
        const mergedEnvironmentSources = {
            ...buildEnvironmentValueSources(inlineEnvironment, "inline"),
            ...buildEnvironmentValueSources(environmentFromFiles.environment, "file"),
        };
        const programArguments = (0, systemd_unit_js_1.parseSystemdExecStart)(execStart);
        return {
            programArguments,
            ...(workingDirectory ? { workingDirectory } : {}),
            ...(Object.keys(mergedEnvironment).length > 0 ? { environment: mergedEnvironment } : {}),
            ...(Object.keys(mergedEnvironmentSources).length > 0
                ? { environmentValueSources: mergedEnvironmentSources }
                : {}),
            sourcePath: unitPath,
        };
    }
    catch {
        return null;
    }
}
function buildEnvironmentValueSources(environment, source) {
    return Object.fromEntries(Object.keys(environment).map((key) => [key, source]));
}
function expandSystemdSpecifier(input, env) {
    // Support the common unit-specifier used in user services.
    return input.replaceAll("%h", (0, output_js_1.toPosixPath)((0, paths_js_2.resolveHomeDir)(env)));
}
function parseEnvironmentFileSpecs(raw) {
    return (0, arg_split_js_1.splitArgsPreservingQuotes)(raw, { escapeMode: "backslash" })
        .map((entry) => entry.trim())
        .filter(Boolean);
}
function parseEnvironmentFileLine(rawLine) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith(";")) {
        return null;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
        return null;
    }
    const key = trimmed.slice(0, eq).trim();
    if (!key) {
        return null;
    }
    let value = trimmed.slice(eq + 1).trim();
    if (value.length >= 2 &&
        ((value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'")))) {
        value = value.slice(1, -1);
    }
    return { key, value };
}
async function readSystemdEnvironmentFile(pathname) {
    const environment = {};
    const content = await promises_1.default.readFile(pathname, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
        const parsed = parseEnvironmentFileLine(rawLine);
        if (!parsed) {
            continue;
        }
        environment[parsed.key] = parsed.value;
    }
    return environment;
}
async function resolveSystemdEnvironmentFiles(params) {
    const resolved = {};
    if (params.environmentFileSpecs.length === 0) {
        return { environment: resolved };
    }
    const unitDir = node_path_1.default.posix.dirname(params.unitPath);
    for (const specRaw of params.environmentFileSpecs) {
        for (const token of parseEnvironmentFileSpecs(specRaw)) {
            const optional = token.startsWith("-");
            const pathnameRaw = optional ? token.slice(1).trim() : token;
            if (!pathnameRaw) {
                continue;
            }
            const expanded = expandSystemdSpecifier(pathnameRaw, params.env);
            const pathname = node_path_1.default.posix.isAbsolute(expanded)
                ? expanded
                : node_path_1.default.posix.resolve(unitDir, expanded);
            try {
                const fromFile = await readSystemdEnvironmentFile(pathname);
                Object.assign(resolved, fromFile);
            }
            catch {
                // Keep service auditing resilient even when env files are unavailable
                // in the current runtime context. Both optional and non-optional
                // EnvironmentFile entries are skipped gracefully for diagnostics.
                continue;
            }
        }
    }
    return { environment: resolved };
}
function parseSystemdShow(output) {
    const entries = (0, runtime_parse_js_1.parseKeyValueOutput)(output, "=");
    const info = {};
    const activeState = entries.activestate;
    if (activeState) {
        info.activeState = activeState;
    }
    const subState = entries.substate;
    if (subState) {
        info.subState = subState;
    }
    const mainPidValue = entries.mainpid;
    if (mainPidValue) {
        const pid = (0, parse_finite_number_js_1.parseStrictPositiveInteger)(mainPidValue);
        if (pid !== undefined) {
            info.mainPid = pid;
        }
    }
    const execMainStatusValue = entries.execmainstatus;
    if (execMainStatusValue) {
        const status = (0, parse_finite_number_js_1.parseStrictInteger)(execMainStatusValue);
        if (status !== undefined) {
            info.execMainStatus = status;
        }
    }
    const execMainCode = entries.execmaincode;
    if (execMainCode) {
        info.execMainCode = execMainCode;
    }
    return info;
}
async function execSystemctl(args) {
    return await (0, exec_file_js_1.execFileUtf8)("systemctl", args);
}
function readSystemctlDetail(result) {
    // Concatenate both streams so pattern matchers (isSystemdUnitNotEnabled,
    // isSystemctlMissing) can see the unit status from stdout even when
    // execFileUtf8 populates stderr with the Node error message fallback.
    return `${result.stderr} ${result.stdout}`.trim();
}
const isSystemctlMissing = systemd_unavailable_js_1.isSystemctlMissingDetail;
function isSystemdUnitNotEnabled(detail) {
    if (!detail) {
        return false;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(detail);
    return (normalized.includes("disabled") ||
        normalized.includes("static") ||
        normalized.includes("indirect") ||
        normalized.includes("masked") ||
        normalized.includes("not-found") ||
        normalized.includes("could not be found") ||
        normalized.includes("failed to get unit file state"));
}
const isSystemctlBusUnavailable = systemd_unavailable_js_1.isSystemdUserBusUnavailableDetail;
function isSystemdUserScopeUnavailable(detail) {
    return (0, systemd_unavailable_js_1.classifySystemdUnavailableDetail)(detail) !== null;
}
function isGenericSystemctlIsEnabledFailure(detail) {
    if (!detail) {
        return false;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(detail);
    return (normalized.startsWith("command failed: systemctl") &&
        normalized.includes(" is-enabled ") &&
        !normalized.includes("permission denied") &&
        !normalized.includes("access denied") &&
        !normalized.includes("no space left") &&
        !normalized.includes("read-only file system") &&
        !normalized.includes("out of memory") &&
        !normalized.includes("cannot allocate memory"));
}
function isNonFatalSystemdInstallProbeError(error) {
    const detail = error instanceof Error ? error.message : typeof error === "string" ? error : "";
    if (!detail) {
        return false;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(detail);
    return isSystemctlBusUnavailable(normalized) || isGenericSystemctlIsEnabledFailure(normalized);
}
function resolveSystemctlDirectUserScopeArgs() {
    return ["--user"];
}
function resolveSystemctlMachineScopeUser(env) {
    const sudoUser = env.SUDO_USER?.trim();
    if (sudoUser && sudoUser !== "root") {
        return sudoUser;
    }
    const fromEnv = env.USER?.trim() || env.LOGNAME?.trim();
    if (fromEnv) {
        return fromEnv;
    }
    try {
        return node_os_1.default.userInfo().username;
    }
    catch {
        return null;
    }
}
function resolveSystemctlMachineUserScopeArgs(user) {
    const trimmedUser = user.trim();
    if (!trimmedUser) {
        return [];
    }
    return ["--machine", `${trimmedUser}@`, "--user"];
}
function shouldFallbackToMachineUserScope(detail) {
    if (!(0, systemd_unavailable_js_1.isSystemdUserBusUnavailableDetail)(detail)) {
        return false;
    }
    // "Permission denied" means the bus socket exists but this process cannot connect to it.
    // The machine-scope approach targets the same bus infrastructure and will also fail,
    // so do not trigger the fallback in this case.
    return !detail.toLowerCase().includes("permission denied");
}
async function execSystemctlUser(env, args) {
    const machineUser = resolveSystemctlMachineScopeUser(env);
    const sudoUser = env.SUDO_USER?.trim();
    // Under sudo, prefer the invoking non-root user's scope directly via machine scope.
    if (sudoUser && sudoUser !== "root" && machineUser) {
        const machineScopeArgs = resolveSystemctlMachineUserScopeArgs(machineUser);
        if (machineScopeArgs.length > 0) {
            // Do not fall through to bare --user: under sudo that can target root's user manager.
            return await execSystemctl([...machineScopeArgs, ...args]);
        }
    }
    const directResult = await execSystemctl([...resolveSystemctlDirectUserScopeArgs(), ...args]);
    if (directResult.code === 0) {
        return directResult;
    }
    const detail = `${directResult.stderr} ${directResult.stdout}`.trim();
    if (!machineUser || !shouldFallbackToMachineUserScope(detail)) {
        return directResult;
    }
    const machineScopeArgs = resolveSystemctlMachineUserScopeArgs(machineUser);
    if (machineScopeArgs.length === 0) {
        return directResult;
    }
    return await execSystemctl([...machineScopeArgs, ...args]);
}
async function isSystemdUserServiceAvailable(env = process.env) {
    const res = await execSystemctlUser(env, ["status"]);
    if (res.code === 0) {
        return true;
    }
    const detail = `${res.stderr} ${res.stdout}`.trim();
    if (!detail) {
        return false;
    }
    return !isSystemdUserScopeUnavailable(detail);
}
async function assertSystemdAvailable(env = process.env) {
    const res = await execSystemctlUser(env, ["status"]);
    if (res.code === 0) {
        return;
    }
    const detail = readSystemctlDetail(res);
    if (isSystemctlMissing(detail)) {
        throw new Error("systemctl not available; systemd user services are required on Linux.");
    }
    if (!detail) {
        throw new Error("systemctl --user unavailable: unknown error");
    }
    if (!isSystemdUserScopeUnavailable(detail)) {
        return;
    }
    throw new Error(`systemctl --user unavailable: ${detail || "unknown error"}`.trim());
}
async function writeSystemdUnit({ env, programArguments, workingDirectory, environment, description, }) {
    await assertSystemdAvailable(env);
    const unitPath = resolveSystemdUnitPath(env);
    await promises_1.default.mkdir(node_path_1.default.dirname(unitPath), { recursive: true });
    // Preserve user customizations: back up existing unit file before overwriting.
    let backedUp = false;
    try {
        await promises_1.default.access(unitPath);
        const backupPath = `${unitPath}.bak`;
        await promises_1.default.copyFile(unitPath, backupPath);
        backedUp = true;
    }
    catch {
        // File does not exist yet — nothing to back up.
    }
    const serviceDescription = (0, constants_js_1.resolveGatewayServiceDescription)({ env, environment, description });
    const stateDir = (0, paths_js_1.resolveStateDir)(env);
    const stateDirDotEnvVars = Object.fromEntries(Object.entries((0, state_dir_dotenv_js_1.readStateDirDotEnvVarsFromStateDir)(stateDir)).filter(([key, value]) => {
        const inlineValue = environment?.[key];
        if (typeof inlineValue !== "string") {
            return true;
        }
        return inlineValue.trim() === value.trim();
    }));
    const environmentFiles = await writeSystemdGatewayEnvironmentFile({
        stateDir,
        dotenvVars: stateDirDotEnvVars,
    });
    const environmentSansDotEnvEntries = Object.fromEntries(Object.entries(environment ?? {}).filter(([key, value]) => {
        if (typeof value !== "string") {
            return false;
        }
        const stateDirValue = stateDirDotEnvVars[key];
        if (typeof stateDirValue !== "string") {
            return true;
        }
        return value.trim() !== stateDirValue.trim();
    }));
    const unit = (0, systemd_unit_js_1.buildSystemdUnit)({
        description: serviceDescription,
        programArguments,
        workingDirectory,
        environment: environmentSansDotEnvEntries,
        environmentFiles,
    });
    await promises_1.default.writeFile(unitPath, unit, "utf8");
    return { unitPath, backedUp };
}
async function writeSystemdGatewayEnvironmentFile(params) {
    const entries = Object.entries(params.dotenvVars);
    if (entries.length === 0) {
        return [];
    }
    for (const [key, value] of entries) {
        if (/[\r\n]/.test(value)) {
            throw new Error(`state-dir .env contains a multiline value for ${key}; systemd EnvironmentFile values must be single-line`);
        }
    }
    const envFilePath = node_path_1.default.join(params.stateDir, SYSTEMD_GATEWAY_DOTENV_FILENAME);
    const content = entries.map(([key, value]) => `${key}=${value}`).join("\n");
    await promises_1.default.writeFile(envFilePath, `${content}\n`, { encoding: "utf8", mode: 0o600 });
    await promises_1.default.chmod(envFilePath, 0o600);
    return [envFilePath];
}
async function stageSystemdService({ stdout, ...args }) {
    const { unitPath, backedUp } = await writeSystemdUnit(args);
    (0, output_js_1.writeFormattedLines)(stdout, [
        {
            label: "Staged systemd service",
            value: unitPath,
        },
        ...(backedUp
            ? [
                {
                    label: "Previous unit backed up to",
                    value: `${unitPath}.bak`,
                },
            ]
            : []),
    ], { leadingBlankLine: true });
    return { unitPath };
}
async function activateSystemdService(params) {
    const serviceName = (0, constants_js_1.resolveGatewaySystemdServiceName)(params.env.OPENCLAW_PROFILE);
    const unitName = `${serviceName}.service`;
    const reload = await execSystemctlUser(params.env, ["daemon-reload"]);
    if (reload.code !== 0) {
        throw new Error(`systemctl daemon-reload failed: ${reload.stderr || reload.stdout}`.trim());
    }
    const enable = await execSystemctlUser(params.env, ["enable", unitName]);
    if (enable.code !== 0) {
        throw new Error(`systemctl enable failed: ${enable.stderr || enable.stdout}`.trim());
    }
    const restart = await execSystemctlUser(params.env, ["restart", unitName]);
    if (restart.code !== 0) {
        throw new Error(`systemctl restart failed: ${restart.stderr || restart.stdout}`.trim());
    }
}
async function installSystemdService(args) {
    const { unitPath, backedUp } = await writeSystemdUnit(args);
    await activateSystemdService({ env: args.env });
    (0, output_js_1.writeFormattedLines)(args.stdout, [
        {
            label: "Installed systemd service",
            value: unitPath,
        },
        ...(backedUp
            ? [
                {
                    label: "Previous unit backed up to",
                    value: `${unitPath}.bak`,
                },
            ]
            : []),
    ], { leadingBlankLine: true });
    return { unitPath };
}
async function uninstallSystemdService({ env, stdout, }) {
    await assertSystemdAvailable(env);
    const serviceName = (0, constants_js_1.resolveGatewaySystemdServiceName)(env.OPENCLAW_PROFILE);
    const unitName = `${serviceName}.service`;
    await execSystemctlUser(env, ["disable", "--now", unitName]);
    const unitPath = resolveSystemdUnitPath(env);
    try {
        await promises_1.default.unlink(unitPath);
        stdout.write(`${(0, output_js_1.formatLine)("Removed systemd service", unitPath)}\n`);
    }
    catch {
        stdout.write(`Systemd service not found at ${unitPath}\n`);
    }
}
async function runSystemdServiceAction(params) {
    const env = params.env ?? process.env;
    await assertSystemdAvailable(env);
    const serviceName = resolveSystemdServiceName(env);
    const unitName = `${serviceName}.service`;
    const res = await execSystemctlUser(env, [params.action, unitName]);
    if (res.code !== 0) {
        throw new Error(`systemctl ${params.action} failed: ${res.stderr || res.stdout}`.trim());
    }
    params.stdout.write(`${(0, output_js_1.formatLine)(params.label, unitName)}\n`);
}
async function stopSystemdService({ stdout, env, }) {
    await runSystemdServiceAction({
        stdout,
        env,
        action: "stop",
        label: "Stopped systemd service",
    });
}
async function restartSystemdService({ stdout, env, }) {
    await runSystemdServiceAction({
        stdout,
        env,
        action: "restart",
        label: "Restarted systemd service",
    });
    return { outcome: "completed" };
}
async function isSystemdServiceEnabled(args) {
    const env = args.env ?? process.env;
    try {
        await promises_1.default.access(resolveSystemdUnitPath(env));
    }
    catch (error) {
        if (error.code === "ENOENT") {
            return false;
        }
        throw error;
    }
    const serviceName = resolveSystemdServiceName(env);
    const unitName = `${serviceName}.service`;
    const res = await execSystemctlUser(env, ["is-enabled", unitName]);
    if (res.code === 0) {
        return true;
    }
    const detail = readSystemctlDetail(res);
    if (isSystemctlMissing(detail) || isSystemdUnitNotEnabled(detail)) {
        return false;
    }
    throw new Error(`systemctl is-enabled unavailable: ${detail || "unknown error"}`.trim());
}
async function readSystemdServiceRuntime(env = process.env) {
    try {
        await assertSystemdAvailable(env);
    }
    catch (err) {
        return {
            status: "unknown",
            detail: (0, errors_js_1.formatErrorMessage)(err),
        };
    }
    const serviceName = resolveSystemdServiceName(env);
    const unitName = `${serviceName}.service`;
    const res = await execSystemctlUser(env, [
        "show",
        unitName,
        "--no-page",
        "--property",
        "ActiveState,SubState,MainPID,ExecMainStatus,ExecMainCode",
    ]);
    if (res.code !== 0) {
        const detail = (res.stderr || res.stdout).trim();
        const missing = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(detail).includes("not found");
        return {
            status: missing ? "stopped" : "unknown",
            detail: detail || undefined,
            missingUnit: missing,
        };
    }
    const parsed = parseSystemdShow(res.stdout || "");
    const activeState = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(parsed.activeState);
    const status = activeState === "active" ? "running" : activeState ? "stopped" : "unknown";
    return {
        status,
        state: parsed.activeState,
        subState: parsed.subState,
        pid: parsed.mainPid,
        lastExitStatus: parsed.execMainStatus,
        lastExitReason: parsed.execMainCode,
    };
}
async function isSystemctlAvailable(env) {
    const res = await execSystemctlUser(env, ["status"]);
    if (res.code === 0) {
        return true;
    }
    return !isSystemctlMissing(readSystemctlDetail(res));
}
async function findLegacySystemdUnits(env) {
    const results = [];
    const systemctlAvailable = await isSystemctlAvailable(env);
    for (const name of constants_js_1.LEGACY_GATEWAY_SYSTEMD_SERVICE_NAMES) {
        const unitPath = resolveSystemdUnitPathForName(env, name);
        let exists = false;
        try {
            await promises_1.default.access(unitPath);
            exists = true;
        }
        catch {
            // ignore
        }
        let enabled = false;
        if (systemctlAvailable) {
            const res = await execSystemctlUser(env, ["is-enabled", `${name}.service`]);
            enabled = res.code === 0;
        }
        if (exists || enabled) {
            results.push({ name, unitPath, enabled, exists });
        }
    }
    return results;
}
async function uninstallLegacySystemdUnits({ env, stdout, }) {
    const units = await findLegacySystemdUnits(env);
    if (units.length === 0) {
        return units;
    }
    const systemctlAvailable = await isSystemctlAvailable(env);
    for (const unit of units) {
        if (systemctlAvailable) {
            await execSystemctlUser(env, ["disable", "--now", `${unit.name}.service`]);
        }
        else {
            stdout.write(`systemctl unavailable; removed legacy unit file only: ${unit.name}.service\n`);
        }
        try {
            await promises_1.default.unlink(unit.unitPath);
            stdout.write(`${(0, output_js_1.formatLine)("Removed legacy systemd service", unit.unitPath)}\n`);
        }
        catch {
            stdout.write(`Legacy systemd unit not found at ${unit.unitPath}\n`);
        }
    }
    return units;
}
