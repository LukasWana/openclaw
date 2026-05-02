"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGatewayBonjourAdvertiser = startGatewayBonjourAdvertiser;
const logger_js_1 = require("../logger.js");
const logging_js_1 = require("../logging.js");
const bonjour_ciao_js_1 = require("./bonjour-ciao.js");
const bonjour_errors_js_1 = require("./bonjour-errors.js");
const env_js_1 = require("./env.js");
const unhandled_rejections_js_1 = require("./unhandled-rejections.js");
function isDisabledByEnv() {
    if ((0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_DISABLE_BONJOUR)) {
        return true;
    }
    if (process.env.NODE_ENV === "test") {
        return true;
    }
    if (process.env.VITEST) {
        return true;
    }
    return false;
}
function safeServiceName(name) {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed : "OpenClaw";
}
function prettifyInstanceName(name) {
    const normalized = name.trim().replace(/\s+/g, " ");
    return normalized.replace(/\s+\(OpenClaw\)\s*$/i, "").trim() || normalized;
}
const WATCHDOG_INTERVAL_MS = 5000;
const REPAIR_DEBOUNCE_MS = 30000;
const STUCK_ANNOUNCING_MS = 8000;
const BONJOUR_ANNOUNCED_STATE = "announced";
const CIAO_SELF_PROBE_RETRY_FRAGMENT = "failed probing with reason: Error: Can't probe for a service which is announced already.";
function serviceSummary(label, svc) {
    let fqdn = "unknown";
    let hostname = "unknown";
    let port = -1;
    try {
        fqdn = svc.getFQDN();
    }
    catch {
        // ignore
    }
    try {
        hostname = svc.getHostname();
    }
    catch {
        // ignore
    }
    try {
        port = svc.getPort();
    }
    catch {
        // ignore
    }
    const state = typeof svc.serviceState === "string" ? svc.serviceState : "unknown";
    return `${label} fqdn=${fqdn} host=${hostname} port=${port} state=${state}`;
}
function isAnnouncedState(state) {
    return state === BONJOUR_ANNOUNCED_STATE;
}
function handleCiaoUnhandledRejection(reason) {
    const classification = (0, bonjour_ciao_js_1.classifyCiaoUnhandledRejection)(reason);
    if (!classification) {
        return false;
    }
    if (classification.kind === "interface-assertion") {
        (0, logger_js_1.logWarn)(`bonjour: suppressing ciao interface assertion: ${classification.formatted}`);
        return true;
    }
    (0, logger_js_1.logDebug)(`bonjour: ignoring unhandled ciao rejection: ${classification.formatted}`);
    return true;
}
function shouldSuppressCiaoConsoleLog(args) {
    return args.some((arg) => typeof arg === "string" && arg.includes(CIAO_SELF_PROBE_RETRY_FRAGMENT));
}
function installCiaoConsoleNoiseFilter() {
    const originalConsoleLog = console.log;
    console.log = ((...args) => {
        if (shouldSuppressCiaoConsoleLog(args)) {
            return;
        }
        originalConsoleLog(...args);
    });
    return () => {
        if (console.log === originalConsoleLog) {
            return;
        }
        console.log = originalConsoleLog;
    };
}
async function startGatewayBonjourAdvertiser(opts) {
    if (isDisabledByEnv()) {
        return { stop: async () => { } };
    }
    const { getResponder, Protocol } = await Promise.resolve().then(() => __importStar(require("@homebridge/ciao")));
    const restoreConsoleLog = installCiaoConsoleNoiseFilter();
    try {
        // mDNS service instance names are single DNS labels; dots in hostnames (like
        // `Mac.localdomain`) can confuse some resolvers/browsers and break discovery.
        // Keep only the first label and normalize away a trailing `.local`.
        const hostnameRaw = process.env.OPENCLAW_MDNS_HOSTNAME?.trim() || "openclaw";
        const hostname = hostnameRaw
            .replace(/\.local$/i, "")
            .split(".")[0]
            .trim() || "openclaw";
        const instanceName = typeof opts.instanceName === "string" && opts.instanceName.trim()
            ? opts.instanceName.trim()
            : `${hostname} (OpenClaw)`;
        const displayName = prettifyInstanceName(instanceName);
        const txtBase = {
            role: "gateway",
            gatewayPort: String(opts.gatewayPort),
            lanHost: `${hostname}.local`,
            displayName,
        };
        if (opts.gatewayTlsEnabled) {
            txtBase.gatewayTls = "1";
            if (opts.gatewayTlsFingerprintSha256) {
                txtBase.gatewayTlsSha256 = opts.gatewayTlsFingerprintSha256;
            }
        }
        if (typeof opts.canvasPort === "number" && opts.canvasPort > 0) {
            txtBase.canvasPort = String(opts.canvasPort);
        }
        if (typeof opts.tailnetDns === "string" && opts.tailnetDns.trim()) {
            txtBase.tailnetDns = opts.tailnetDns.trim();
        }
        // In minimal mode, omit cliPath to avoid exposing filesystem structure.
        // This info can be obtained via the authenticated WebSocket if needed.
        if (!opts.minimal && typeof opts.cliPath === "string" && opts.cliPath.trim()) {
            txtBase.cliPath = opts.cliPath.trim();
        }
        // Build TXT record for the gateway service.
        // In minimal mode, omit sshPort to avoid advertising SSH availability.
        const gatewayTxt = {
            ...txtBase,
            transport: "gateway",
        };
        if (!opts.minimal) {
            gatewayTxt.sshPort = String(opts.sshPort ?? 22);
        }
        function createCycle() {
            const responder = getResponder();
            const services = [];
            const gateway = responder.createService({
                name: safeServiceName(instanceName),
                type: "openclaw-gw",
                protocol: "tcp" /* Protocol.TCP */,
                port: opts.gatewayPort,
                domain: "local",
                hostname,
                txt: gatewayTxt,
            });
            services.push({
                label: "gateway",
                svc: gateway,
            });
            const cleanupUnhandledRejection = services.length > 0
                ? (0, unhandled_rejections_js_1.registerUnhandledRejectionHandler)(handleCiaoUnhandledRejection)
                : undefined;
            return { responder, services, cleanupUnhandledRejection };
        }
        async function stopCycle(cycle) {
            if (!cycle) {
                return;
            }
            const responder = cycle.responder;
            const noopAsync = async () => { };
            // ciao schedules its own 2s retry timers after failed probe/announce attempts.
            // Those callbacks target the original responder instance, so disarm it before
            // destroy/shutdown to prevent a dead cycle from re-entering advertise/probe.
            responder.advertiseService = noopAsync;
            responder.announce = noopAsync;
            responder.probe = noopAsync;
            responder.republishService = noopAsync;
            for (const { svc } of cycle.services) {
                try {
                    await svc.destroy();
                }
                catch {
                    /* ignore */
                }
            }
            try {
                await cycle.responder.shutdown();
            }
            catch {
                /* ignore */
            }
            finally {
                cycle.cleanupUnhandledRejection?.();
            }
        }
        function attachConflictListeners(services) {
            for (const { label, svc } of services) {
                try {
                    svc.on("name-change", (name) => {
                        const next = typeof name === "string" ? name : String(name);
                        (0, logger_js_1.logWarn)(`bonjour: ${label} name conflict resolved; newName=${JSON.stringify(next)}`);
                    });
                    svc.on("hostname-change", (nextHostname) => {
                        const next = typeof nextHostname === "string" ? nextHostname : String(nextHostname);
                        (0, logger_js_1.logWarn)(`bonjour: ${label} hostname conflict resolved; newHostname=${JSON.stringify(next)}`);
                    });
                }
                catch (err) {
                    (0, logger_js_1.logDebug)(`bonjour: failed to attach listeners for ${label}: ${String(err)}`);
                }
            }
        }
        function startAdvertising(services) {
            for (const { label, svc } of services) {
                try {
                    void svc
                        .advertise()
                        .then(() => {
                        // Keep this out of stdout/stderr (menubar + tests) but capture in the rolling log.
                        (0, logging_js_1.getLogger)().info(`bonjour: advertised ${serviceSummary(label, svc)}`);
                    })
                        .catch((err) => {
                        (0, logger_js_1.logWarn)(`bonjour: advertise failed (${serviceSummary(label, svc)}): ${(0, bonjour_errors_js_1.formatBonjourError)(err)}`);
                    });
                }
                catch (err) {
                    (0, logger_js_1.logWarn)(`bonjour: advertise threw (${serviceSummary(label, svc)}): ${(0, bonjour_errors_js_1.formatBonjourError)(err)}`);
                }
            }
        }
        (0, logger_js_1.logDebug)(`bonjour: starting (hostname=${hostname}, instance=${JSON.stringify(safeServiceName(instanceName))}, gatewayPort=${opts.gatewayPort}${opts.minimal ? ", minimal=true" : `, sshPort=${opts.sshPort ?? 22}`})`);
        let stopped = false;
        let recreatePromise = null;
        let cycle = createCycle();
        const stateTracker = new Map();
        attachConflictListeners(cycle.services);
        startAdvertising(cycle.services);
        const updateStateTrackers = (services) => {
            const now = Date.now();
            for (const { label, svc } of services) {
                const nextState = typeof svc.serviceState === "string" ? svc.serviceState : "unknown";
                const current = stateTracker.get(label);
                const nextEnteredAt = current && !isAnnouncedState(current.state) && !isAnnouncedState(nextState)
                    ? current.sinceMs
                    : now;
                if (!current || current.state !== nextState || current.sinceMs !== nextEnteredAt) {
                    stateTracker.set(label, { state: nextState, sinceMs: nextEnteredAt });
                }
            }
        };
        const recreateAdvertiser = async (reason) => {
            if (stopped) {
                return;
            }
            if (recreatePromise) {
                return recreatePromise;
            }
            recreatePromise = (async () => {
                (0, logger_js_1.logWarn)(`bonjour: restarting advertiser (${reason})`);
                const previous = cycle;
                await stopCycle(previous);
                cycle = createCycle();
                stateTracker.clear();
                attachConflictListeners(cycle.services);
                startAdvertising(cycle.services);
            })().finally(() => {
                recreatePromise = null;
            });
            return recreatePromise;
        };
        // Watchdog: if we ever end up in an unannounced state (e.g. after sleep/wake or
        // interface churn), try to re-advertise instead of requiring a full gateway restart.
        const lastRepairAttempt = new Map();
        const watchdog = setInterval(() => {
            if (stopped || recreatePromise) {
                return;
            }
            updateStateTrackers(cycle.services);
            for (const { label, svc } of cycle.services) {
                const stateUnknown = svc.serviceState;
                if (typeof stateUnknown !== "string") {
                    continue;
                }
                const tracked = stateTracker.get(label);
                if (stateUnknown !== "announced" &&
                    tracked &&
                    Date.now() - tracked.sinceMs >= STUCK_ANNOUNCING_MS) {
                    void recreateAdvertiser(`service stuck in ${stateUnknown} for ${Date.now() - tracked.sinceMs}ms (${serviceSummary(label, svc)})`);
                    return;
                }
                if (stateUnknown === "announced" || stateUnknown === "announcing") {
                    continue;
                }
                let key = label;
                try {
                    key = `${label}:${svc.getFQDN()}`;
                }
                catch {
                    // ignore
                }
                const now = Date.now();
                const last = lastRepairAttempt.get(key) ?? 0;
                if (now - last < REPAIR_DEBOUNCE_MS) {
                    continue;
                }
                lastRepairAttempt.set(key, now);
                (0, logger_js_1.logWarn)(`bonjour: watchdog detected non-announced service; attempting re-advertise (${serviceSummary(label, svc)})`);
                try {
                    void svc.advertise().catch((err) => {
                        (0, logger_js_1.logWarn)(`bonjour: watchdog advertise failed (${serviceSummary(label, svc)}): ${(0, bonjour_errors_js_1.formatBonjourError)(err)}`);
                    });
                }
                catch (err) {
                    (0, logger_js_1.logWarn)(`bonjour: watchdog advertise threw (${serviceSummary(label, svc)}): ${(0, bonjour_errors_js_1.formatBonjourError)(err)}`);
                }
            }
        }, WATCHDOG_INTERVAL_MS);
        watchdog.unref?.();
        return {
            stop: async () => {
                stopped = true;
                try {
                    clearInterval(watchdog);
                    await recreatePromise;
                    await stopCycle(cycle);
                }
                finally {
                    restoreConsoleLog();
                }
            },
        };
    }
    catch (err) {
        restoreConsoleLog();
        throw err;
    }
}
