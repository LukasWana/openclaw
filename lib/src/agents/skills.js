"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildWorkspaceSkillCommandSpecs = exports.syncSkillsToWorkspace = exports.resolveSkillsPromptForRun = exports.loadWorkspaceSkillEntries = exports.filterWorkspaceSkillEntriesWithOptions = exports.filterWorkspaceSkillEntries = exports.buildWorkspaceSkillsPrompt = exports.buildWorkspaceSkillSnapshot = exports.applySkillEnvOverridesFromSnapshot = exports.applySkillEnvOverrides = exports.resolveSkillConfig = exports.resolveRuntimePlatform = exports.resolveConfigPath = exports.resolveBundledAllowlist = exports.isConfigPathTruthy = exports.isBundledSkillAllowed = exports.hasBinary = void 0;
exports.resolveSkillsInstallPreferences = resolveSkillsInstallPreferences;
const string_coerce_js_1 = require("../shared/string-coerce.js");
var config_js_1 = require("./skills/config.js");
Object.defineProperty(exports, "hasBinary", { enumerable: true, get: function () { return config_js_1.hasBinary; } });
Object.defineProperty(exports, "isBundledSkillAllowed", { enumerable: true, get: function () { return config_js_1.isBundledSkillAllowed; } });
Object.defineProperty(exports, "isConfigPathTruthy", { enumerable: true, get: function () { return config_js_1.isConfigPathTruthy; } });
Object.defineProperty(exports, "resolveBundledAllowlist", { enumerable: true, get: function () { return config_js_1.resolveBundledAllowlist; } });
Object.defineProperty(exports, "resolveConfigPath", { enumerable: true, get: function () { return config_js_1.resolveConfigPath; } });
Object.defineProperty(exports, "resolveRuntimePlatform", { enumerable: true, get: function () { return config_js_1.resolveRuntimePlatform; } });
Object.defineProperty(exports, "resolveSkillConfig", { enumerable: true, get: function () { return config_js_1.resolveSkillConfig; } });
var env_overrides_js_1 = require("./skills/env-overrides.js");
Object.defineProperty(exports, "applySkillEnvOverrides", { enumerable: true, get: function () { return env_overrides_js_1.applySkillEnvOverrides; } });
Object.defineProperty(exports, "applySkillEnvOverridesFromSnapshot", { enumerable: true, get: function () { return env_overrides_js_1.applySkillEnvOverridesFromSnapshot; } });
var workspace_js_1 = require("./skills/workspace.js");
Object.defineProperty(exports, "buildWorkspaceSkillSnapshot", { enumerable: true, get: function () { return workspace_js_1.buildWorkspaceSkillSnapshot; } });
Object.defineProperty(exports, "buildWorkspaceSkillsPrompt", { enumerable: true, get: function () { return workspace_js_1.buildWorkspaceSkillsPrompt; } });
Object.defineProperty(exports, "filterWorkspaceSkillEntries", { enumerable: true, get: function () { return workspace_js_1.filterWorkspaceSkillEntries; } });
Object.defineProperty(exports, "filterWorkspaceSkillEntriesWithOptions", { enumerable: true, get: function () { return workspace_js_1.filterWorkspaceSkillEntriesWithOptions; } });
Object.defineProperty(exports, "loadWorkspaceSkillEntries", { enumerable: true, get: function () { return workspace_js_1.loadWorkspaceSkillEntries; } });
Object.defineProperty(exports, "resolveSkillsPromptForRun", { enumerable: true, get: function () { return workspace_js_1.resolveSkillsPromptForRun; } });
Object.defineProperty(exports, "syncSkillsToWorkspace", { enumerable: true, get: function () { return workspace_js_1.syncSkillsToWorkspace; } });
var command_specs_js_1 = require("./skills/command-specs.js");
Object.defineProperty(exports, "buildWorkspaceSkillCommandSpecs", { enumerable: true, get: function () { return command_specs_js_1.buildWorkspaceSkillCommandSpecs; } });
function resolveSkillsInstallPreferences(config) {
    const raw = config?.skills?.install;
    const preferBrew = raw?.preferBrew ?? true;
    const manager = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeOptionalString)(raw?.nodeManager));
    const nodeManager = manager === "pnpm" || manager === "yarn" || manager === "bun" || manager === "npm"
        ? manager
        : "npm";
    return { preferBrew, nodeManager };
}
