"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeCronJobIdentityFields = normalizeCronJobIdentityFields;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeCronJobIdentityFields(raw) {
    const rawId = (0, string_coerce_js_1.normalizeOptionalString)(raw.id) ?? "";
    const legacyJobId = (0, string_coerce_js_1.normalizeOptionalString)(raw.jobId) ?? "";
    const hadJobIdKey = "jobId" in raw;
    const normalizedId = rawId || legacyJobId;
    const idChanged = Boolean(normalizedId && raw.id !== normalizedId);
    if (idChanged) {
        raw.id = normalizedId;
    }
    if (hadJobIdKey) {
        delete raw.jobId;
    }
    return { mutated: idChanged || hadJobIdKey, legacyJobIdIssue: hadJobIdKey };
}
