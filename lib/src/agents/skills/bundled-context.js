"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBundledSkillsContext = resolveBundledSkillsContext;
const subsystem_js_1 = require("../../logging/subsystem.js");
const bundled_dir_js_1 = require("./bundled-dir.js");
const local_loader_js_1 = require("./local-loader.js");
const skillsLogger = (0, subsystem_js_1.createSubsystemLogger)("skills");
let hasWarnedMissingBundledDir = false;
let cachedBundledContext = null;
function resolveBundledSkillsContext(opts = {}) {
    const dir = (0, bundled_dir_js_1.resolveBundledSkillsDir)(opts);
    const names = new Set();
    if (!dir) {
        if (!hasWarnedMissingBundledDir) {
            hasWarnedMissingBundledDir = true;
            skillsLogger.warn("Bundled skills directory could not be resolved; built-in skills may be missing.");
        }
        return { dir, names };
    }
    if (cachedBundledContext?.dir === dir) {
        return { dir, names: new Set(cachedBundledContext.names) };
    }
    const result = (0, local_loader_js_1.loadSkillsFromDirSafe)({ dir, source: "openclaw-bundled" });
    for (const skill of result.skills) {
        if (skill.name.trim()) {
            names.add(skill.name);
        }
    }
    cachedBundledContext = { dir, names: new Set(names) };
    return { dir, names };
}
