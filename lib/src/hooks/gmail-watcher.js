"use strict";
/**
 * Gmail Watcher Service
 *
 * Automatically starts `gog gmail watch serve` when the gateway starts,
 * if hooks.gmail is configured with an account.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGmailWatcher = startGmailWatcher;
exports.stopGmailWatcher = stopGmailWatcher;
exports.isGmailWatcherRunning = isGmailWatcherRunning;
const node_child_process_1 = require("node:child_process");
const skills_js_1 = require("../agents/skills.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const exec_js_1 = require("../process/exec.js");
const gmail_setup_utils_js_1 = require("./gmail-setup-utils.js");
const gmail_watcher_errors_js_1 = require("./gmail-watcher-errors.js");
const gmail_js_1 = require("./gmail.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("gmail-watcher");
let watcherProcess = null;
let renewInterval = null;
let shuttingDown = false;
let currentConfig = null;
/**
 * Check if gog binary is available
 */
function isGogAvailable() {
    return (0, skills_js_1.hasBinary)("gog");
}
/**
 * Start the Gmail watch (registers with Gmail API)
 */
async function startGmailWatch(cfg) {
    const args = ["gog", ...(0, gmail_js_1.buildGogWatchStartArgs)(cfg)];
    try {
        const result = await (0, exec_js_1.runCommandWithTimeout)(args, { timeoutMs: 120000 });
        if (result.code !== 0) {
            const message = result.stderr || result.stdout || "gog watch start failed";
            log.error(`watch start failed: ${message}`);
            return false;
        }
        log.info(`watch started for ${cfg.account}`);
        return true;
    }
    catch (err) {
        log.error(`watch start error: ${String(err)}`);
        return false;
    }
}
/**
 * Spawn the gog gmail watch serve process
 */
function spawnGogServe(cfg) {
    const args = (0, gmail_js_1.buildGogWatchServeArgs)(cfg);
    log.info(`starting gog ${(0, gmail_js_1.buildGogWatchServeLogArgs)(cfg).join(" ")}`);
    let addressInUse = false;
    const child = (0, node_child_process_1.spawn)("gog", args, {
        stdio: ["ignore", "pipe", "pipe"],
        detached: false,
    });
    child.stdout?.on("data", (data) => {
        const line = data.toString().trim();
        if (line) {
            log.info(`[gog] ${line}`);
        }
    });
    child.stderr?.on("data", (data) => {
        const line = data.toString().trim();
        if (!line) {
            return;
        }
        if ((0, gmail_watcher_errors_js_1.isAddressInUseError)(line)) {
            addressInUse = true;
        }
        log.warn(`[gog] ${line}`);
    });
    child.on("error", (err) => {
        log.error(`gog process error: ${String(err)}`);
    });
    child.on("exit", (code, signal) => {
        if (shuttingDown) {
            return;
        }
        if (addressInUse) {
            log.warn("gog serve failed to bind (address already in use); stopping restarts. " +
                "Another watcher is likely running. Set OPENCLAW_SKIP_GMAIL_WATCHER=1 or stop the other process.");
            watcherProcess = null;
            return;
        }
        log.warn(`gog exited (code=${code}, signal=${signal}); restarting in 5s`);
        watcherProcess = null;
        setTimeout(() => {
            if (shuttingDown || !currentConfig) {
                return;
            }
            watcherProcess = spawnGogServe(currentConfig);
        }, 5000);
    });
    return child;
}
/**
 * Start the Gmail watcher service.
 * Called automatically by the gateway if hooks.gmail is configured.
 */
async function startGmailWatcher(cfg) {
    // Check if gmail hooks are configured
    if (!cfg.hooks?.enabled) {
        return { started: false, reason: "hooks not enabled" };
    }
    if (!cfg.hooks?.gmail?.account) {
        return { started: false, reason: "no gmail account configured" };
    }
    // Check if gog is available
    const gogAvailable = isGogAvailable();
    if (!gogAvailable) {
        return { started: false, reason: "gog binary not found" };
    }
    // Resolve the full runtime config
    const resolved = (0, gmail_js_1.resolveGmailHookRuntimeConfig)(cfg, {});
    if (!resolved.ok) {
        return { started: false, reason: resolved.error };
    }
    const runtimeConfig = resolved.value;
    currentConfig = runtimeConfig;
    // Set up Tailscale endpoint if needed
    if (runtimeConfig.tailscale.mode !== "off") {
        try {
            await (0, gmail_setup_utils_js_1.ensureTailscaleEndpoint)({
                mode: runtimeConfig.tailscale.mode,
                path: runtimeConfig.tailscale.path,
                port: runtimeConfig.serve.port,
                target: runtimeConfig.tailscale.target,
            });
            log.info(`tailscale ${runtimeConfig.tailscale.mode} configured for port ${runtimeConfig.serve.port}`);
        }
        catch (err) {
            log.error(`tailscale setup failed: ${String(err)}`);
            return {
                started: false,
                reason: `tailscale setup failed: ${String(err)}`,
            };
        }
    }
    // Start the Gmail watch (register with Gmail API)
    const watchStarted = await startGmailWatch(runtimeConfig);
    if (!watchStarted) {
        log.warn("gmail watch start failed, but continuing with serve");
    }
    // Spawn the gog serve process
    shuttingDown = false;
    watcherProcess = spawnGogServe(runtimeConfig);
    // Set up renewal interval
    const renewMs = runtimeConfig.renewEveryMinutes * 60000;
    renewInterval = setInterval(() => {
        if (shuttingDown) {
            return;
        }
        void startGmailWatch(runtimeConfig);
    }, renewMs);
    log.info(`gmail watcher started for ${runtimeConfig.account} (renew every ${runtimeConfig.renewEveryMinutes}m)`);
    return { started: true };
}
/**
 * Stop the Gmail watcher service.
 */
async function stopGmailWatcher() {
    shuttingDown = true;
    if (renewInterval) {
        clearInterval(renewInterval);
        renewInterval = null;
    }
    if (watcherProcess) {
        log.info("stopping gmail watcher");
        watcherProcess.kill("SIGTERM");
        // Wait a bit for graceful shutdown
        await new Promise((resolve) => {
            const timeout = setTimeout(() => {
                if (watcherProcess) {
                    watcherProcess.kill("SIGKILL");
                }
                resolve();
            }, 3000);
            watcherProcess?.on("exit", () => {
                clearTimeout(timeout);
                resolve();
            });
        });
        watcherProcess = null;
    }
    currentConfig = null;
    log.info("gmail watcher stopped");
}
/**
 * Check if the Gmail watcher is running.
 */
function isGmailWatcherRunning() {
    return watcherProcess !== null && !shuttingDown;
}
