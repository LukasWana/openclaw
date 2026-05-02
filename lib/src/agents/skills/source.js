"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSkillSource = resolveSkillSource;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveSkillSource(skill) {
    const compatSkill = skill;
    const canonical = (0, string_coerce_js_1.normalizeOptionalString)(compatSkill.source) ?? "";
    if (canonical) {
        return canonical;
    }
    const legacy = (0, string_coerce_js_1.normalizeOptionalString)(compatSkill.sourceInfo?.source) ?? "";
    return legacy || "unknown";
}
