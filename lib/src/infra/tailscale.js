"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findTailscaleBinary = findTailscaleBinary;
exports.getTailnetHostname = getTailnetHostname;
exports.getTestTailscaleBinaryOverride = getTestTailscaleBinaryOverride;
exports.getTailscaleBinary = getTailscaleBinary;
exports.readTailscaleStatusJson = readTailscaleStatusJson;
exports.ensureGoInstalled = ensureGoInstalled;
exports.ensureTailscaledInstalled = ensureTailscaledInstalled;
exports.ensureFunnel = ensureFunnel;
exports.enableTailscaleServe = enableTailscaleServe;
exports.disableTailscaleServe = disableTailscaleServe;
exports.enableTailscaleFunnel = enableTailscaleFunnel;
exports.disableTailscaleFunnel = disableTailscaleFunnel;
exports.readTailscaleWhoisIdentity = readTailscaleWhoisIdentity;
const node_fs_1 = require("node:fs");
const command_format_js_1 = require("../cli/command-format.js");
const prompt_js_1 = require("../cli/prompt.js");
const globals_js_1 = require("../globals.js");
const exec_js_1 = require("../process/exec.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const theme_js_1 = require("../terminal/theme.js");
const binaries_js_1 = require("./binaries.js");
function parsePossiblyNoisyJsonObject(stdout) {
    const trimmed = stdout.trim();
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
        return JSON.parse(trimmed.slice(start, end + 1));
    }
    return JSON.parse(trimmed);
}
/**
 * Locate Tailscale binary using multiple strategies:
 * 1. PATH lookup (via which command)
 * 2. Known macOS app path
 * 3. find /Applications for Tailscale.app
 * 4. locate database (if available)
 *
 * @returns Path to Tailscale binary or null if not found
 */
async function findTailscaleBinary() {
    // Helper to check if a binary exists and is executable
    const checkBinary = async (path) => {
        if (!path || !(0, node_fs_1.existsSync)(path)) {
            return false;
        }
        try {
            // Use Promise.race with runExec to implement timeout
            await Promise.race([
                (0, exec_js_1.runExec)(path, ["--version"], { timeoutMs: 3000 }),
                new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
            ]);
            return true;
        }
        catch {
            return false;
        }
    };
    // Strategy 1: which command
    try {
        const { stdout } = await (0, exec_js_1.runExec)("which", ["tailscale"]);
        const fromPath = stdout.trim();
        if (fromPath && (await checkBinary(fromPath))) {
            return fromPath;
        }
    }
    catch {
        // which failed, continue
    }
    // Strategy 2: Known macOS app path
    const macAppPath = "/Applications/Tailscale.app/Contents/MacOS/Tailscale";
    if (await checkBinary(macAppPath)) {
        return macAppPath;
    }
    // Strategy 3: find command in /Applications
    try {
        const { stdout } = await (0, exec_js_1.runExec)("find", [
            "/Applications",
            "-maxdepth",
            "3",
            "-name",
            "Tailscale",
            "-path",
            "*/Tailscale.app/Contents/MacOS/Tailscale",
        ], { timeoutMs: 5000 });
        const found = stdout.trim().split("\n")[0];
        if (found && (await checkBinary(found))) {
            return found;
        }
    }
    catch {
        // find failed, continue
    }
    // Strategy 4: locate command
    try {
        const { stdout } = await (0, exec_js_1.runExec)("locate", ["Tailscale.app"]);
        const candidates = stdout
            .trim()
            .split("\n")
            .filter((line) => line.includes("/Tailscale.app/Contents/MacOS/Tailscale"));
        for (const candidate of candidates) {
            if (await checkBinary(candidate)) {
                return candidate;
            }
        }
    }
    catch {
        // locate failed, continue
    }
    return null;
}
async function getTailnetHostname(exec = exec_js_1.runExec, detectedBinary) {
    // Derive tailnet hostname (or IP fallback) from tailscale status JSON.
    const candidates = detectedBinary
        ? [detectedBinary]
        : ["tailscale", "/Applications/Tailscale.app/Contents/MacOS/Tailscale"];
    let lastError;
    for (const candidate of candidates) {
        if (candidate.startsWith("/") && !(0, node_fs_1.existsSync)(candidate)) {
            continue;
        }
        try {
            const { stdout } = await exec(candidate, ["status", "--json"], {
                timeoutMs: 5000,
                maxBuffer: 400000,
            });
            const parsed = stdout ? parsePossiblyNoisyJsonObject(stdout) : {};
            const self = typeof parsed.Self === "object" && parsed.Self !== null
                ? parsed.Self
                : undefined;
            const dns = typeof self?.DNSName === "string" ? self.DNSName : undefined;
            const ips = Array.isArray(self?.TailscaleIPs)
                ? (parsed.Self.TailscaleIPs ?? [])
                : [];
            if (dns && dns.length > 0) {
                return dns.replace(/\.$/, "");
            }
            if (ips.length > 0) {
                return ips[0];
            }
            throw new Error("Could not determine Tailscale DNS or IP");
        }
        catch (err) {
            lastError = err;
        }
    }
    throw lastError ?? new Error("Could not determine Tailscale DNS or IP");
}
/**
 * Get the Tailscale binary command to use.
 * Returns a cached detected binary or the default "tailscale" command.
 */
let cachedTailscaleBinary = null;
function getTestTailscaleBinaryOverride(env = process.env) {
    const forcedBinary = env.OPENCLAW_TEST_TAILSCALE_BINARY?.trim();
    if (!forcedBinary) {
        return null;
    }
    if (env.VITEST || env.NODE_ENV === "test") {
        return forcedBinary;
    }
    return null;
}
async function getTailscaleBinary() {
    const forcedBinary = getTestTailscaleBinaryOverride();
    if (forcedBinary) {
        cachedTailscaleBinary = forcedBinary;
        return forcedBinary;
    }
    if (cachedTailscaleBinary) {
        return cachedTailscaleBinary;
    }
    cachedTailscaleBinary = await findTailscaleBinary();
    return cachedTailscaleBinary ?? "tailscale";
}
async function readTailscaleStatusJson(exec = exec_js_1.runExec, opts) {
    const tailscaleBin = await getTailscaleBinary();
    const { stdout } = await exec(tailscaleBin, ["status", "--json"], {
        timeoutMs: opts?.timeoutMs ?? 5000,
        maxBuffer: 400000,
    });
    return stdout ? parsePossiblyNoisyJsonObject(stdout) : {};
}
async function ensureGoInstalled(exec = exec_js_1.runExec, prompt = prompt_js_1.promptYesNo, runtime = runtime_js_1.defaultRuntime) {
    // Ensure Go toolchain is present; offer Homebrew install if missing.
    const hasGo = await exec("go", ["version"]).then(() => true, () => false);
    if (hasGo) {
        return;
    }
    const install = await prompt("Go is not installed. Install via Homebrew (brew install go)?", true);
    if (!install) {
        runtime.error("Go is required to build tailscaled from source. Aborting.");
        runtime.exit(1);
    }
    (0, globals_js_1.logVerbose)("Installing Go via Homebrew…");
    await exec("brew", ["install", "go"]);
}
async function ensureTailscaledInstalled(exec = exec_js_1.runExec, prompt = prompt_js_1.promptYesNo, runtime = runtime_js_1.defaultRuntime) {
    // Ensure tailscaled binary exists; install via Homebrew tailscale if missing.
    const hasTailscaled = await exec("tailscaled", ["--version"]).then(() => true, () => false);
    if (hasTailscaled) {
        return;
    }
    const install = await prompt("tailscaled not found. Install via Homebrew (tailscale package)?", true);
    if (!install) {
        runtime.error("tailscaled is required for user-space funnel. Aborting.");
        runtime.exit(1);
    }
    (0, globals_js_1.logVerbose)("Installing tailscaled via Homebrew…");
    await exec("brew", ["install", "tailscale"]);
}
const whoisCache = new Map();
function extractExecErrorText(err) {
    const errOutput = err;
    const stdout = typeof errOutput.stdout === "string" ? errOutput.stdout : "";
    const stderr = typeof errOutput.stderr === "string" ? errOutput.stderr : "";
    const message = typeof errOutput.message === "string" ? errOutput.message : "";
    const code = typeof errOutput.code === "string" ? errOutput.code : "";
    return { stdout, stderr, message, code };
}
function isPermissionDeniedError(err) {
    const { stdout, stderr, message, code } = extractExecErrorText(err);
    if (code.toUpperCase() === "EACCES") {
        return true;
    }
    const combined = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(`${stdout}\n${stderr}\n${message}`);
    return (combined.includes("permission denied") ||
        combined.includes("access denied") ||
        combined.includes("operation not permitted") ||
        combined.includes("not permitted") ||
        combined.includes("requires root") ||
        combined.includes("must be run as root") ||
        combined.includes("must be run with sudo") ||
        combined.includes("requires sudo") ||
        combined.includes("need sudo"));
}
// Helper to attempt a command, and retry with sudo if it fails.
async function execWithSudoFallback(exec, bin, args, opts) {
    try {
        return await exec(bin, args, opts);
    }
    catch (err) {
        if (!isPermissionDeniedError(err)) {
            throw err;
        }
        (0, globals_js_1.logVerbose)(`Command failed, retrying with sudo: ${bin} ${args.join(" ")}`);
        try {
            return await exec("sudo", ["-n", bin, ...args], opts);
        }
        catch (sudoErr) {
            const { stderr, message } = extractExecErrorText(sudoErr);
            const detail = (stderr || message).trim();
            if (detail) {
                (0, globals_js_1.logVerbose)(`Sudo retry failed: ${detail}`);
            }
            throw err;
        }
    }
}
async function ensureFunnel(port, exec = exec_js_1.runExec, runtime = runtime_js_1.defaultRuntime, prompt = prompt_js_1.promptYesNo) {
    // Ensure Funnel is enabled and publish the webhook port.
    try {
        const tailscaleBin = await getTailscaleBinary();
        const statusOut = (await exec(tailscaleBin, ["funnel", "status", "--json"])).stdout.trim();
        const parsed = statusOut ? JSON.parse(statusOut) : {};
        if (!parsed || Object.keys(parsed).length === 0) {
            runtime.error((0, globals_js_1.danger)("Tailscale Funnel is not enabled on this tailnet/device."));
            runtime.error((0, globals_js_1.info)("Enable in admin console: https://login.tailscale.com/admin (see https://tailscale.com/kb/1223/funnel)"));
            runtime.error((0, globals_js_1.info)("macOS user-space tailscaled docs: https://github.com/tailscale/tailscale/wiki/Tailscaled-on-macOS"));
            const proceed = await prompt("Attempt local setup with user-space tailscaled?", true);
            if (!proceed) {
                runtime.exit(1);
            }
            await (0, binaries_js_1.ensureBinary)("brew", exec, runtime);
            await ensureGoInstalled(exec, prompt, runtime);
            await ensureTailscaledInstalled(exec, prompt, runtime);
        }
        (0, globals_js_1.logVerbose)(`Enabling funnel on port ${port}…`);
        // Attempt with fallback
        const { stdout } = await execWithSudoFallback(exec, tailscaleBin, ["funnel", "--yes", "--bg", `${port}`], {
            maxBuffer: 200000,
            timeoutMs: 15000,
        });
        if (stdout.trim()) {
            console.log(stdout.trim());
        }
    }
    catch (err) {
        const errOutput = err;
        const stdout = typeof errOutput.stdout === "string" ? errOutput.stdout : "";
        const stderr = typeof errOutput.stderr === "string" ? errOutput.stderr : "";
        if (stdout.includes("Funnel is not enabled")) {
            console.error((0, globals_js_1.danger)("Funnel is not enabled on this tailnet/device."));
            const linkMatch = stdout.match(/https?:\/\/\S+/);
            if (linkMatch) {
                console.error((0, globals_js_1.info)(`Enable it here: ${linkMatch[0]}`));
            }
            else {
                console.error((0, globals_js_1.info)("Enable in admin console: https://login.tailscale.com/admin (see https://tailscale.com/kb/1223/funnel)"));
            }
        }
        if (stderr.includes("client version") || stdout.includes("client version")) {
            console.error((0, globals_js_1.warn)("Tailscale client/server version mismatch detected; try updating tailscale/tailscaled."));
        }
        runtime.error("Failed to enable Tailscale Funnel. Is it allowed on your tailnet?");
        runtime.error((0, globals_js_1.info)(`Tip: Funnel is optional for OpenClaw. You can keep running the web gateway without it: \`${(0, command_format_js_1.formatCliCommand)("openclaw gateway")}\``));
        if ((0, globals_js_1.shouldLogVerbose)()) {
            const rich = (0, theme_js_1.isRich)();
            if (stdout.trim()) {
                runtime.error((0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, `stdout: ${stdout.trim()}`));
            }
            if (stderr.trim()) {
                runtime.error((0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, `stderr: ${stderr.trim()}`));
            }
            runtime.error(err);
        }
        runtime.exit(1);
    }
}
async function enableTailscaleServe(port, exec = exec_js_1.runExec) {
    const tailscaleBin = await getTailscaleBinary();
    await execWithSudoFallback(exec, tailscaleBin, ["serve", "--bg", "--yes", `${port}`], {
        maxBuffer: 200000,
        timeoutMs: 15000,
    });
}
async function disableTailscaleServe(exec = exec_js_1.runExec) {
    const tailscaleBin = await getTailscaleBinary();
    await execWithSudoFallback(exec, tailscaleBin, ["serve", "reset"], {
        maxBuffer: 200000,
        timeoutMs: 15000,
    });
}
async function enableTailscaleFunnel(port, exec = exec_js_1.runExec) {
    const tailscaleBin = await getTailscaleBinary();
    await execWithSudoFallback(exec, tailscaleBin, ["funnel", "--bg", "--yes", `${port}`], {
        maxBuffer: 200000,
        timeoutMs: 15000,
    });
}
async function disableTailscaleFunnel(exec = exec_js_1.runExec) {
    const tailscaleBin = await getTailscaleBinary();
    await execWithSudoFallback(exec, tailscaleBin, ["funnel", "reset"], {
        maxBuffer: 200000,
        timeoutMs: 15000,
    });
}
function readRecord(value) {
    return value && typeof value === "object" ? value : null;
}
function parseWhoisIdentity(payload) {
    const userProfile = readRecord(payload.UserProfile) ?? readRecord(payload.userProfile) ?? readRecord(payload.User);
    const login = (0, string_coerce_js_1.normalizeOptionalString)(userProfile?.LoginName) ??
        (0, string_coerce_js_1.normalizeOptionalString)(userProfile?.Login) ??
        (0, string_coerce_js_1.normalizeOptionalString)(userProfile?.login) ??
        (0, string_coerce_js_1.normalizeOptionalString)(payload.LoginName) ??
        (0, string_coerce_js_1.normalizeOptionalString)(payload.login);
    if (!login) {
        return null;
    }
    const name = (0, string_coerce_js_1.normalizeOptionalString)(userProfile?.DisplayName) ??
        (0, string_coerce_js_1.normalizeOptionalString)(userProfile?.Name) ??
        (0, string_coerce_js_1.normalizeOptionalString)(userProfile?.displayName) ??
        (0, string_coerce_js_1.normalizeOptionalString)(payload.DisplayName) ??
        (0, string_coerce_js_1.normalizeOptionalString)(payload.name);
    return { login, name };
}
function readCachedWhois(ip, now) {
    const cached = whoisCache.get(ip);
    if (!cached) {
        return undefined;
    }
    if (cached.expiresAt <= now) {
        whoisCache.delete(ip);
        return undefined;
    }
    return cached.value;
}
function writeCachedWhois(ip, value, ttlMs) {
    whoisCache.set(ip, { value, expiresAt: Date.now() + ttlMs });
}
async function readTailscaleWhoisIdentity(ip, exec = exec_js_1.runExec, opts) {
    const normalized = ip.trim();
    if (!normalized) {
        return null;
    }
    const now = Date.now();
    const cached = readCachedWhois(normalized, now);
    if (cached !== undefined) {
        return cached;
    }
    const cacheTtlMs = opts?.cacheTtlMs ?? 60000;
    const errorTtlMs = opts?.errorTtlMs ?? 5000;
    try {
        const tailscaleBin = await getTailscaleBinary();
        const { stdout } = await exec(tailscaleBin, ["whois", "--json", normalized], {
            timeoutMs: opts?.timeoutMs ?? 5000,
            maxBuffer: 200000,
        });
        const parsed = stdout ? parsePossiblyNoisyJsonObject(stdout) : {};
        const identity = parseWhoisIdentity(parsed);
        writeCachedWhois(normalized, identity, cacheTtlMs);
        return identity;
    }
    catch {
        writeCachedWhois(normalized, null, errorTtlMs);
        return null;
    }
}
