"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEffectiveHomeDir = resolveEffectiveHomeDir;
exports.resolveOsHomeDir = resolveOsHomeDir;
exports.resolveRequiredHomeDir = resolveRequiredHomeDir;
exports.resolveRequiredOsHomeDir = resolveRequiredOsHomeDir;
exports.expandHomePrefix = expandHomePrefix;
exports.resolveHomeRelativePath = resolveHomeRelativePath;
exports.resolveOsHomeRelativePath = resolveOsHomeRelativePath;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalize(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    if (trimmed === "undefined" || trimmed === "null") {
        return undefined;
    }
    return trimmed;
}
function resolveEffectiveHomeDir(env = process.env, homedir = node_os_1.default.homedir) {
    const raw = resolveRawHomeDir(env, homedir);
    return raw ? node_path_1.default.resolve(raw) : undefined;
}
function resolveOsHomeDir(env = process.env, homedir = node_os_1.default.homedir) {
    const raw = resolveRawOsHomeDir(env, homedir);
    return raw ? node_path_1.default.resolve(raw) : undefined;
}
function resolveRawHomeDir(env, homedir) {
    const explicitHome = normalize(env.OPENCLAW_HOME);
    if (explicitHome) {
        if (explicitHome === "~" || explicitHome.startsWith("~/") || explicitHome.startsWith("~\\")) {
            const fallbackHome = resolveRawOsHomeDir(env, homedir);
            if (fallbackHome) {
                return explicitHome.replace(/^~(?=$|[\\/])/, fallbackHome);
            }
            return undefined;
        }
        return explicitHome;
    }
    return resolveRawOsHomeDir(env, homedir);
}
function resolveRawOsHomeDir(env, homedir) {
    const envHome = normalize(env.HOME);
    if (envHome) {
        return envHome;
    }
    const userProfile = normalize(env.USERPROFILE);
    if (userProfile) {
        return userProfile;
    }
    return normalizeSafe(homedir);
}
function normalizeSafe(homedir) {
    try {
        return normalize(homedir());
    }
    catch {
        return undefined;
    }
}
function resolveRequiredHomeDir(env = process.env, homedir = node_os_1.default.homedir) {
    return resolveEffectiveHomeDir(env, homedir) ?? node_path_1.default.resolve(process.cwd());
}
function resolveRequiredOsHomeDir(env = process.env, homedir = node_os_1.default.homedir) {
    return resolveOsHomeDir(env, homedir) ?? node_path_1.default.resolve(process.cwd());
}
function expandHomePrefix(input, opts) {
    if (!input.startsWith("~")) {
        return input;
    }
    const home = normalize(opts?.home) ??
        resolveEffectiveHomeDir(opts?.env ?? process.env, opts?.homedir ?? node_os_1.default.homedir);
    if (!home) {
        return input;
    }
    return input.replace(/^~(?=$|[\\/])/, home);
}
function resolveHomeRelativePath(input, opts) {
    const trimmed = input.trim();
    if (!trimmed) {
        return trimmed;
    }
    if (trimmed.startsWith("~")) {
        const expanded = expandHomePrefix(trimmed, {
            home: resolveRequiredHomeDir(opts?.env ?? process.env, opts?.homedir ?? node_os_1.default.homedir),
            env: opts?.env,
            homedir: opts?.homedir,
        });
        return node_path_1.default.resolve(expanded);
    }
    return node_path_1.default.resolve(trimmed);
}
function resolveOsHomeRelativePath(input, opts) {
    const trimmed = input.trim();
    if (!trimmed) {
        return trimmed;
    }
    if (trimmed.startsWith("~")) {
        const expanded = expandHomePrefix(trimmed, {
            home: resolveRequiredOsHomeDir(opts?.env ?? process.env, opts?.homedir ?? node_os_1.default.homedir),
            env: opts?.env,
            homedir: opts?.homedir,
        });
        return node_path_1.default.resolve(expanded);
    }
    return node_path_1.default.resolve(trimmed);
}
