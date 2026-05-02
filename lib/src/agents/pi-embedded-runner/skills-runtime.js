"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEmbeddedRunSkillEntries = resolveEmbeddedRunSkillEntries;
const skills_js_1 = require("../skills.js");
const runtime_config_js_1 = require("../skills/runtime-config.js");
function resolveEmbeddedRunSkillEntries(params) {
    const shouldLoadSkillEntries = !params.skillsSnapshot || !params.skillsSnapshot.resolvedSkills;
    const config = (0, runtime_config_js_1.resolveSkillRuntimeConfig)(params.config);
    return {
        shouldLoadSkillEntries,
        skillEntries: shouldLoadSkillEntries
            ? (0, skills_js_1.loadWorkspaceSkillEntries)(params.workspaceDir, { config, agentId: params.agentId })
            : [],
    };
}
