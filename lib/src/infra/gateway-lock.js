"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GatewayLockError = void 0;
exports.acquireGatewayLock = acquireGatewayLock;
const node_child_process_1 = require("node:child_process");
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_net_1 = __importDefault(require("node:net"));
const node_path_1 = __importDefault(require("node:path"));
const zod_1 = require("zod");
const paths_js_1 = require("../config/paths.js");
const pid_alive_js_1 = require("../shared/pid-alive.js");
const zod_parse_js_1 = require("../utils/zod-parse.js");
const gateway_process_argv_js_1 = require("./gateway-process-argv.js");
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_POLL_INTERVAL_MS = 100;
const DEFAULT_STALE_MS = 30000;
const DEFAULT_PORT_PROBE_TIMEOUT_MS = 1000;
const LockPayloadSchema = zod_1.z.object({
    pid: zod_1.z.number(),
    createdAt: zod_1.z.string(),
    configPath: zod_1.z.string(),
    startTime: zod_1.z.number().optional(),
});
class GatewayLockError extends Error {
    constructor(message, cause) {
        super(message);
        this.cause = cause;
        this.name = "GatewayLockError";
    }
}
exports.GatewayLockError = GatewayLockError;
function readLinuxCmdline(pid) {
    try {
        const raw = node_fs_1.default.readFileSync(`/proc/${pid}/cmdline`, "utf8");
        return (0, gateway_process_argv_js_1.parseProcCmdline)(raw);
    }
    catch {
        return null;
    }
}
const CMDLINE_EXEC_TIMEOUT_MS = 1000;
/**
 * Read the command line of a Windows process via `wmic`.
 * Returns an argv-style array, or null when the lookup fails (process gone,
 * `wmic` missing/deprecated, timeout, etc.).
 */
function readWindowsCmdline(pid) {
    try {
        // Omit `encoding` so execFileSync returns a Buffer — wmic emits UTF-16LE
        // (with BOM) on most Windows 10/11 builds, which would be garbled as UTF-8.
        const buf = (0, node_child_process_1.execFileSync)("wmic", ["process", "where", `processid=${pid}`, "get", "CommandLine", "/value"], { timeout: CMDLINE_EXEC_TIMEOUT_MS, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
        const raw = buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe
            ? buf.toString("utf16le")
            : buf.toString("utf8");
        const match = raw.match(/CommandLine=(.+)/);
        if (!match) {
            return null;
        }
        return (0, gateway_process_argv_js_1.parseWindowsCmdline)(match[1].trim());
    }
    catch {
        return null;
    }
}
/**
 * Read the command line of a macOS/BSD process via `ps`.
 *
 * `ps -o command=` outputs an unquoted flat string, so the naive whitespace
 * split will misparse paths containing spaces. This is acceptable because
 * standard macOS install paths do not contain spaces, and when the split
 * does fail the caller falls back to "alive" (conservative).
 */
function readDarwinCmdline(pid) {
    try {
        const raw = (0, node_child_process_1.execFileSync)("ps", ["-p", String(pid), "-o", "command="], {
            encoding: "utf8",
            timeout: CMDLINE_EXEC_TIMEOUT_MS,
            stdio: ["ignore", "pipe", "ignore"],
        });
        const line = raw.trim();
        if (!line) {
            return null;
        }
        return line.split(/\s+/).filter(Boolean);
    }
    catch {
        return null;
    }
}
function readLinuxStartTime(pid) {
    try {
        const raw = node_fs_1.default.readFileSync(`/proc/${pid}/stat`, "utf8").trim();
        const closeParen = raw.lastIndexOf(")");
        if (closeParen < 0) {
            return null;
        }
        const rest = raw.slice(closeParen + 1).trim();
        const fields = rest.split(/\s+/);
        const startTime = Number.parseInt(fields[19] ?? "", 10);
        return Number.isFinite(startTime) ? startTime : null;
    }
    catch {
        return null;
    }
}
async function checkPortFree(port, host = "127.0.0.1") {
    return await new Promise((resolve) => {
        const socket = node_net_1.default.createConnection({ port, host });
        let settled = false;
        const finish = (result) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timer);
            socket.removeAllListeners();
            socket.destroy();
            resolve(result);
        };
        const timer = setTimeout(() => {
            // Conservative for liveness checks: timeout usually means no responsive
            // local listener, so treat the lock owner as stale.
            finish(true);
        }, DEFAULT_PORT_PROBE_TIMEOUT_MS);
        socket.once("connect", () => {
            finish(false);
        });
        socket.once("error", () => {
            finish(true);
        });
    });
}
function defaultReadProcessCmdline(pid, platform) {
    if (platform === "linux") {
        return readLinuxCmdline(pid);
    }
    if (platform === "win32") {
        return readWindowsCmdline(pid);
    }
    if (platform === "darwin") {
        return readDarwinCmdline(pid);
    }
    return null;
}
async function resolveGatewayOwnerStatus(pid, payload, platform, port, readCmdline) {
    if (port != null) {
        const portFree = await checkPortFree(port);
        if (portFree) {
            return "dead";
        }
    }
    if (!(0, pid_alive_js_1.isPidAlive)(pid)) {
        return "dead";
    }
    // On Linux, an extra start-time comparison catches PID recycling even when
    // the replacement process also looks like a gateway (same argv shape).
    if (platform === "linux") {
        const payloadStartTime = payload?.startTime;
        if (Number.isFinite(payloadStartTime)) {
            const currentStartTime = readLinuxStartTime(pid);
            if (currentStartTime == null) {
                return "unknown";
            }
            return currentStartTime === payloadStartTime ? "alive" : "dead";
        }
    }
    const readFn = readCmdline ?? ((p) => defaultReadProcessCmdline(p, platform));
    const args = readFn(pid);
    if (!args) {
        // Cmdline reader unavailable or failed. On Linux legacy locks (no
        // start-time), "unknown" lets the stale-lock heuristic eventually reclaim
        // very old locks. On win32/darwin/other, conservatively assume "alive" to
        // preserve single-instance guarantees when wmic/ps is unavailable.
        return platform === "linux" ? "unknown" : "alive";
    }
    return (0, gateway_process_argv_js_1.isGatewayArgv)(args) ? "alive" : "dead";
}
async function readLockPayload(lockPath) {
    try {
        const raw = await promises_1.default.readFile(lockPath, "utf8");
        return (0, zod_parse_js_1.safeParseJsonWithSchema)(LockPayloadSchema, raw);
    }
    catch {
        return null;
    }
}
function resolveGatewayLockPath(env, lockDir = (0, paths_js_1.resolveGatewayLockDir)()) {
    const stateDir = (0, paths_js_1.resolveStateDir)(env);
    const configPath = (0, paths_js_1.resolveConfigPath)(env, stateDir);
    const hash = (0, node_crypto_1.createHash)("sha256").update(configPath).digest("hex").slice(0, 8);
    const lockPath = node_path_1.default.join(lockDir, `gateway.${hash}.lock`);
    return { lockPath, configPath };
}
async function acquireGatewayLock(opts = {}) {
    const env = opts.env ?? process.env;
    const allowInTests = opts.allowInTests === true;
    if (env.OPENCLAW_ALLOW_MULTI_GATEWAY === "1" ||
        (!allowInTests && (env.VITEST || env.NODE_ENV === "test"))) {
        return null;
    }
    const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const pollIntervalMs = opts.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    const staleMs = opts.staleMs ?? DEFAULT_STALE_MS;
    const platform = opts.platform ?? process.platform;
    const port = opts.port;
    const now = opts.now ?? Date.now;
    const sleep = opts.sleep ?? (async (ms) => await new Promise((resolve) => setTimeout(resolve, ms)));
    const { lockPath, configPath } = resolveGatewayLockPath(env, opts.lockDir);
    await promises_1.default.mkdir(node_path_1.default.dirname(lockPath), { recursive: true });
    const startedAt = now();
    let lastPayload = null;
    while (now() - startedAt < timeoutMs) {
        try {
            const handle = await promises_1.default.open(lockPath, "wx");
            const startTime = platform === "linux" ? readLinuxStartTime(process.pid) : null;
            const payload = {
                pid: process.pid,
                createdAt: new Date(now()).toISOString(),
                configPath,
            };
            if (typeof startTime === "number" && Number.isFinite(startTime)) {
                payload.startTime = startTime;
            }
            await handle.writeFile(JSON.stringify(payload), "utf8");
            return {
                lockPath,
                configPath,
                release: async () => {
                    await handle.close().catch(() => undefined);
                    await promises_1.default.rm(lockPath, { force: true });
                },
            };
        }
        catch (err) {
            const code = err.code;
            if (code !== "EEXIST") {
                throw new GatewayLockError(`failed to acquire gateway lock at ${lockPath}`, err);
            }
            lastPayload = await readLockPayload(lockPath);
            const ownerPid = lastPayload?.pid;
            const ownerStatus = ownerPid
                ? await resolveGatewayOwnerStatus(ownerPid, lastPayload, platform, port, opts.readProcessCmdline)
                : "unknown";
            if (ownerStatus === "dead" && ownerPid) {
                await promises_1.default.rm(lockPath, { force: true });
                continue;
            }
            if (ownerStatus !== "alive") {
                let stale = false;
                if (lastPayload?.createdAt) {
                    const createdAt = Date.parse(lastPayload.createdAt);
                    stale = Number.isFinite(createdAt) ? now() - createdAt > staleMs : false;
                }
                if (!stale) {
                    try {
                        const st = await promises_1.default.stat(lockPath);
                        stale = now() - st.mtimeMs > staleMs;
                    }
                    catch {
                        // On Windows or locked filesystems we may be unable to stat the
                        // lock file even though the existing gateway is still healthy.
                        // Treat the lock as non-stale so we keep waiting instead of
                        // forcefully removing another gateway's lock.
                        stale = false;
                    }
                }
                if (stale) {
                    await promises_1.default.rm(lockPath, { force: true });
                    continue;
                }
            }
            await sleep(pollIntervalMs);
        }
    }
    const owner = lastPayload?.pid ? ` (pid ${lastPayload.pid})` : "";
    throw new GatewayLockError(`gateway already running${owner}; lock timeout after ${timeoutMs}ms`);
}
