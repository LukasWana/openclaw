"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reserveSkillCommandNames = reserveSkillCommandNames;
exports.resolveConfiguredDirectiveAliases = resolveConfiguredDirectiveAliases;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function reserveSkillCommandNames(params) {
    for (const command of params.skillCommands) {
        params.reservedCommands.add((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(command.name));
    }
}
function resolveConfiguredDirectiveAliases(params) {
    if (!params.commandTextHasSlash) {
        return [];
    }
    return Object.values(params.cfg.agents?.defaults?.models ?? {})
        .map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry.alias))
        .filter((alias) => Boolean(alias))
        .filter((alias) => !params.reservedCommands.has((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(alias)));
}
