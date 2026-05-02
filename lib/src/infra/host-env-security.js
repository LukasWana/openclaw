"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_KEYS = exports.HOST_DANGEROUS_OVERRIDE_ENV_KEYS = exports.HOST_DANGEROUS_INHERITED_ENV_KEYS = exports.HOST_DANGEROUS_ENV_KEYS = exports.HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_PREFIX_VALUES = exports.HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_KEY_VALUES = exports.HOST_DANGEROUS_OVERRIDE_ENV_PREFIXES = exports.HOST_DANGEROUS_OVERRIDE_ENV_KEY_VALUES = exports.HOST_DANGEROUS_INHERITED_ENV_PREFIXES = exports.HOST_DANGEROUS_INHERITED_ENV_KEY_VALUES = exports.HOST_DANGEROUS_ENV_PREFIXES = exports.HOST_DANGEROUS_ENV_KEY_VALUES = void 0;
exports.normalizeEnvVarKey = normalizeEnvVarKey;
exports.normalizeHostOverrideEnvVarKey = normalizeHostOverrideEnvVarKey;
exports.isDangerousHostEnvVarName = isDangerousHostEnvVarName;
exports.isDangerousHostInheritedEnvVarName = isDangerousHostInheritedEnvVarName;
exports.isDangerousHostEnvOverrideVarName = isDangerousHostEnvOverrideVarName;
exports.sanitizeHostExecEnvWithDiagnostics = sanitizeHostExecEnvWithDiagnostics;
exports.inspectHostExecEnvOverrides = inspectHostExecEnvOverrides;
exports.sanitizeHostExecEnv = sanitizeHostExecEnv;
exports.sanitizeSystemRunEnvOverrides = sanitizeSystemRunEnvOverrides;
const host_env_security_policy_js_1 = require("./host-env-security-policy.js");
const openclaw_exec_env_js_1 = require("./openclaw-exec-env.js");
const PORTABLE_ENV_VAR_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;
const WINDOWS_COMPAT_OVERRIDE_ENV_VAR_KEY = /^[A-Za-z_][A-Za-z0-9_()]*$/;
exports.HOST_DANGEROUS_ENV_KEY_VALUES = Object.freeze([
    ...host_env_security_policy_js_1.HOST_ENV_SECURITY_POLICY.blockedKeys,
]);
exports.HOST_DANGEROUS_ENV_PREFIXES = Object.freeze([
    ...host_env_security_policy_js_1.HOST_ENV_SECURITY_POLICY.blockedPrefixes,
]);
exports.HOST_DANGEROUS_INHERITED_ENV_KEY_VALUES = Object.freeze([
    ...host_env_security_policy_js_1.HOST_ENV_SECURITY_POLICY.blockedInheritedKeys,
]);
exports.HOST_DANGEROUS_INHERITED_ENV_PREFIXES = Object.freeze([
    ...host_env_security_policy_js_1.HOST_ENV_SECURITY_POLICY.blockedInheritedPrefixes,
]);
exports.HOST_DANGEROUS_OVERRIDE_ENV_KEY_VALUES = Object.freeze([
    ...host_env_security_policy_js_1.HOST_ENV_SECURITY_POLICY.blockedOverrideKeys,
]);
exports.HOST_DANGEROUS_OVERRIDE_ENV_PREFIXES = Object.freeze([
    ...host_env_security_policy_js_1.HOST_ENV_SECURITY_POLICY.blockedOverridePrefixes,
]);
exports.HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_KEY_VALUES = Object.freeze([
    "TERM",
    "LANG",
    "LC_ALL",
    "LC_CTYPE",
    "LC_MESSAGES",
    "COLORTERM",
    "NO_COLOR",
    "FORCE_COLOR",
]);
exports.HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_PREFIX_VALUES = Object.freeze(["LC_"]);
exports.HOST_DANGEROUS_ENV_KEYS = new Set(exports.HOST_DANGEROUS_ENV_KEY_VALUES);
exports.HOST_DANGEROUS_INHERITED_ENV_KEYS = new Set(exports.HOST_DANGEROUS_INHERITED_ENV_KEY_VALUES);
exports.HOST_DANGEROUS_OVERRIDE_ENV_KEYS = new Set(exports.HOST_DANGEROUS_OVERRIDE_ENV_KEY_VALUES);
exports.HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_KEYS = new Set(exports.HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_KEY_VALUES);
function isShellWrapperAllowedOverrideEnvVarName(rawKey) {
    const key = normalizeEnvVarKey(rawKey, { portable: true });
    if (!key) {
        return false;
    }
    const upper = key.toUpperCase();
    if (exports.HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_KEYS.has(upper)) {
        return true;
    }
    return exports.HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_PREFIX_VALUES.some((prefix) => upper.startsWith(prefix));
}
function normalizeEnvVarKey(rawKey, options) {
    const key = rawKey.trim();
    if (!key) {
        return null;
    }
    if (options?.portable && !PORTABLE_ENV_VAR_KEY.test(key)) {
        return null;
    }
    return key;
}
function normalizeHostOverrideEnvVarKey(rawKey) {
    const key = normalizeEnvVarKey(rawKey);
    if (!key) {
        return null;
    }
    if (PORTABLE_ENV_VAR_KEY.test(key) || WINDOWS_COMPAT_OVERRIDE_ENV_VAR_KEY.test(key)) {
        return key;
    }
    return null;
}
function isDangerousHostEnvVarName(rawKey) {
    const key = normalizeEnvVarKey(rawKey);
    if (!key) {
        return false;
    }
    const upper = key.toUpperCase();
    if (exports.HOST_DANGEROUS_ENV_KEYS.has(upper)) {
        return true;
    }
    return exports.HOST_DANGEROUS_ENV_PREFIXES.some((prefix) => upper.startsWith(prefix));
}
function isDangerousHostInheritedEnvVarName(rawKey) {
    const key = normalizeEnvVarKey(rawKey);
    if (!key) {
        return false;
    }
    const upper = key.toUpperCase();
    if (exports.HOST_DANGEROUS_INHERITED_ENV_KEYS.has(upper)) {
        return true;
    }
    return exports.HOST_DANGEROUS_INHERITED_ENV_PREFIXES.some((prefix) => upper.startsWith(prefix));
}
function isDangerousHostEnvOverrideVarName(rawKey) {
    const key = normalizeEnvVarKey(rawKey);
    if (!key) {
        return false;
    }
    const upper = key.toUpperCase();
    if (exports.HOST_DANGEROUS_OVERRIDE_ENV_KEYS.has(upper)) {
        return true;
    }
    return exports.HOST_DANGEROUS_OVERRIDE_ENV_PREFIXES.some((prefix) => upper.startsWith(prefix));
}
function listNormalizedEnvEntries(source, options) {
    const entries = [];
    for (const [rawKey, value] of Object.entries(source)) {
        if (typeof value !== "string") {
            continue;
        }
        const key = normalizeEnvVarKey(rawKey, options);
        if (!key) {
            continue;
        }
        entries.push([key, value]);
    }
    return entries;
}
function sortUnique(values) {
    return Array.from(new Set(values)).toSorted((a, b) => a.localeCompare(b));
}
function sanitizeHostEnvOverridesWithDiagnostics(params) {
    const overrides = params?.overrides ?? undefined;
    if (!overrides) {
        return {
            acceptedOverrides: undefined,
            rejectedOverrideBlockedKeys: [],
            rejectedOverrideInvalidKeys: [],
        };
    }
    const blockPathOverrides = params?.blockPathOverrides ?? true;
    const acceptedOverrides = {};
    const rejectedBlocked = [];
    const rejectedInvalid = [];
    for (const [rawKey, value] of Object.entries(overrides)) {
        if (typeof value !== "string") {
            continue;
        }
        const normalized = normalizeHostOverrideEnvVarKey(rawKey);
        if (!normalized) {
            const candidate = rawKey.trim();
            rejectedInvalid.push(candidate || rawKey);
            continue;
        }
        const upper = normalized.toUpperCase();
        // PATH is part of the security boundary (command resolution + safe-bin checks). Never allow
        // request-scoped PATH overrides from agents/gateways.
        if (blockPathOverrides && upper === "PATH") {
            rejectedBlocked.push(upper);
            continue;
        }
        if (isDangerousHostEnvVarName(upper) || isDangerousHostEnvOverrideVarName(upper)) {
            rejectedBlocked.push(upper);
            continue;
        }
        acceptedOverrides[normalized] = value;
    }
    return {
        acceptedOverrides,
        rejectedOverrideBlockedKeys: sortUnique(rejectedBlocked),
        rejectedOverrideInvalidKeys: sortUnique(rejectedInvalid),
    };
}
function sanitizeHostExecEnvWithDiagnostics(params) {
    const baseEnv = params?.baseEnv ?? process.env;
    const merged = {};
    for (const [key, value] of listNormalizedEnvEntries(baseEnv)) {
        if (isDangerousHostInheritedEnvVarName(key)) {
            continue;
        }
        merged[key] = value;
    }
    const overrideResult = sanitizeHostEnvOverridesWithDiagnostics({
        overrides: params?.overrides ?? undefined,
        blockPathOverrides: params?.blockPathOverrides ?? true,
    });
    if (overrideResult.acceptedOverrides) {
        for (const [key, value] of Object.entries(overrideResult.acceptedOverrides)) {
            merged[key] = value;
        }
    }
    return {
        env: (0, openclaw_exec_env_js_1.markOpenClawExecEnv)(merged),
        rejectedOverrideBlockedKeys: overrideResult.rejectedOverrideBlockedKeys,
        rejectedOverrideInvalidKeys: overrideResult.rejectedOverrideInvalidKeys,
    };
}
function inspectHostExecEnvOverrides(params) {
    const result = sanitizeHostEnvOverridesWithDiagnostics(params);
    return {
        rejectedOverrideBlockedKeys: result.rejectedOverrideBlockedKeys,
        rejectedOverrideInvalidKeys: result.rejectedOverrideInvalidKeys,
    };
}
function sanitizeHostExecEnv(params) {
    return sanitizeHostExecEnvWithDiagnostics(params).env;
}
function sanitizeSystemRunEnvOverrides(params) {
    const overrides = params?.overrides ?? undefined;
    if (!overrides) {
        return undefined;
    }
    if (!params?.shellWrapper) {
        return overrides;
    }
    const filtered = {};
    for (const [key, value] of listNormalizedEnvEntries(overrides, { portable: true })) {
        if (!isShellWrapperAllowedOverrideEnvVarName(key)) {
            continue;
        }
        filtered[key] = value;
    }
    return Object.keys(filtered).length > 0 ? filtered : undefined;
}
