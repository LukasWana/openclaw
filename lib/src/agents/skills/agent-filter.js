"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEffectiveAgentSkillFilter = resolveEffectiveAgentSkillFilter;
exports.resolveEffectiveAgentSkillsLimits = resolveEffectiveAgentSkillsLimits;
const session_key_js_1 = require("../../routing/session-key.js");
const filter_js_1 = require("./filter.js");
function resolveAgentEntry(cfg, agentId) {
    if (!cfg) {
        return undefined;
    }
    const normalizedAgentId = (0, session_key_js_1.normalizeAgentId)(agentId);
    return cfg.agents?.list?.find((entry) => (0, session_key_js_1.normalizeAgentId)(entry.id) === normalizedAgentId);
}
/**
 * Explicit per-agent skills win when present; otherwise fall back to shared defaults.
 * Unknown agent ids also fall back to defaults so legacy/unresolved callers do not widen access.
 */
function resolveEffectiveAgentSkillFilter(cfg, agentId) {
    if (!cfg) {
        return undefined;
    }
    const agentEntry = resolveAgentEntry(cfg, agentId);
    if (agentEntry && Object.hasOwn(agentEntry, "skills")) {
        return (0, filter_js_1.normalizeSkillFilter)(agentEntry.skills);
    }
    return (0, filter_js_1.normalizeSkillFilter)(cfg.agents?.defaults?.skills);
}
function resolveEffectiveAgentSkillsLimits(cfg, agentId) {
    if (!agentId) {
        return undefined;
    }
    const agentEntry = resolveAgentEntry(cfg, agentId);
    if (!agentEntry || !Object.hasOwn(agentEntry, "skillsLimits")) {
        return undefined;
    }
    const { maxSkillsPromptChars } = agentEntry.skillsLimits ?? {};
    return typeof maxSkillsPromptChars === "number" ? { maxSkillsPromptChars } : undefined;
}
