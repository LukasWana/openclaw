"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCliNoOutputTimeoutMs = resolveCliNoOutputTimeoutMs;
exports.buildCliSupervisorScopeKey = buildCliSupervisorScopeKey;
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const cli_watchdog_defaults_js_1 = require("../cli-watchdog-defaults.js");
function pickWatchdogProfile(backend, useResume) {
    const defaults = useResume ? cli_watchdog_defaults_js_1.CLI_RESUME_WATCHDOG_DEFAULTS : cli_watchdog_defaults_js_1.CLI_FRESH_WATCHDOG_DEFAULTS;
    const configured = useResume
        ? backend.reliability?.watchdog?.resume
        : backend.reliability?.watchdog?.fresh;
    const ratio = (() => {
        const value = configured?.noOutputTimeoutRatio;
        if (typeof value !== "number" || !Number.isFinite(value)) {
            return defaults.noOutputTimeoutRatio;
        }
        return Math.max(0.05, Math.min(0.95, value));
    })();
    const minMs = (() => {
        const value = configured?.minMs;
        if (typeof value !== "number" || !Number.isFinite(value)) {
            return defaults.minMs;
        }
        return Math.max(cli_watchdog_defaults_js_1.CLI_WATCHDOG_MIN_TIMEOUT_MS, Math.floor(value));
    })();
    const maxMs = (() => {
        const value = configured?.maxMs;
        if (typeof value !== "number" || !Number.isFinite(value)) {
            return defaults.maxMs;
        }
        return Math.max(cli_watchdog_defaults_js_1.CLI_WATCHDOG_MIN_TIMEOUT_MS, Math.floor(value));
    })();
    return {
        noOutputTimeoutMs: typeof configured?.noOutputTimeoutMs === "number" &&
            Number.isFinite(configured.noOutputTimeoutMs)
            ? Math.max(cli_watchdog_defaults_js_1.CLI_WATCHDOG_MIN_TIMEOUT_MS, Math.floor(configured.noOutputTimeoutMs))
            : undefined,
        noOutputTimeoutRatio: ratio,
        minMs: Math.min(minMs, maxMs),
        maxMs: Math.max(minMs, maxMs),
    };
}
function resolveCliNoOutputTimeoutMs(params) {
    const profile = pickWatchdogProfile(params.backend, params.useResume);
    // Keep watchdog below global timeout in normal cases.
    const cap = Math.max(cli_watchdog_defaults_js_1.CLI_WATCHDOG_MIN_TIMEOUT_MS, params.timeoutMs - 1000);
    if (profile.noOutputTimeoutMs !== undefined) {
        return Math.min(profile.noOutputTimeoutMs, cap);
    }
    const computed = Math.floor(params.timeoutMs * profile.noOutputTimeoutRatio);
    const bounded = Math.min(profile.maxMs, Math.max(profile.minMs, computed));
    return Math.min(bounded, cap);
}
function buildCliSupervisorScopeKey(params) {
    const commandToken = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(params.backend.command ?? ""));
    const backendToken = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.backendId);
    const sessionToken = params.cliSessionId?.trim();
    if (!sessionToken) {
        return undefined;
    }
    return `cli:${backendToken}:${commandToken}:${sessionToken}`;
}
