"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveLaunchdRestartTarget = resolveLaunchdRestartTarget;
exports.isCurrentProcessLaunchdServiceLabel = isCurrentProcessLaunchdServiceLabel;
exports.scheduleDetachedLaunchdRestartHandoff = scheduleDetachedLaunchdRestartHandoff;
const node_child_process_1 = require("node:child_process");
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const errors_js_1 = require("../infra/errors.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ansi_js_1 = require("../terminal/ansi.js");
const constants_js_1 = require("./constants.js");
function assertValidLaunchAgentLabel(label) {
    const trimmed = label.trim();
    if (!/^[A-Za-z0-9._-]+$/.test(trimmed)) {
        throw new Error(`Invalid launchd label: ${(0, ansi_js_1.sanitizeForLog)(trimmed)}`);
    }
    return trimmed;
}
function resolveGuiDomain() {
    if (typeof process.getuid !== "function") {
        return "gui/501";
    }
    return `gui/${process.getuid()}`;
}
function resolveLaunchAgentLabel(env) {
    const envLabel = (0, string_coerce_js_1.normalizeOptionalString)(env?.OPENCLAW_LAUNCHD_LABEL);
    if (envLabel) {
        return assertValidLaunchAgentLabel(envLabel);
    }
    return assertValidLaunchAgentLabel((0, constants_js_1.resolveGatewayLaunchAgentLabel)(env?.OPENCLAW_PROFILE));
}
function resolveLaunchdRestartTarget(env = process.env) {
    const domain = resolveGuiDomain();
    const label = resolveLaunchAgentLabel(env);
    const home = (0, string_coerce_js_1.normalizeOptionalString)(env.HOME) || node_os_1.default.homedir();
    const plistPath = node_path_1.default.join(home, "Library", "LaunchAgents", `${label}.plist`);
    return {
        domain,
        label,
        plistPath,
        serviceTarget: `${domain}/${label}`,
    };
}
function isCurrentProcessLaunchdServiceLabel(label, env = process.env) {
    const launchdLabel = (0, string_coerce_js_1.normalizeOptionalString)(env.LAUNCH_JOB_LABEL) ||
        (0, string_coerce_js_1.normalizeOptionalString)(env.LAUNCH_JOB_NAME) ||
        (0, string_coerce_js_1.normalizeOptionalString)(env.XPC_SERVICE_NAME);
    if (launchdLabel) {
        return launchdLabel === label;
    }
    const configuredLabel = (0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_LAUNCHD_LABEL);
    return Boolean(configuredLabel && configuredLabel === label);
}
function buildLaunchdRestartScript(mode) {
    const waitForCallerPid = `wait_pid="$4"
label="$5"
if [ -n "$wait_pid" ] && [ "$wait_pid" -gt 1 ] 2>/dev/null; then
  while kill -0 "$wait_pid" >/dev/null 2>&1; do
    sleep 0.1
  done
fi
`;
    if (mode === "kickstart") {
        // Restart is explicit operator intent; undo any previous `launchctl disable`.
        return `service_target="$1"
domain="$2"
plist_path="$3"
${waitForCallerPid}
launchctl enable "$service_target" >/dev/null 2>&1
if ! launchctl kickstart -k "$service_target" >/dev/null 2>&1; then
  if launchctl bootstrap "$domain" "$plist_path" >/dev/null 2>&1; then
    launchctl kickstart -k "$service_target" >/dev/null 2>&1 || true
  fi
fi
`;
    }
    // Restart is explicit operator intent; undo any previous `launchctl disable`.
    return `service_target="$1"
domain="$2"
plist_path="$3"
${waitForCallerPid}
launchctl enable "$service_target" >/dev/null 2>&1
if ! launchctl start "$label" >/dev/null 2>&1; then
  if launchctl bootstrap "$domain" "$plist_path" >/dev/null 2>&1; then
    launchctl start "$label" >/dev/null 2>&1 || launchctl kickstart -k "$service_target" >/dev/null 2>&1 || true
  else
    launchctl kickstart -k "$service_target" >/dev/null 2>&1 || true
  fi
fi
`;
}
function scheduleDetachedLaunchdRestartHandoff(params) {
    const target = resolveLaunchdRestartTarget(params.env);
    const waitForPid = typeof params.waitForPid === "number" && Number.isFinite(params.waitForPid)
        ? Math.floor(params.waitForPid)
        : 0;
    try {
        const child = (0, node_child_process_1.spawn)("/bin/sh", [
            "-c",
            buildLaunchdRestartScript(params.mode),
            "openclaw-launchd-restart-handoff",
            target.serviceTarget,
            target.domain,
            target.plistPath,
            String(waitForPid),
            target.label,
        ], {
            detached: true,
            stdio: "ignore",
            env: { ...process.env, ...params.env },
        });
        child.unref();
        return { ok: true, pid: child.pid ?? undefined };
    }
    catch (err) {
        return {
            ok: false,
            detail: (0, errors_js_1.formatErrorMessage)(err),
        };
    }
}
