"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildModelAliasLines = buildModelAliasLines;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function buildModelAliasLines(cfg) {
    const models = cfg?.agents?.defaults?.models ?? {};
    const entries = [];
    for (const [keyRaw, entryRaw] of Object.entries(models)) {
        const model = (0, string_coerce_js_1.normalizeOptionalString)(keyRaw) ?? "";
        if (!model) {
            continue;
        }
        const alias = (0, string_coerce_js_1.normalizeOptionalString)(entryRaw?.alias) ?? "";
        if (!alias) {
            continue;
        }
        entries.push({ alias, model });
    }
    return entries
        .toSorted((a, b) => a.alias.localeCompare(b.alias))
        .map((entry) => `- ${entry.alias}: ${entry.model}`);
}
