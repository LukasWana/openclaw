"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VERSION = exports.RUNTIME_SERVICE_VERSION_FALLBACK = void 0;
exports.readVersionFromPackageJsonForModuleUrl = readVersionFromPackageJsonForModuleUrl;
exports.readVersionFromBuildInfoForModuleUrl = readVersionFromBuildInfoForModuleUrl;
exports.resolveVersionFromModuleUrl = resolveVersionFromModuleUrl;
exports.resolveBinaryVersion = resolveBinaryVersion;
exports.resolveUsableRuntimeVersion = resolveUsableRuntimeVersion;
exports.resolveRuntimeServiceVersion = resolveRuntimeServiceVersion;
exports.resolveCompatibilityHostVersion = resolveCompatibilityHostVersion;
const node_module_1 = require("node:module");
const string_coerce_js_1 = require("./shared/string-coerce.js");
const CORE_PACKAGE_NAME = "openclaw";
const PACKAGE_JSON_CANDIDATES = [
    "../package.json",
    "../../package.json",
    "../../../package.json",
    "./package.json",
];
const BUILD_INFO_CANDIDATES = [
    "../build-info.json",
    "../../build-info.json",
    "./build-info.json",
];
function readVersionFromJsonCandidates(moduleUrl, candidates, opts = {}) {
    try {
        const require = (0, node_module_1.createRequire)(moduleUrl);
        for (const candidate of candidates) {
            try {
                const parsed = require(candidate);
                const version = (0, string_coerce_js_1.normalizeOptionalString)(parsed.version);
                if (!version) {
                    continue;
                }
                if (opts.requirePackageName && parsed.name !== CORE_PACKAGE_NAME) {
                    continue;
                }
                return version;
            }
            catch {
                // ignore missing or unreadable candidate
            }
        }
        return null;
    }
    catch {
        return null;
    }
}
function firstNonEmpty(...values) {
    for (const value of values) {
        const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
        if (trimmed) {
            return trimmed;
        }
    }
    return undefined;
}
function readVersionFromPackageJsonForModuleUrl(moduleUrl) {
    return readVersionFromJsonCandidates(moduleUrl, PACKAGE_JSON_CANDIDATES, {
        requirePackageName: true,
    });
}
function readVersionFromBuildInfoForModuleUrl(moduleUrl) {
    return readVersionFromJsonCandidates(moduleUrl, BUILD_INFO_CANDIDATES);
}
function resolveVersionFromModuleUrl(moduleUrl) {
    return (readVersionFromPackageJsonForModuleUrl(moduleUrl) ||
        readVersionFromBuildInfoForModuleUrl(moduleUrl));
}
function resolveBinaryVersion(params) {
    return (firstNonEmpty(params.injectedVersion) ||
        resolveVersionFromModuleUrl(params.moduleUrl) ||
        firstNonEmpty(params.bundledVersion) ||
        params.fallback ||
        "0.0.0");
}
exports.RUNTIME_SERVICE_VERSION_FALLBACK = "unknown";
function resolveUsableRuntimeVersion(version) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(version);
    // "0.0.0" is the resolver's hard fallback when module metadata cannot be read.
    // Prefer explicit service/package markers in that edge case.
    if (!trimmed || trimmed === "0.0.0") {
        return undefined;
    }
    return trimmed;
}
function resolveVersionFromRuntimeSources(params) {
    const preferredCandidates = params.preference === "env-first"
        ? [params.env["OPENCLAW_VERSION"], params.runtimeVersion]
        : [params.runtimeVersion, params.env["OPENCLAW_VERSION"]];
    return (firstNonEmpty(...preferredCandidates, params.env["OPENCLAW_SERVICE_VERSION"], params.env["npm_package_version"]) ?? params.fallback);
}
function resolveRuntimeServiceVersion(env = process.env, fallback = exports.RUNTIME_SERVICE_VERSION_FALLBACK) {
    return resolveVersionFromRuntimeSources({
        env,
        runtimeVersion: resolveUsableRuntimeVersion(exports.VERSION),
        fallback,
        preference: "env-first",
    });
}
function resolveCompatibilityHostVersion(env = process.env, fallback = exports.RUNTIME_SERVICE_VERSION_FALLBACK) {
    const explicitCompatibilityVersion = firstNonEmpty(env.OPENCLAW_COMPATIBILITY_HOST_VERSION);
    if (explicitCompatibilityVersion) {
        return explicitCompatibilityVersion;
    }
    return resolveVersionFromRuntimeSources({
        env,
        runtimeVersion: resolveUsableRuntimeVersion(exports.VERSION),
        fallback,
        preference: env === process.env ? "runtime-first" : "env-first",
    });
}
// Single source of truth for the current OpenClaw version.
// - Embedded/bundled builds: injected define or env var.
// - Dev/npm builds: package.json.
exports.VERSION = resolveBinaryVersion({
    moduleUrl: import.meta.url,
    injectedVersion: typeof __OPENCLAW_VERSION__ === "string" ? __OPENCLAW_VERSION__ : undefined,
    bundledVersion: process.env.OPENCLAW_BUNDLED_VERSION,
});
