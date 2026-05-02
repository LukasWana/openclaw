"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isTruthy = isTruthy;
exports.resolveConfigPath = resolveConfigPath;
exports.isConfigPathTruthyWithDefaults = isConfigPathTruthyWithDefaults;
exports.evaluateRuntimeRequires = evaluateRuntimeRequires;
exports.evaluateRuntimeEligibility = evaluateRuntimeEligibility;
exports.resolveRuntimePlatform = resolveRuntimePlatform;
exports.hasBinary = hasBinary;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
function isTruthy(value) {
    if (value === undefined || value === null) {
        return false;
    }
    if (typeof value === "boolean") {
        return value;
    }
    if (typeof value === "number") {
        return value !== 0;
    }
    if (typeof value === "string") {
        return value.trim().length > 0;
    }
    return true;
}
function resolveConfigPath(config, pathStr) {
    const parts = pathStr.split(".").filter(Boolean);
    let current = config;
    for (const part of parts) {
        if (typeof current !== "object" || current === null) {
            return undefined;
        }
        current = current[part];
    }
    return current;
}
function isConfigPathTruthyWithDefaults(config, pathStr, defaults) {
    const value = resolveConfigPath(config, pathStr);
    if (value === undefined && pathStr in defaults) {
        return defaults[pathStr] ?? false;
    }
    return isTruthy(value);
}
function evaluateRuntimeRequires(params) {
    const requires = params.requires;
    if (!requires) {
        return true;
    }
    const requiredBins = requires.bins ?? [];
    if (requiredBins.length > 0) {
        for (const bin of requiredBins) {
            if (params.hasBin(bin)) {
                continue;
            }
            if (params.hasRemoteBin?.(bin)) {
                continue;
            }
            return false;
        }
    }
    const requiredAnyBins = requires.anyBins ?? [];
    if (requiredAnyBins.length > 0) {
        const anyFound = requiredAnyBins.some((bin) => params.hasBin(bin));
        if (!anyFound && !params.hasAnyRemoteBin?.(requiredAnyBins)) {
            return false;
        }
    }
    const requiredEnv = requires.env ?? [];
    if (requiredEnv.length > 0) {
        for (const envName of requiredEnv) {
            if (!params.hasEnv(envName)) {
                return false;
            }
        }
    }
    const requiredConfig = requires.config ?? [];
    if (requiredConfig.length > 0) {
        for (const configPath of requiredConfig) {
            if (!params.isConfigPathTruthy(configPath)) {
                return false;
            }
        }
    }
    return true;
}
function evaluateRuntimeEligibility(params) {
    const osList = params.os ?? [];
    const remotePlatforms = params.remotePlatforms ?? [];
    if (osList.length > 0 &&
        !osList.includes(resolveRuntimePlatform()) &&
        !remotePlatforms.some((platform) => osList.includes(platform))) {
        return false;
    }
    if (params.always === true) {
        return true;
    }
    return evaluateRuntimeRequires({
        requires: params.requires,
        hasBin: params.hasBin,
        hasRemoteBin: params.hasRemoteBin,
        hasAnyRemoteBin: params.hasAnyRemoteBin,
        hasEnv: params.hasEnv,
        isConfigPathTruthy: params.isConfigPathTruthy,
    });
}
function resolveRuntimePlatform() {
    return process.platform;
}
function windowsPathExtensions() {
    const raw = process.env.PATHEXT;
    const list = raw !== undefined ? raw.split(";").map((v) => v.trim()) : [".EXE", ".CMD", ".BAT", ".COM"];
    return ["", ...list.filter(Boolean)];
}
let cachedHasBinaryPath;
let cachedHasBinaryPathExt;
const hasBinaryCache = new Map();
function hasBinary(bin) {
    const pathEnv = process.env.PATH ?? "";
    const pathExt = process.platform === "win32" ? (process.env.PATHEXT ?? "") : "";
    if (cachedHasBinaryPath !== pathEnv || cachedHasBinaryPathExt !== pathExt) {
        cachedHasBinaryPath = pathEnv;
        cachedHasBinaryPathExt = pathExt;
        hasBinaryCache.clear();
    }
    if (hasBinaryCache.has(bin)) {
        return hasBinaryCache.get(bin);
    }
    const parts = pathEnv.split(node_path_1.default.delimiter).filter(Boolean);
    const extensions = process.platform === "win32" ? windowsPathExtensions() : [""];
    for (const part of parts) {
        for (const ext of extensions) {
            const candidate = node_path_1.default.join(part, bin + ext);
            try {
                node_fs_1.default.accessSync(candidate, node_fs_1.default.constants.X_OK);
                hasBinaryCache.set(bin, true);
                return true;
            }
            catch {
                // keep scanning
            }
        }
    }
    hasBinaryCache.set(bin, false);
    return false;
}
