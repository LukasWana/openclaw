"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRuntimePlatform = exports.resolveConfigPath = exports.hasBinary = void 0;
exports.isConfigPathTruthy = isConfigPathTruthy;
exports.resolveSkillConfig = resolveSkillConfig;
exports.resolveBundledAllowlist = resolveBundledAllowlist;
exports.isBundledSkillAllowed = isBundledSkillAllowed;
exports.shouldIncludeSkill = shouldIncludeSkill;
const config_eval_js_1 = require("../../shared/config-eval.js");
Object.defineProperty(exports, "hasBinary", { enumerable: true, get: function () { return config_eval_js_1.hasBinary; } });
Object.defineProperty(exports, "resolveConfigPath", { enumerable: true, get: function () { return config_eval_js_1.resolveConfigPath; } });
Object.defineProperty(exports, "resolveRuntimePlatform", { enumerable: true, get: function () { return config_eval_js_1.resolveRuntimePlatform; } });
const string_normalization_js_1 = require("../../shared/string-normalization.js");
const frontmatter_js_1 = require("./frontmatter.js");
const source_js_1 = require("./source.js");
const DEFAULT_CONFIG_VALUES = {
    "browser.enabled": true,
    "browser.evaluateEnabled": true,
};
function isConfigPathTruthy(config, pathStr) {
    return (0, config_eval_js_1.isConfigPathTruthyWithDefaults)(config, pathStr, DEFAULT_CONFIG_VALUES);
}
function resolveSkillConfig(config, skillKey) {
    const skills = config?.skills?.entries;
    if (!skills || typeof skills !== "object") {
        return undefined;
    }
    const entry = skills[skillKey];
    if (!entry || typeof entry !== "object") {
        return undefined;
    }
    return entry;
}
function normalizeAllowlist(input) {
    if (!input) {
        return undefined;
    }
    if (!Array.isArray(input)) {
        return undefined;
    }
    const normalized = (0, string_normalization_js_1.normalizeStringEntries)(input);
    return normalized.length > 0 ? normalized : undefined;
}
const BUNDLED_SOURCES = new Set(["openclaw-bundled"]);
function isBundledSkill(entry) {
    return BUNDLED_SOURCES.has((0, source_js_1.resolveSkillSource)(entry.skill));
}
function resolveBundledAllowlist(config) {
    return normalizeAllowlist(config?.skills?.allowBundled);
}
function isBundledSkillAllowed(entry, allowlist) {
    if (!allowlist || allowlist.length === 0) {
        return true;
    }
    if (!isBundledSkill(entry)) {
        return true;
    }
    const key = (0, frontmatter_js_1.resolveSkillKey)(entry.skill, entry);
    return allowlist.includes(key) || allowlist.includes(entry.skill.name);
}
function shouldIncludeSkill(params) {
    const { entry, config, eligibility } = params;
    const skillKey = (0, frontmatter_js_1.resolveSkillKey)(entry.skill, entry);
    const skillConfig = resolveSkillConfig(config, skillKey);
    const allowBundled = normalizeAllowlist(config?.skills?.allowBundled);
    if (skillConfig?.enabled === false) {
        return false;
    }
    if (!isBundledSkillAllowed(entry, allowBundled)) {
        return false;
    }
    return (0, config_eval_js_1.evaluateRuntimeEligibility)({
        os: entry.metadata?.os,
        remotePlatforms: eligibility?.remote?.platforms,
        always: entry.metadata?.always,
        requires: entry.metadata?.requires,
        hasBin: config_eval_js_1.hasBinary,
        hasRemoteBin: eligibility?.remote?.hasBin,
        hasAnyRemoteBin: eligibility?.remote?.hasAnyBin,
        hasEnv: (envName) => Boolean(process.env[envName] ||
            skillConfig?.env?.[envName] ||
            (skillConfig?.apiKey && entry.metadata?.primaryEnv === envName)),
        isConfigPathTruthy: (configPath) => isConfigPathTruthy(config, configPath),
    });
}
