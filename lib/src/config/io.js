"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigRuntimeRefreshError = exports.resolveShellEnvExpectedKeys = exports.MissingEnvVarError = exports.ConfigIncludeError = exports.CircularIncludeError = exports.setRuntimeConfigSnapshotRefreshHandler = exports.setRuntimeConfigSnapshot = exports.resetConfigRuntimeState = exports.getRuntimeConfigSourceSnapshot = exports.getRuntimeConfigSnapshot = exports.clearRuntimeConfigSnapshot = void 0;
exports.resolveConfigSnapshotHash = resolveConfigSnapshotHash;
exports.parseConfigJson5 = parseConfigJson5;
exports.createConfigIO = createConfigIO;
exports.clearConfigCache = clearConfigCache;
exports.registerConfigWriteListener = registerConfigWriteListener;
exports.projectConfigOntoRuntimeSourceSnapshot = projectConfigOntoRuntimeSourceSnapshot;
exports.loadConfig = loadConfig;
exports.getRuntimeConfig = getRuntimeConfig;
exports.readBestEffortConfig = readBestEffortConfig;
exports.readSourceConfigBestEffort = readSourceConfigBestEffort;
exports.readConfigFileSnapshot = readConfigFileSnapshot;
exports.readSourceConfigSnapshot = readSourceConfigSnapshot;
exports.readConfigFileSnapshotForWrite = readConfigFileSnapshotForWrite;
exports.readSourceConfigSnapshotForWrite = readSourceConfigSnapshotForWrite;
exports.writeConfigFile = writeConfigFile;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const json5_1 = __importDefault(require("json5"));
const owner_display_js_1 = require("../agents/owner-display.js");
const runtime_compat_api_js_1 = require("../commands/doctor/shared/runtime-compat-api.js");
const dotenv_js_1 = require("../infra/dotenv.js");
const errors_js_1 = require("../infra/errors.js");
const home_dir_js_1 = require("../infra/home-dir.js");
const shell_env_js_1 = require("../infra/shell-env.js");
const doctor_contract_registry_js_1 = require("../plugins/doctor-contract-registry.js");
const safe_text_js_1 = require("../terminal/safe-text.js");
const utils_js_1 = require("../utils.js");
const version_js_1 = require("../version.js");
const agent_dirs_js_1 = require("./agent-dirs.js");
const backup_rotation_js_1 = require("./backup-rotation.js");
const env_preserve_js_1 = require("./env-preserve.js");
const env_substitution_js_1 = require("./env-substitution.js");
const env_vars_js_1 = require("./env-vars.js");
const includes_js_1 = require("./includes.js");
const io_audit_js_1 = require("./io.audit.js");
const io_invalid_config_js_1 = require("./io.invalid-config.js");
const io_observe_recovery_js_1 = require("./io.observe-recovery.js");
const io_owner_display_secret_js_1 = require("./io.owner-display-secret.js");
const io_write_prepare_js_1 = require("./io.write-prepare.js");
const legacy_js_1 = require("./legacy.js");
const materialize_js_1 = require("./materialize.js");
const merge_patch_js_1 = require("./merge-patch.js");
const paths_js_1 = require("./paths.js");
const runtime_overrides_js_1 = require("./runtime-overrides.js");
const runtime_snapshot_js_1 = require("./runtime-snapshot.js");
Object.defineProperty(exports, "clearRuntimeConfigSnapshot", { enumerable: true, get: function () { return runtime_snapshot_js_1.clearRuntimeConfigSnapshot; } });
Object.defineProperty(exports, "getRuntimeConfigSnapshot", { enumerable: true, get: function () { return runtime_snapshot_js_1.getRuntimeConfigSnapshot; } });
Object.defineProperty(exports, "getRuntimeConfigSourceSnapshot", { enumerable: true, get: function () { return runtime_snapshot_js_1.getRuntimeConfigSourceSnapshot; } });
Object.defineProperty(exports, "resetConfigRuntimeState", { enumerable: true, get: function () { return runtime_snapshot_js_1.resetConfigRuntimeState; } });
Object.defineProperty(exports, "setRuntimeConfigSnapshot", { enumerable: true, get: function () { return runtime_snapshot_js_1.setRuntimeConfigSnapshot; } });
Object.defineProperty(exports, "setRuntimeConfigSnapshotRefreshHandler", { enumerable: true, get: function () { return runtime_snapshot_js_1.setRuntimeConfigSnapshotRefreshHandler; } });
const shell_env_expected_keys_js_1 = require("./shell-env-expected-keys.js");
const validation_js_1 = require("./validation.js");
const version_js_2 = require("./version.js");
// Re-export for backwards compatibility
var includes_js_2 = require("./includes.js");
Object.defineProperty(exports, "CircularIncludeError", { enumerable: true, get: function () { return includes_js_2.CircularIncludeError; } });
Object.defineProperty(exports, "ConfigIncludeError", { enumerable: true, get: function () { return includes_js_2.ConfigIncludeError; } });
var env_substitution_js_2 = require("./env-substitution.js");
Object.defineProperty(exports, "MissingEnvVarError", { enumerable: true, get: function () { return env_substitution_js_2.MissingEnvVarError; } });
var shell_env_expected_keys_js_2 = require("./shell-env-expected-keys.js");
Object.defineProperty(exports, "resolveShellEnvExpectedKeys", { enumerable: true, get: function () { return shell_env_expected_keys_js_2.resolveShellEnvExpectedKeys; } });
const CONFIG_HEALTH_STATE_FILENAME = "config-health.json";
const loggedInvalidConfigs = new Set();
class ConfigRuntimeRefreshError extends Error {
    constructor(message, options) {
        super(message, options);
        this.name = "ConfigRuntimeRefreshError";
    }
}
exports.ConfigRuntimeRefreshError = ConfigRuntimeRefreshError;
function hashConfigRaw(raw) {
    return node_crypto_1.default
        .createHash("sha256")
        .update(raw ?? "")
        .digest("hex");
}
async function tightenStateDirPermissionsIfNeeded(params) {
    if (process.platform === "win32") {
        return;
    }
    const stateDir = (0, paths_js_1.resolveStateDir)(params.env, params.homedir);
    const configDir = node_path_1.default.dirname(params.configPath);
    if (node_path_1.default.resolve(configDir) !== node_path_1.default.resolve(stateDir)) {
        return;
    }
    try {
        const stat = await params.fsModule.promises.stat(configDir);
        const mode = stat.mode & 0o777;
        if ((mode & 0o077) === 0) {
            return;
        }
        await params.fsModule.promises.chmod(configDir, 0o700);
    }
    catch {
        // Best-effort hardening only; callers still need the config write to proceed.
    }
}
function resolveConfigSnapshotHash(snapshot) {
    if (typeof snapshot.hash === "string") {
        const trimmed = snapshot.hash.trim();
        if (trimmed) {
            return trimmed;
        }
    }
    if (typeof snapshot.raw !== "string") {
        return null;
    }
    return hashConfigRaw(snapshot.raw);
}
function coerceConfig(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return {};
    }
    return value;
}
function hasConfigMeta(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return false;
    }
    const meta = value.meta;
    return (0, utils_js_1.isRecord)(meta);
}
function resolveGatewayMode(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return null;
    }
    const gateway = value.gateway;
    if (!(0, utils_js_1.isRecord)(gateway) || typeof gateway.mode !== "string") {
        return null;
    }
    const trimmed = gateway.mode.trim();
    return trimmed.length > 0 ? trimmed : null;
}
function collectEnvRefPaths(value, path, output) {
    if (typeof value === "string") {
        if ((0, env_substitution_js_1.containsEnvVarReference)(value)) {
            output.set(path, value);
        }
        return;
    }
    if (Array.isArray(value)) {
        value.forEach((item, index) => {
            collectEnvRefPaths(item, `${path}[${index}]`, output);
        });
        return;
    }
    if ((0, utils_js_1.isRecord)(value)) {
        for (const [key, child] of Object.entries(value)) {
            const childPath = path ? `${path}.${key}` : key;
            collectEnvRefPaths(child, childPath, output);
        }
    }
}
function resolveConfigHealthStatePath(env, homedir) {
    return node_path_1.default.join((0, paths_js_1.resolveStateDir)(env, homedir), "logs", CONFIG_HEALTH_STATE_FILENAME);
}
function normalizeStatNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function normalizeStatId(value) {
    if (typeof value === "bigint") {
        return value.toString();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        return String(value);
    }
    return null;
}
function resolveConfigStatMetadata(stat) {
    return {
        dev: normalizeStatId(stat?.dev ?? null),
        ino: normalizeStatId(stat?.ino ?? null),
        mode: normalizeStatNumber(stat ? stat.mode & 0o777 : null),
        nlink: normalizeStatNumber(stat?.nlink ?? null),
        uid: normalizeStatNumber(stat?.uid ?? null),
        gid: normalizeStatNumber(stat?.gid ?? null),
    };
}
function resolveConfigWriteSuspiciousReasons(params) {
    const reasons = [];
    if (!params.existsBefore) {
        return reasons;
    }
    if (typeof params.previousBytes === "number" &&
        typeof params.nextBytes === "number" &&
        params.previousBytes >= 512 &&
        params.nextBytes < Math.floor(params.previousBytes * 0.5)) {
        reasons.push(`size-drop:${params.previousBytes}->${params.nextBytes}`);
    }
    if (!params.hasMetaBefore) {
        reasons.push("missing-meta-before-write");
    }
    if (params.gatewayModeBefore && !params.gatewayModeAfter) {
        reasons.push("gateway-mode-removed");
    }
    return reasons;
}
async function readConfigHealthState(deps) {
    try {
        const healthPath = resolveConfigHealthStatePath(deps.env, deps.homedir);
        const raw = await deps.fs.promises.readFile(healthPath, "utf-8");
        const parsed = JSON.parse(raw);
        return (0, utils_js_1.isRecord)(parsed) ? parsed : {};
    }
    catch {
        return {};
    }
}
function readConfigHealthStateSync(deps) {
    try {
        const healthPath = resolveConfigHealthStatePath(deps.env, deps.homedir);
        const raw = deps.fs.readFileSync(healthPath, "utf-8");
        const parsed = JSON.parse(raw);
        return (0, utils_js_1.isRecord)(parsed) ? parsed : {};
    }
    catch {
        return {};
    }
}
async function writeConfigHealthState(deps, state) {
    try {
        const healthPath = resolveConfigHealthStatePath(deps.env, deps.homedir);
        await deps.fs.promises.mkdir(node_path_1.default.dirname(healthPath), { recursive: true, mode: 0o700 });
        await deps.fs.promises.writeFile(healthPath, `${JSON.stringify(state, null, 2)}\n`, {
            encoding: "utf-8",
            mode: 0o600,
        });
    }
    catch {
        // best-effort
    }
}
function writeConfigHealthStateSync(deps, state) {
    try {
        const healthPath = resolveConfigHealthStatePath(deps.env, deps.homedir);
        deps.fs.mkdirSync(node_path_1.default.dirname(healthPath), { recursive: true, mode: 0o700 });
        deps.fs.writeFileSync(healthPath, `${JSON.stringify(state, null, 2)}\n`, {
            encoding: "utf-8",
            mode: 0o600,
        });
    }
    catch {
        // best-effort
    }
}
function getConfigHealthEntry(state, configPath) {
    const entries = state.entries;
    if (!entries || !(0, utils_js_1.isRecord)(entries)) {
        return {};
    }
    const entry = entries[configPath];
    return entry && (0, utils_js_1.isRecord)(entry) ? entry : {};
}
function setConfigHealthEntry(state, configPath, entry) {
    return {
        ...state,
        entries: {
            ...state.entries,
            [configPath]: entry,
        },
    };
}
function isUpdateChannelOnlyRoot(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return false;
    }
    const keys = Object.keys(value);
    if (keys.length !== 1 || keys[0] !== "update") {
        return false;
    }
    const update = value.update;
    if (!(0, utils_js_1.isRecord)(update)) {
        return false;
    }
    const updateKeys = Object.keys(update);
    return updateKeys.length === 1 && typeof update.channel === "string";
}
function resolveConfigObserveSuspiciousReasons(params) {
    const reasons = [];
    const baseline = params.lastKnownGood;
    if (!baseline) {
        return reasons;
    }
    if (baseline.bytes >= 512 && params.bytes < Math.floor(baseline.bytes * 0.5)) {
        reasons.push(`size-drop-vs-last-good:${baseline.bytes}->${params.bytes}`);
    }
    if (baseline.hasMeta && !params.hasMeta) {
        reasons.push("missing-meta-vs-last-good");
    }
    if (baseline.gatewayMode && !params.gatewayMode) {
        reasons.push("gateway-mode-missing-vs-last-good");
    }
    if (baseline.gatewayMode && isUpdateChannelOnlyRoot(params.parsed)) {
        reasons.push("update-channel-only-root");
    }
    return reasons;
}
async function readConfigFingerprintForPath(deps, targetPath) {
    try {
        const raw = await deps.fs.promises.readFile(targetPath, "utf-8");
        const stat = await deps.fs.promises.stat(targetPath).catch(() => null);
        const parsedRes = parseConfigJson5(raw, deps.json5);
        const parsed = parsedRes.ok ? parsedRes.parsed : {};
        return {
            hash: hashConfigRaw(raw),
            bytes: Buffer.byteLength(raw, "utf-8"),
            mtimeMs: stat?.mtimeMs ?? null,
            ctimeMs: stat?.ctimeMs ?? null,
            ...resolveConfigStatMetadata(stat),
            hasMeta: hasConfigMeta(parsed),
            gatewayMode: resolveGatewayMode(parsed),
            observedAt: new Date().toISOString(),
        };
    }
    catch {
        return null;
    }
}
function readConfigFingerprintForPathSync(deps, targetPath) {
    try {
        const raw = deps.fs.readFileSync(targetPath, "utf-8");
        const stat = deps.fs.statSync(targetPath, { throwIfNoEntry: false }) ?? null;
        const parsedRes = parseConfigJson5(raw, deps.json5);
        const parsed = parsedRes.ok ? parsedRes.parsed : {};
        return {
            hash: hashConfigRaw(raw),
            bytes: Buffer.byteLength(raw, "utf-8"),
            mtimeMs: stat?.mtimeMs ?? null,
            ctimeMs: stat?.ctimeMs ?? null,
            ...resolveConfigStatMetadata(stat),
            hasMeta: hasConfigMeta(parsed),
            gatewayMode: resolveGatewayMode(parsed),
            observedAt: new Date().toISOString(),
        };
    }
    catch {
        return null;
    }
}
function formatConfigArtifactTimestamp(ts) {
    return ts.replaceAll(":", "-").replaceAll(".", "-");
}
async function persistClobberedConfigSnapshot(params) {
    const targetPath = `${params.configPath}.clobbered.${formatConfigArtifactTimestamp(params.observedAt)}`;
    try {
        await params.deps.fs.promises.writeFile(targetPath, params.raw, {
            encoding: "utf-8",
            mode: 0o600,
            flag: "wx",
        });
        return targetPath;
    }
    catch {
        return null;
    }
}
function persistClobberedConfigSnapshotSync(params) {
    const targetPath = `${params.configPath}.clobbered.${formatConfigArtifactTimestamp(params.observedAt)}`;
    try {
        params.deps.fs.writeFileSync(targetPath, params.raw, {
            encoding: "utf-8",
            mode: 0o600,
            flag: "wx",
        });
        return targetPath;
    }
    catch {
        return null;
    }
}
function sameFingerprint(left, right) {
    if (!left) {
        return false;
    }
    return (left.hash === right.hash &&
        left.bytes === right.bytes &&
        left.mtimeMs === right.mtimeMs &&
        left.ctimeMs === right.ctimeMs &&
        left.dev === right.dev &&
        left.ino === right.ino &&
        left.mode === right.mode &&
        left.nlink === right.nlink &&
        left.uid === right.uid &&
        left.gid === right.gid &&
        left.hasMeta === right.hasMeta &&
        left.gatewayMode === right.gatewayMode);
}
async function observeConfigSnapshot(deps, snapshot) {
    if (!snapshot.exists || typeof snapshot.raw !== "string") {
        return;
    }
    const stat = await deps.fs.promises.stat(snapshot.path).catch(() => null);
    const now = new Date().toISOString();
    const current = {
        hash: resolveConfigSnapshotHash(snapshot) ?? hashConfigRaw(snapshot.raw),
        bytes: Buffer.byteLength(snapshot.raw, "utf-8"),
        mtimeMs: stat?.mtimeMs ?? null,
        ctimeMs: stat?.ctimeMs ?? null,
        ...resolveConfigStatMetadata(stat),
        hasMeta: hasConfigMeta(snapshot.parsed),
        gatewayMode: resolveGatewayMode(snapshot.resolved),
        observedAt: now,
    };
    let healthState = await readConfigHealthState(deps);
    const entry = getConfigHealthEntry(healthState, snapshot.path);
    const backupBaseline = entry.lastKnownGood ??
        (await readConfigFingerprintForPath(deps, `${snapshot.path}.bak`)) ??
        undefined;
    const suspicious = resolveConfigObserveSuspiciousReasons({
        bytes: current.bytes,
        hasMeta: current.hasMeta,
        gatewayMode: current.gatewayMode,
        parsed: snapshot.parsed,
        lastKnownGood: backupBaseline,
    });
    if (suspicious.length === 0) {
        if (snapshot.valid) {
            const nextEntry = {
                lastKnownGood: current,
                lastObservedSuspiciousSignature: null,
            };
            if (!sameFingerprint(entry.lastKnownGood, current) ||
                entry.lastObservedSuspiciousSignature !== null) {
                healthState = setConfigHealthEntry(healthState, snapshot.path, nextEntry);
                await writeConfigHealthState(deps, healthState);
            }
        }
        return;
    }
    const suspiciousSignature = `${current.hash}:${suspicious.join(",")}`;
    if (entry.lastObservedSuspiciousSignature === suspiciousSignature) {
        return;
    }
    const backup = (backupBaseline?.hash ? backupBaseline : null) ??
        (await readConfigFingerprintForPath(deps, `${snapshot.path}.bak`));
    const clobberedPath = await persistClobberedConfigSnapshot({
        deps,
        configPath: snapshot.path,
        raw: snapshot.raw,
        observedAt: now,
    });
    deps.logger.warn(`Config observe anomaly: ${snapshot.path} (${suspicious.join(", ")})`);
    await (0, io_audit_js_1.appendConfigAuditRecord)({
        fs: deps.fs,
        env: deps.env,
        homedir: deps.homedir,
        record: {
            ts: now,
            source: "config-io",
            event: "config.observe",
            phase: "read",
            configPath: snapshot.path,
            pid: process.pid,
            ppid: process.ppid,
            cwd: process.cwd(),
            argv: process.argv.slice(0, 8),
            execArgv: process.execArgv.slice(0, 8),
            exists: true,
            valid: snapshot.valid,
            hash: current.hash,
            bytes: current.bytes,
            mtimeMs: current.mtimeMs,
            ctimeMs: current.ctimeMs,
            dev: current.dev,
            ino: current.ino,
            mode: current.mode,
            nlink: current.nlink,
            uid: current.uid,
            gid: current.gid,
            hasMeta: current.hasMeta,
            gatewayMode: current.gatewayMode,
            suspicious,
            lastKnownGoodHash: entry.lastKnownGood?.hash ?? null,
            lastKnownGoodBytes: entry.lastKnownGood?.bytes ?? null,
            lastKnownGoodMtimeMs: entry.lastKnownGood?.mtimeMs ?? null,
            lastKnownGoodCtimeMs: entry.lastKnownGood?.ctimeMs ?? null,
            lastKnownGoodDev: entry.lastKnownGood?.dev ?? null,
            lastKnownGoodIno: entry.lastKnownGood?.ino ?? null,
            lastKnownGoodMode: entry.lastKnownGood?.mode ?? null,
            lastKnownGoodNlink: entry.lastKnownGood?.nlink ?? null,
            lastKnownGoodUid: entry.lastKnownGood?.uid ?? null,
            lastKnownGoodGid: entry.lastKnownGood?.gid ?? null,
            lastKnownGoodGatewayMode: entry.lastKnownGood?.gatewayMode ?? null,
            backupHash: backup?.hash ?? null,
            backupBytes: backup?.bytes ?? null,
            backupMtimeMs: backup?.mtimeMs ?? null,
            backupCtimeMs: backup?.ctimeMs ?? null,
            backupDev: backup?.dev ?? null,
            backupIno: backup?.ino ?? null,
            backupMode: backup?.mode ?? null,
            backupNlink: backup?.nlink ?? null,
            backupUid: backup?.uid ?? null,
            backupGid: backup?.gid ?? null,
            backupGatewayMode: backup?.gatewayMode ?? null,
            clobberedPath,
            restoredFromBackup: false,
            restoredBackupPath: null,
        },
    });
    healthState = setConfigHealthEntry(healthState, snapshot.path, {
        ...entry,
        lastObservedSuspiciousSignature: suspiciousSignature,
    });
    await writeConfigHealthState(deps, healthState);
}
function observeConfigSnapshotSync(deps, snapshot) {
    if (!snapshot.exists || typeof snapshot.raw !== "string") {
        return;
    }
    const stat = deps.fs.statSync(snapshot.path, { throwIfNoEntry: false }) ?? null;
    const now = new Date().toISOString();
    const current = {
        hash: resolveConfigSnapshotHash(snapshot) ?? hashConfigRaw(snapshot.raw),
        bytes: Buffer.byteLength(snapshot.raw, "utf-8"),
        mtimeMs: stat?.mtimeMs ?? null,
        ctimeMs: stat?.ctimeMs ?? null,
        ...resolveConfigStatMetadata(stat),
        hasMeta: hasConfigMeta(snapshot.parsed),
        gatewayMode: resolveGatewayMode(snapshot.resolved),
        observedAt: now,
    };
    let healthState = readConfigHealthStateSync(deps);
    const entry = getConfigHealthEntry(healthState, snapshot.path);
    const backupBaseline = entry.lastKnownGood ??
        readConfigFingerprintForPathSync(deps, `${snapshot.path}.bak`) ??
        undefined;
    const suspicious = resolveConfigObserveSuspiciousReasons({
        bytes: current.bytes,
        hasMeta: current.hasMeta,
        gatewayMode: current.gatewayMode,
        parsed: snapshot.parsed,
        lastKnownGood: backupBaseline,
    });
    if (suspicious.length === 0) {
        if (snapshot.valid) {
            const nextEntry = {
                lastKnownGood: current,
                lastObservedSuspiciousSignature: null,
            };
            if (!sameFingerprint(entry.lastKnownGood, current) ||
                entry.lastObservedSuspiciousSignature !== null) {
                healthState = setConfigHealthEntry(healthState, snapshot.path, nextEntry);
                writeConfigHealthStateSync(deps, healthState);
            }
        }
        return;
    }
    const suspiciousSignature = `${current.hash}:${suspicious.join(",")}`;
    if (entry.lastObservedSuspiciousSignature === suspiciousSignature) {
        return;
    }
    const backup = (backupBaseline?.hash ? backupBaseline : null) ??
        readConfigFingerprintForPathSync(deps, `${snapshot.path}.bak`);
    const clobberedPath = persistClobberedConfigSnapshotSync({
        deps,
        configPath: snapshot.path,
        raw: snapshot.raw,
        observedAt: now,
    });
    deps.logger.warn(`Config observe anomaly: ${snapshot.path} (${suspicious.join(", ")})`);
    (0, io_audit_js_1.appendConfigAuditRecordSync)({
        fs: deps.fs,
        env: deps.env,
        homedir: deps.homedir,
        record: {
            ts: now,
            source: "config-io",
            event: "config.observe",
            phase: "read",
            configPath: snapshot.path,
            pid: process.pid,
            ppid: process.ppid,
            cwd: process.cwd(),
            argv: process.argv.slice(0, 8),
            execArgv: process.execArgv.slice(0, 8),
            exists: true,
            valid: snapshot.valid,
            hash: current.hash,
            bytes: current.bytes,
            mtimeMs: current.mtimeMs,
            ctimeMs: current.ctimeMs,
            dev: current.dev,
            ino: current.ino,
            mode: current.mode,
            nlink: current.nlink,
            uid: current.uid,
            gid: current.gid,
            hasMeta: current.hasMeta,
            gatewayMode: current.gatewayMode,
            suspicious,
            lastKnownGoodHash: entry.lastKnownGood?.hash ?? null,
            lastKnownGoodBytes: entry.lastKnownGood?.bytes ?? null,
            lastKnownGoodMtimeMs: entry.lastKnownGood?.mtimeMs ?? null,
            lastKnownGoodCtimeMs: entry.lastKnownGood?.ctimeMs ?? null,
            lastKnownGoodDev: entry.lastKnownGood?.dev ?? null,
            lastKnownGoodIno: entry.lastKnownGood?.ino ?? null,
            lastKnownGoodMode: entry.lastKnownGood?.mode ?? null,
            lastKnownGoodNlink: entry.lastKnownGood?.nlink ?? null,
            lastKnownGoodUid: entry.lastKnownGood?.uid ?? null,
            lastKnownGoodGid: entry.lastKnownGood?.gid ?? null,
            lastKnownGoodGatewayMode: entry.lastKnownGood?.gatewayMode ?? null,
            backupHash: backup?.hash ?? null,
            backupBytes: backup?.bytes ?? null,
            backupMtimeMs: backup?.mtimeMs ?? null,
            backupCtimeMs: backup?.ctimeMs ?? null,
            backupDev: backup?.dev ?? null,
            backupIno: backup?.ino ?? null,
            backupMode: backup?.mode ?? null,
            backupNlink: backup?.nlink ?? null,
            backupUid: backup?.uid ?? null,
            backupGid: backup?.gid ?? null,
            backupGatewayMode: backup?.gatewayMode ?? null,
            clobberedPath,
            restoredFromBackup: false,
            restoredBackupPath: null,
        },
    });
    healthState = setConfigHealthEntry(healthState, snapshot.path, {
        ...entry,
        lastObservedSuspiciousSignature: suspiciousSignature,
    });
    writeConfigHealthStateSync(deps, healthState);
}
function warnOnConfigMiskeys(raw, logger) {
    if (!raw || typeof raw !== "object") {
        return;
    }
    const gateway = raw.gateway;
    if (!gateway || typeof gateway !== "object") {
        return;
    }
    if ("token" in gateway) {
        logger.warn('Config uses "gateway.token". This key is ignored; use "gateway.auth.token" instead.');
    }
}
function stampConfigVersion(cfg) {
    const now = new Date().toISOString();
    return {
        ...cfg,
        meta: {
            ...cfg.meta,
            lastTouchedVersion: version_js_1.VERSION,
            lastTouchedAt: now,
        },
    };
}
function warnIfConfigFromFuture(cfg, logger) {
    const touched = cfg.meta?.lastTouchedVersion;
    if (!touched) {
        return;
    }
    if ((0, version_js_2.shouldWarnOnTouchedVersion)(version_js_1.VERSION, touched)) {
        logger.warn(`Config was last written by a newer OpenClaw (${touched}); current version is ${version_js_1.VERSION}.`);
    }
}
function resolveConfigPathForDeps(deps) {
    if (deps.configPath) {
        return deps.configPath;
    }
    return (0, paths_js_1.resolveConfigPath)(deps.env, (0, paths_js_1.resolveStateDir)(deps.env, deps.homedir));
}
function normalizeDeps(overrides = {}) {
    return {
        fs: overrides.fs ?? node_fs_1.default,
        json5: overrides.json5 ?? json5_1.default,
        env: overrides.env ?? process.env,
        homedir: overrides.homedir ?? (() => (0, home_dir_js_1.resolveRequiredHomeDir)(overrides.env ?? process.env, node_os_1.default.homedir)),
        configPath: overrides.configPath ?? "",
        logger: overrides.logger ?? console,
    };
}
function maybeLoadDotEnvForConfig(env) {
    // Only hydrate dotenv for the real process env. Callers using injected env
    // objects (tests/diagnostics) should stay isolated.
    if (env !== process.env) {
        return;
    }
    (0, dotenv_js_1.loadDotEnv)({ quiet: true });
}
function parseConfigJson5(raw, json5 = json5_1.default) {
    try {
        return { ok: true, parsed: json5.parse(raw) };
    }
    catch (err) {
        return { ok: false, error: String(err) };
    }
}
function resolveConfigIncludesForRead(parsed, configPath, deps) {
    return (0, includes_js_1.resolveConfigIncludes)(parsed, configPath, {
        readFile: (candidate) => deps.fs.readFileSync(candidate, "utf-8"),
        readFileWithGuards: ({ includePath, resolvedPath, rootRealDir }) => (0, includes_js_1.readConfigIncludeFileWithGuards)({
            includePath,
            resolvedPath,
            rootRealDir,
            ioFs: deps.fs,
        }),
        parseJson: (raw) => deps.json5.parse(raw),
    });
}
function resolveConfigForRead(resolvedIncludes, env) {
    // Apply config.env to process.env BEFORE substitution so ${VAR} can reference config-defined vars.
    if (resolvedIncludes && typeof resolvedIncludes === "object" && "env" in resolvedIncludes) {
        (0, env_vars_js_1.applyConfigEnvVars)(resolvedIncludes, env);
    }
    // Collect missing env var references as warnings instead of throwing,
    // so non-critical config sections with unset vars don't crash the gateway.
    const envWarnings = [];
    return {
        resolvedConfigRaw: (0, env_substitution_js_1.resolveConfigEnvVars)(resolvedIncludes, env, {
            onMissing: (w) => envWarnings.push(w),
        }),
        // Capture env snapshot after substitution for write-time ${VAR} restoration.
        envSnapshotForRestore: { ...env },
        envWarnings,
    };
}
function resolveLegacyConfigForRead(resolvedConfigRaw, sourceRaw) {
    const pluginIds = (0, doctor_contract_registry_js_1.collectRelevantDoctorPluginIds)(resolvedConfigRaw);
    const sourceLegacyIssues = (0, legacy_js_1.findLegacyConfigIssues)(resolvedConfigRaw, sourceRaw, (0, doctor_contract_registry_js_1.listPluginDoctorLegacyConfigRules)({ pluginIds }));
    if (!resolvedConfigRaw || typeof resolvedConfigRaw !== "object") {
        return { effectiveConfigRaw: resolvedConfigRaw, sourceLegacyIssues };
    }
    const compat = (0, runtime_compat_api_js_1.applyRuntimeLegacyConfigMigrations)(resolvedConfigRaw);
    return {
        effectiveConfigRaw: compat.next ?? resolvedConfigRaw,
        sourceLegacyIssues,
    };
}
function createConfigFileSnapshot(params) {
    const sourceConfig = (0, materialize_js_1.asResolvedSourceConfig)(params.sourceConfig);
    const runtimeConfig = (0, materialize_js_1.asRuntimeConfig)(params.runtimeConfig);
    return {
        path: params.path,
        exists: params.exists,
        raw: params.raw,
        parsed: params.parsed,
        sourceConfig,
        resolved: sourceConfig,
        valid: params.valid,
        runtimeConfig,
        config: runtimeConfig,
        hash: params.hash,
        issues: params.issues,
        warnings: params.warnings,
        legacyIssues: params.legacyIssues,
    };
}
async function finalizeReadConfigSnapshotInternalResult(deps, result) {
    await observeConfigSnapshot(deps, result.snapshot);
    return result;
}
function createConfigIO(overrides = {}) {
    const deps = normalizeDeps(overrides);
    const configPath = resolveConfigPathForDeps(deps);
    function observeLoadConfigSnapshot(snapshot) {
        observeConfigSnapshotSync(deps, snapshot);
        return snapshot;
    }
    function finalizeLoadedRuntimeConfig(cfg) {
        const duplicates = (0, agent_dirs_js_1.findDuplicateAgentDirs)(cfg, {
            env: deps.env,
            homedir: deps.homedir,
        });
        if (duplicates.length > 0) {
            throw new agent_dirs_js_1.DuplicateAgentDirError(duplicates);
        }
        (0, env_vars_js_1.applyConfigEnvVars)(cfg, deps.env);
        const enabled = (0, shell_env_js_1.shouldEnableShellEnvFallback)(deps.env) || cfg.env?.shellEnv?.enabled === true;
        if (enabled && !(0, shell_env_js_1.shouldDeferShellEnvFallback)(deps.env)) {
            (0, shell_env_js_1.loadShellEnvFallback)({
                enabled: true,
                env: deps.env,
                expectedKeys: (0, shell_env_expected_keys_js_1.resolveShellEnvExpectedKeys)(deps.env),
                logger: deps.logger,
                timeoutMs: cfg.env?.shellEnv?.timeoutMs ?? (0, shell_env_js_1.resolveShellEnvFallbackTimeoutMs)(deps.env),
            });
        }
        const pendingSecret = AUTO_OWNER_DISPLAY_SECRET_BY_PATH.get(configPath);
        const ownerDisplaySecretResolution = (0, owner_display_js_1.ensureOwnerDisplaySecret)(cfg, () => pendingSecret ?? node_crypto_1.default.randomBytes(32).toString("hex"));
        const cfgWithOwnerDisplaySecret = (0, io_owner_display_secret_js_1.persistGeneratedOwnerDisplaySecret)({
            config: ownerDisplaySecretResolution.config,
            configPath,
            generatedSecret: ownerDisplaySecretResolution.generatedSecret,
            logger: deps.logger,
            state: {
                pendingByPath: AUTO_OWNER_DISPLAY_SECRET_BY_PATH,
                persistInFlight: AUTO_OWNER_DISPLAY_SECRET_PERSIST_IN_FLIGHT,
                persistWarned: AUTO_OWNER_DISPLAY_SECRET_PERSIST_WARNED,
            },
            persistConfig: (nextConfig, options) => writeConfigFile(nextConfig, options),
        });
        return (0, runtime_overrides_js_1.applyConfigOverrides)(cfgWithOwnerDisplaySecret);
    }
    function loadConfig() {
        try {
            maybeLoadDotEnvForConfig(deps.env);
            if (!deps.fs.existsSync(configPath)) {
                if ((0, shell_env_js_1.shouldEnableShellEnvFallback)(deps.env) && !(0, shell_env_js_1.shouldDeferShellEnvFallback)(deps.env)) {
                    (0, shell_env_js_1.loadShellEnvFallback)({
                        enabled: true,
                        env: deps.env,
                        expectedKeys: (0, shell_env_expected_keys_js_1.resolveShellEnvExpectedKeys)(deps.env),
                        logger: deps.logger,
                        timeoutMs: (0, shell_env_js_1.resolveShellEnvFallbackTimeoutMs)(deps.env),
                    });
                }
                return {};
            }
            const raw = deps.fs.readFileSync(configPath, "utf-8");
            const parsed = deps.json5.parse(raw);
            const recovered = (0, io_observe_recovery_js_1.maybeRecoverSuspiciousConfigReadSync)({
                deps,
                configPath,
                raw,
                parsed,
            });
            const effectiveRaw = recovered.raw;
            const effectiveParsed = recovered.parsed;
            const hash = hashConfigRaw(effectiveRaw);
            const readResolution = resolveConfigForRead(resolveConfigIncludesForRead(effectiveParsed, configPath, deps), deps.env);
            const resolvedConfig = readResolution.resolvedConfigRaw;
            const legacyResolution = resolveLegacyConfigForRead(resolvedConfig, effectiveParsed);
            const effectiveConfigRaw = legacyResolution.effectiveConfigRaw;
            for (const w of readResolution.envWarnings) {
                deps.logger.warn(`Config (${configPath}): missing env var "${w.varName}" at ${w.configPath} - feature using this value will be unavailable`);
            }
            warnOnConfigMiskeys(effectiveConfigRaw, deps.logger);
            if (typeof effectiveConfigRaw !== "object" || effectiveConfigRaw === null) {
                observeLoadConfigSnapshot({
                    ...createConfigFileSnapshot({
                        path: configPath,
                        exists: true,
                        raw: effectiveRaw,
                        parsed: effectiveParsed,
                        sourceConfig: {},
                        valid: true,
                        runtimeConfig: {},
                        hash,
                        issues: [],
                        warnings: [],
                        legacyIssues: legacyResolution.sourceLegacyIssues,
                    }),
                });
                return {};
            }
            const preValidationDuplicates = (0, agent_dirs_js_1.findDuplicateAgentDirs)(effectiveConfigRaw, {
                env: deps.env,
                homedir: deps.homedir,
            });
            if (preValidationDuplicates.length > 0) {
                throw new agent_dirs_js_1.DuplicateAgentDirError(preValidationDuplicates);
            }
            const validated = (0, validation_js_1.validateConfigObjectWithPlugins)(effectiveConfigRaw, { env: deps.env });
            if (!validated.ok) {
                observeLoadConfigSnapshot({
                    ...createConfigFileSnapshot({
                        path: configPath,
                        exists: true,
                        raw: effectiveRaw,
                        parsed: effectiveParsed,
                        sourceConfig: coerceConfig(effectiveConfigRaw),
                        valid: false,
                        runtimeConfig: coerceConfig(effectiveConfigRaw),
                        hash,
                        issues: validated.issues,
                        warnings: validated.warnings,
                        legacyIssues: legacyResolution.sourceLegacyIssues,
                    }),
                });
                (0, io_invalid_config_js_1.throwInvalidConfig)({
                    configPath,
                    issues: validated.issues,
                    logger: deps.logger,
                    loggedConfigPaths: loggedInvalidConfigs,
                });
            }
            if (validated.warnings.length > 0) {
                const details = validated.warnings
                    .map((iss) => `- ${(0, safe_text_js_1.sanitizeTerminalText)(iss.path || "<root>")}: ${(0, safe_text_js_1.sanitizeTerminalText)(iss.message)}`)
                    .join("\n");
                deps.logger.warn(`Config warnings:\\n${details}`);
            }
            warnIfConfigFromFuture(validated.config, deps.logger);
            const cfg = (0, materialize_js_1.materializeRuntimeConfig)(validated.config, "load");
            observeLoadConfigSnapshot({
                ...createConfigFileSnapshot({
                    path: configPath,
                    exists: true,
                    raw: effectiveRaw,
                    parsed: effectiveParsed,
                    sourceConfig: coerceConfig(effectiveConfigRaw),
                    valid: true,
                    runtimeConfig: cfg,
                    hash,
                    issues: [],
                    warnings: validated.warnings,
                    legacyIssues: legacyResolution.sourceLegacyIssues,
                }),
            });
            return finalizeLoadedRuntimeConfig(cfg);
        }
        catch (err) {
            if (err instanceof agent_dirs_js_1.DuplicateAgentDirError) {
                deps.logger.error(err.message);
                throw err;
            }
            const error = err;
            if (error?.code === "INVALID_CONFIG") {
                // Fail closed so invalid configs cannot silently fall back to permissive defaults.
                throw err;
            }
            deps.logger.error(`Failed to read config at ${configPath}`, err);
            throw err;
        }
    }
    async function readConfigFileSnapshotInternal() {
        maybeLoadDotEnvForConfig(deps.env);
        const exists = deps.fs.existsSync(configPath);
        if (!exists) {
            const hash = hashConfigRaw(null);
            const config = {};
            const legacyIssues = [];
            return await finalizeReadConfigSnapshotInternalResult(deps, {
                snapshot: createConfigFileSnapshot({
                    path: configPath,
                    exists: false,
                    raw: null,
                    parsed: {},
                    sourceConfig: {},
                    valid: true,
                    runtimeConfig: config,
                    hash,
                    issues: [],
                    warnings: [],
                    legacyIssues,
                }),
            });
        }
        try {
            const raw = deps.fs.readFileSync(configPath, "utf-8");
            const rawHash = hashConfigRaw(raw);
            const parsedRes = parseConfigJson5(raw, deps.json5);
            if (!parsedRes.ok) {
                return await finalizeReadConfigSnapshotInternalResult(deps, {
                    snapshot: createConfigFileSnapshot({
                        path: configPath,
                        exists: true,
                        raw,
                        parsed: {},
                        sourceConfig: {},
                        valid: false,
                        runtimeConfig: {},
                        hash: rawHash,
                        issues: [{ path: "", message: `JSON5 parse failed: ${parsedRes.error}` }],
                        warnings: [],
                        legacyIssues: [],
                    }),
                });
            }
            // Resolve $include directives
            const recovered = await (0, io_observe_recovery_js_1.maybeRecoverSuspiciousConfigRead)({
                deps,
                configPath,
                raw,
                parsed: parsedRes.parsed,
            });
            const effectiveRaw = recovered.raw;
            const effectiveParsed = recovered.parsed;
            const hash = hashConfigRaw(effectiveRaw);
            let resolved;
            try {
                resolved = resolveConfigIncludesForRead(effectiveParsed, configPath, deps);
            }
            catch (err) {
                const message = err instanceof includes_js_1.ConfigIncludeError
                    ? err.message
                    : `Include resolution failed: ${String(err)}`;
                return await finalizeReadConfigSnapshotInternalResult(deps, {
                    snapshot: createConfigFileSnapshot({
                        path: configPath,
                        exists: true,
                        raw: effectiveRaw,
                        parsed: effectiveParsed,
                        // Keep the recovered root file payload here when read healing kicked in.
                        sourceConfig: coerceConfig(effectiveParsed),
                        valid: false,
                        runtimeConfig: coerceConfig(effectiveParsed),
                        hash,
                        issues: [{ path: "", message }],
                        warnings: [],
                        legacyIssues: [],
                    }),
                });
            }
            const readResolution = resolveConfigForRead(resolved, deps.env);
            // Convert missing env var references to config warnings instead of fatal errors.
            // This allows the gateway to start in degraded mode when non-critical config
            // sections reference unset env vars (e.g. optional provider API keys).
            const envVarWarnings = readResolution.envWarnings.map((w) => ({
                path: w.configPath,
                message: `Missing env var "${w.varName}" - feature using this value will be unavailable`,
            }));
            const resolvedConfigRaw = readResolution.resolvedConfigRaw;
            const legacyResolution = resolveLegacyConfigForRead(resolvedConfigRaw, effectiveParsed);
            const effectiveConfigRaw = legacyResolution.effectiveConfigRaw;
            const validated = (0, validation_js_1.validateConfigObjectWithPlugins)(effectiveConfigRaw, { env: deps.env });
            if (!validated.ok) {
                return await finalizeReadConfigSnapshotInternalResult(deps, {
                    snapshot: createConfigFileSnapshot({
                        path: configPath,
                        exists: true,
                        raw: effectiveRaw,
                        parsed: effectiveParsed,
                        sourceConfig: coerceConfig(effectiveConfigRaw),
                        valid: false,
                        runtimeConfig: coerceConfig(effectiveConfigRaw),
                        hash,
                        issues: validated.issues,
                        warnings: [...validated.warnings, ...envVarWarnings],
                        legacyIssues: legacyResolution.sourceLegacyIssues,
                    }),
                });
            }
            warnIfConfigFromFuture(validated.config, deps.logger);
            const snapshotConfig = (0, materialize_js_1.materializeRuntimeConfig)(validated.config, "snapshot");
            return await finalizeReadConfigSnapshotInternalResult(deps, {
                snapshot: createConfigFileSnapshot({
                    path: configPath,
                    exists: true,
                    raw: effectiveRaw,
                    parsed: effectiveParsed,
                    // Use resolvedConfigRaw (after $include and ${ENV} substitution but BEFORE runtime defaults)
                    // for config set/unset operations (issue #6070)
                    sourceConfig: coerceConfig(effectiveConfigRaw),
                    valid: true,
                    runtimeConfig: snapshotConfig,
                    hash,
                    issues: [],
                    warnings: [...validated.warnings, ...envVarWarnings],
                    legacyIssues: legacyResolution.sourceLegacyIssues,
                }),
                envSnapshotForRestore: readResolution.envSnapshotForRestore,
            });
        }
        catch (err) {
            const nodeErr = err;
            let message;
            if (nodeErr?.code === "EACCES") {
                // Permission denied - common in Docker/container deployments where the
                // config file is owned by root but the gateway runs as a non-root user.
                const uid = process.getuid?.();
                const uidHint = typeof uid === "number" ? String(uid) : "$(id -u)";
                message = [
                    `read failed: ${String(err)}`,
                    ``,
                    `Config file is not readable by the current process. If running in a container`,
                    `or 1-click deployment, fix ownership with:`,
                    `  chown ${uidHint} "${configPath}"`,
                    `Then restart the gateway.`,
                ].join("\n");
                deps.logger.error(message);
            }
            else {
                message = `read failed: ${String(err)}`;
            }
            return await finalizeReadConfigSnapshotInternalResult(deps, {
                snapshot: createConfigFileSnapshot({
                    path: configPath,
                    exists: true,
                    raw: null,
                    parsed: {},
                    sourceConfig: {},
                    valid: false,
                    runtimeConfig: {},
                    hash: hashConfigRaw(null),
                    issues: [{ path: "", message }],
                    warnings: [],
                    legacyIssues: [],
                }),
            });
        }
    }
    async function readConfigFileSnapshot() {
        const result = await readConfigFileSnapshotInternal();
        return result.snapshot;
    }
    async function readConfigFileSnapshotForWrite() {
        const result = await readConfigFileSnapshotInternal();
        return {
            snapshot: result.snapshot,
            writeOptions: {
                envSnapshotForRestore: result.envSnapshotForRestore,
                expectedConfigPath: configPath,
            },
        };
    }
    async function readBestEffortConfig() {
        const result = await readConfigFileSnapshotInternal();
        if (!result.snapshot.valid) {
            return result.snapshot.config;
        }
        return finalizeLoadedRuntimeConfig((0, materialize_js_1.materializeRuntimeConfig)(result.snapshot.sourceConfig, "load"));
    }
    async function readSourceConfigBestEffort() {
        maybeLoadDotEnvForConfig(deps.env);
        const exists = deps.fs.existsSync(configPath);
        if (!exists) {
            return {};
        }
        try {
            const raw = deps.fs.readFileSync(configPath, "utf-8");
            const parsedRes = parseConfigJson5(raw, deps.json5);
            if (!parsedRes.ok) {
                return {};
            }
            const recovered = await (0, io_observe_recovery_js_1.maybeRecoverSuspiciousConfigRead)({
                deps,
                configPath,
                raw,
                parsed: parsedRes.parsed,
            });
            let resolved;
            try {
                resolved = resolveConfigIncludesForRead(recovered.parsed, configPath, deps);
            }
            catch {
                return coerceConfig(recovered.parsed);
            }
            const readResolution = resolveConfigForRead(resolved, deps.env);
            const legacyResolution = resolveLegacyConfigForRead(readResolution.resolvedConfigRaw, recovered.parsed);
            return coerceConfig(legacyResolution.effectiveConfigRaw);
        }
        catch {
            return {};
        }
    }
    async function writeConfigFile(cfg, options = {}) {
        clearConfigCache();
        let persistCandidate = cfg;
        const snapshot = options.baseSnapshot ?? (await readConfigFileSnapshotInternal()).snapshot;
        let envRefMap = null;
        let changedPaths = null;
        if (snapshot.valid && snapshot.exists) {
            persistCandidate = (0, io_write_prepare_js_1.resolvePersistCandidateForWrite)({
                runtimeConfig: snapshot.config,
                sourceConfig: snapshot.resolved,
                nextConfig: cfg,
            });
            try {
                const resolvedIncludes = (0, includes_js_1.resolveConfigIncludes)(snapshot.parsed, configPath, {
                    readFile: (candidate) => deps.fs.readFileSync(candidate, "utf-8"),
                    readFileWithGuards: ({ includePath, resolvedPath, rootRealDir }) => (0, includes_js_1.readConfigIncludeFileWithGuards)({
                        includePath,
                        resolvedPath,
                        rootRealDir,
                        ioFs: deps.fs,
                    }),
                    parseJson: (raw) => deps.json5.parse(raw),
                });
                const collected = new Map();
                collectEnvRefPaths(resolvedIncludes, "", collected);
                if (collected.size > 0) {
                    envRefMap = collected;
                    changedPaths = new Set();
                    (0, io_write_prepare_js_1.collectChangedPaths)(snapshot.config, cfg, "", changedPaths);
                }
            }
            catch {
                envRefMap = null;
            }
        }
        const validated = (0, validation_js_1.validateConfigObjectRawWithPlugins)(persistCandidate, { env: deps.env });
        if (!validated.ok) {
            const issue = validated.issues[0];
            const pathLabel = issue?.path ? issue.path : "<root>";
            const issueMessage = issue?.message ?? "invalid";
            throw new Error((0, io_write_prepare_js_1.formatConfigValidationFailure)(pathLabel, issueMessage));
        }
        if (validated.warnings.length > 0) {
            const details = validated.warnings
                .map((warning) => `- ${warning.path}: ${warning.message}`)
                .join("\n");
            deps.logger.warn(`Config warnings:\n${details}`);
        }
        // Restore ${VAR} env var references that were resolved during config loading.
        // Read the current file (pre-substitution) and restore any references whose
        // resolved values match the incoming config - so we don't overwrite
        // "${ANTHROPIC_API_KEY}" with "sk-ant-..." when the caller didn't change it.
        //
        // We use only the root file's parsed content (no $include resolution) to avoid
        // pulling values from included files into the root config on write-back.
        // Use persistCandidate (the merge-patched value before validation) rather than
        // validated.config, because plugin/channel AJV validation may inject schema
        // defaults (e.g., enrichGroupParticipantsFromContacts) that should not be
        // persisted to disk (issue #56772).
        // Apply legacy web-search normalization so that migration results are still
        // persisted even though we bypass validated.config.
        let cfgToWrite = persistCandidate;
        try {
            if (deps.fs.existsSync(configPath)) {
                const currentRaw = await deps.fs.promises.readFile(configPath, "utf-8");
                const parsedRes = parseConfigJson5(currentRaw, deps.json5);
                if (parsedRes.ok) {
                    // Use env snapshot from when config was loaded (if available) to avoid
                    // TOCTOU issues where env changes between load and write. Falls back to
                    // live env if no snapshot exists (e.g., first write before any load).
                    const envForRestore = options.envSnapshotForRestore ?? deps.env;
                    cfgToWrite = (0, env_preserve_js_1.restoreEnvVarRefs)(cfgToWrite, parsedRes.parsed, envForRestore);
                }
            }
        }
        catch {
            // If reading the current file fails, write cfg as-is (no env restoration)
        }
        const dir = node_path_1.default.dirname(configPath);
        await deps.fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
        await tightenStateDirPermissionsIfNeeded({
            configPath,
            env: deps.env,
            homedir: deps.homedir,
            fsModule: deps.fs,
        });
        const outputConfigBase = envRefMap && changedPaths
            ? (0, io_write_prepare_js_1.restoreEnvRefsFromMap)(cfgToWrite, "", envRefMap, changedPaths)
            : cfgToWrite;
        let outputConfig = outputConfigBase;
        if (options.unsetPaths?.length) {
            for (const unsetPath of options.unsetPaths) {
                if (!Array.isArray(unsetPath) || unsetPath.length === 0) {
                    continue;
                }
                const unsetResult = (0, io_write_prepare_js_1.unsetPathForWrite)(outputConfig, unsetPath);
                if (unsetResult.changed) {
                    outputConfig = unsetResult.next;
                }
            }
        }
        // Do NOT apply runtime defaults when writing - user config should only contain
        // explicitly set values. Runtime defaults are applied when loading (issue #6070).
        const stampedOutputConfig = stampConfigVersion(outputConfig);
        const json = JSON.stringify(stampedOutputConfig, null, 2).trimEnd().concat("\n");
        const nextHash = hashConfigRaw(json);
        const previousHash = resolveConfigSnapshotHash(snapshot);
        const changedPathCount = changedPaths?.size;
        const previousBytes = typeof snapshot.raw === "string" ? Buffer.byteLength(snapshot.raw, "utf-8") : null;
        const nextBytes = Buffer.byteLength(json, "utf-8");
        const previousStat = snapshot.exists
            ? await deps.fs.promises.stat(configPath).catch(() => null)
            : null;
        const hasMetaBefore = hasConfigMeta(snapshot.parsed);
        const hasMetaAfter = hasConfigMeta(stampedOutputConfig);
        const gatewayModeBefore = resolveGatewayMode(snapshot.resolved);
        const gatewayModeAfter = resolveGatewayMode(stampedOutputConfig);
        const suspiciousReasons = resolveConfigWriteSuspiciousReasons({
            existsBefore: snapshot.exists,
            previousBytes,
            nextBytes,
            hasMetaBefore,
            gatewayModeBefore,
            gatewayModeAfter,
        });
        const logConfigOverwrite = () => {
            if (!snapshot.exists) {
                return;
            }
            const isVitest = deps.env.VITEST === "true";
            const shouldLogInVitest = deps.env.OPENCLAW_TEST_CONFIG_OVERWRITE_LOG === "1";
            if (isVitest && !shouldLogInVitest) {
                return;
            }
            deps.logger.warn((0, io_audit_js_1.formatConfigOverwriteLogMessage)({
                configPath,
                previousHash: previousHash ?? null,
                nextHash,
                changedPathCount,
            }));
        };
        const logConfigWriteAnomalies = () => {
            if (suspiciousReasons.length === 0) {
                return;
            }
            // Tests often write minimal configs (missing meta, etc); keep output quiet unless requested.
            const isVitest = deps.env.VITEST === "true";
            const shouldLogInVitest = deps.env.OPENCLAW_TEST_CONFIG_WRITE_ANOMALY_LOG === "1";
            if (isVitest && !shouldLogInVitest) {
                return;
            }
            deps.logger.warn(`Config write anomaly: ${configPath} (${suspiciousReasons.join(", ")})`);
        };
        const previousMetadata = resolveConfigStatMetadata(previousStat);
        const auditRecordBase = (0, io_audit_js_1.createConfigWriteAuditRecordBase)({
            configPath,
            env: deps.env,
            existsBefore: snapshot.exists,
            previousHash: previousHash ?? null,
            nextHash,
            previousBytes,
            nextBytes,
            previousMetadata,
            changedPathCount,
            hasMetaBefore,
            hasMetaAfter,
            gatewayModeBefore,
            gatewayModeAfter,
            suspicious: suspiciousReasons,
        });
        const appendWriteAudit = async (result, err, nextStat) => {
            await (0, io_audit_js_1.appendConfigAuditRecord)({
                fs: deps.fs,
                env: deps.env,
                homedir: deps.homedir,
                record: (0, io_audit_js_1.finalizeConfigWriteAuditRecord)({
                    base: auditRecordBase,
                    result,
                    err,
                    nextMetadata: resolveConfigStatMetadata(nextStat ?? null),
                }),
            });
        };
        const tmp = node_path_1.default.join(dir, `${node_path_1.default.basename(configPath)}.${process.pid}.${node_crypto_1.default.randomUUID()}.tmp`);
        try {
            await deps.fs.promises.writeFile(tmp, json, {
                encoding: "utf-8",
                mode: 0o600,
            });
            if (deps.fs.existsSync(configPath)) {
                await (0, backup_rotation_js_1.maintainConfigBackups)(configPath, deps.fs.promises);
            }
            try {
                await deps.fs.promises.rename(tmp, configPath);
            }
            catch (err) {
                const code = err.code;
                // Windows doesn't reliably support atomic replace via rename when dest exists.
                if (code === "EPERM" || code === "EEXIST") {
                    await deps.fs.promises.copyFile(tmp, configPath);
                    await deps.fs.promises.chmod(configPath, 0o600).catch(() => {
                        // best-effort
                    });
                    await deps.fs.promises.unlink(tmp).catch(() => {
                        // best-effort
                    });
                    logConfigOverwrite();
                    logConfigWriteAnomalies();
                    await appendWriteAudit("copy-fallback", undefined, await deps.fs.promises.stat(configPath).catch(() => null));
                    return { persistedHash: nextHash };
                }
                await deps.fs.promises.unlink(tmp).catch(() => {
                    // best-effort
                });
                throw err;
            }
            logConfigOverwrite();
            logConfigWriteAnomalies();
            await appendWriteAudit("rename", undefined, await deps.fs.promises.stat(configPath).catch(() => null));
            return { persistedHash: nextHash };
        }
        catch (err) {
            await appendWriteAudit("failed", err);
            throw err;
        }
    }
    return {
        configPath,
        loadConfig,
        readBestEffortConfig,
        readSourceConfigBestEffort,
        readConfigFileSnapshot,
        readConfigFileSnapshotForWrite,
        writeConfigFile,
    };
}
// NOTE: These wrappers intentionally do *not* cache the resolved config path at
// module scope. `OPENCLAW_CONFIG_PATH` (and friends) are expected to work even
// when set after the module has been imported (tests, one-off scripts, etc.).
const AUTO_OWNER_DISPLAY_SECRET_BY_PATH = new Map();
const AUTO_OWNER_DISPLAY_SECRET_PERSIST_IN_FLIGHT = new Set();
const AUTO_OWNER_DISPLAY_SECRET_PERSIST_WARNED = new Set();
function clearConfigCache() {
    // Compat shim: runtime snapshot is the only in-process cache now.
}
function registerConfigWriteListener(listener) {
    return (0, runtime_snapshot_js_1.registerRuntimeConfigWriteListener)(listener);
}
function isCompatibleTopLevelRuntimeProjectionShape(params) {
    const runtime = params.runtimeSnapshot;
    const candidate = params.candidate;
    for (const key of Object.keys(runtime)) {
        if (!Object.hasOwn(candidate, key)) {
            return false;
        }
        const runtimeValue = runtime[key];
        const candidateValue = candidate[key];
        const runtimeType = Array.isArray(runtimeValue)
            ? "array"
            : runtimeValue === null
                ? "null"
                : typeof runtimeValue;
        const candidateType = Array.isArray(candidateValue)
            ? "array"
            : candidateValue === null
                ? "null"
                : typeof candidateValue;
        if (runtimeType !== candidateType) {
            return false;
        }
    }
    return true;
}
function projectConfigOntoRuntimeSourceSnapshot(config) {
    const runtimeConfigSnapshot = (0, runtime_snapshot_js_1.getRuntimeConfigSnapshot)();
    const runtimeConfigSourceSnapshot = (0, runtime_snapshot_js_1.getRuntimeConfigSourceSnapshot)();
    if (!runtimeConfigSnapshot || !runtimeConfigSourceSnapshot) {
        return config;
    }
    if (config === runtimeConfigSnapshot) {
        return runtimeConfigSourceSnapshot;
    }
    // This projection expects callers to pass config objects derived from the
    // active runtime snapshot (for example shallow/deep clones with targeted edits).
    // For structurally unrelated configs, skip projection to avoid accidental
    // merge-patch deletions or reintroducing resolved values into source refs.
    if (!isCompatibleTopLevelRuntimeProjectionShape({
        runtimeSnapshot: runtimeConfigSnapshot,
        candidate: config,
    })) {
        return config;
    }
    const projectedSource = coerceConfig((0, io_write_prepare_js_1.projectSourceOntoRuntimeShape)(runtimeConfigSourceSnapshot, runtimeConfigSnapshot));
    const runtimePatch = (0, io_write_prepare_js_1.createMergePatch)(runtimeConfigSnapshot, config);
    return coerceConfig((0, merge_patch_js_1.applyMergePatch)(projectedSource, runtimePatch));
}
function loadConfig() {
    // First successful load becomes the process snapshot. Long-lived runtimes
    // should swap this snapshot via explicit reload/watcher paths instead of
    // reparsing openclaw.json on hot code paths.
    return (0, runtime_snapshot_js_1.loadPinnedRuntimeConfig)(() => createConfigIO().loadConfig());
}
function getRuntimeConfig() {
    return loadConfig();
}
async function readBestEffortConfig() {
    return await createConfigIO().readBestEffortConfig();
}
async function readSourceConfigBestEffort() {
    return await createConfigIO().readSourceConfigBestEffort();
}
async function readConfigFileSnapshot() {
    return await createConfigIO().readConfigFileSnapshot();
}
async function readSourceConfigSnapshot() {
    return await readConfigFileSnapshot();
}
async function readConfigFileSnapshotForWrite() {
    return await createConfigIO().readConfigFileSnapshotForWrite();
}
async function readSourceConfigSnapshotForWrite() {
    return await readConfigFileSnapshotForWrite();
}
async function writeConfigFile(cfg, options = {}) {
    const io = createConfigIO();
    let nextCfg = cfg;
    const runtimeConfigSnapshot = (0, runtime_snapshot_js_1.getRuntimeConfigSnapshot)();
    const runtimeConfigSourceSnapshot = (0, runtime_snapshot_js_1.getRuntimeConfigSourceSnapshot)();
    const hadRuntimeSnapshot = Boolean(runtimeConfigSnapshot);
    const hadBothSnapshots = Boolean(runtimeConfigSnapshot && runtimeConfigSourceSnapshot);
    if (hadBothSnapshots) {
        const runtimePatch = (0, io_write_prepare_js_1.createMergePatch)(runtimeConfigSnapshot, cfg);
        nextCfg = coerceConfig((0, merge_patch_js_1.applyMergePatch)(runtimeConfigSourceSnapshot, runtimePatch));
    }
    const writeResult = await io.writeConfigFile(nextCfg, {
        envSnapshotForRestore: (0, io_write_prepare_js_1.resolveWriteEnvSnapshotForPath)({
            actualConfigPath: io.configPath,
            expectedConfigPath: options.expectedConfigPath,
            envSnapshotForRestore: options.envSnapshotForRestore,
        }),
        unsetPaths: options.unsetPaths,
        skipRuntimeSnapshotRefresh: options.skipRuntimeSnapshotRefresh,
    });
    if (options.skipRuntimeSnapshotRefresh &&
        !hadRuntimeSnapshot &&
        !(0, runtime_snapshot_js_1.getRuntimeConfigSnapshotRefreshHandler)()) {
        return;
    }
    const notifyCommittedWrite = () => {
        const currentRuntimeConfig = (0, runtime_snapshot_js_1.getRuntimeConfigSnapshot)();
        if (!currentRuntimeConfig) {
            return;
        }
        (0, runtime_snapshot_js_1.notifyRuntimeConfigWriteListeners)({
            configPath: io.configPath,
            sourceConfig: nextCfg,
            runtimeConfig: currentRuntimeConfig,
            persistedHash: writeResult.persistedHash,
            writtenAtMs: Date.now(),
        });
    };
    // Keep the last-known-good runtime snapshot active until the specialized refresh path
    // succeeds, so concurrent readers do not observe unresolved SecretRefs mid-refresh.
    await (0, runtime_snapshot_js_1.finalizeRuntimeSnapshotWrite)({
        nextSourceConfig: nextCfg,
        hadRuntimeSnapshot,
        hadBothSnapshots,
        loadFreshConfig: () => io.loadConfig(),
        notifyCommittedWrite,
        formatRefreshError: (error) => (0, errors_js_1.formatErrorMessage)(error),
        createRefreshError: (detail, cause) => new ConfigRuntimeRefreshError(`Config was written to ${io.configPath}, but runtime snapshot refresh failed: ${detail}`, { cause }),
    });
}
