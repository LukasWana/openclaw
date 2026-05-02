"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAccountEntry = resolveAccountEntry;
exports.resolveNormalizedAccountEntry = resolveNormalizedAccountEntry;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveAccountEntry(accounts, accountId) {
    if (!accounts || typeof accounts !== "object") {
        return undefined;
    }
    if (Object.hasOwn(accounts, accountId)) {
        return accounts[accountId];
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(accountId);
    const matchKey = Object.keys(accounts).find((key) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(key) === normalized);
    return matchKey ? accounts[matchKey] : undefined;
}
function resolveNormalizedAccountEntry(accounts, accountId, normalizeAccountId) {
    if (!accounts || typeof accounts !== "object") {
        return undefined;
    }
    if (Object.hasOwn(accounts, accountId)) {
        return accounts[accountId];
    }
    const normalized = normalizeAccountId(accountId);
    const matchKey = Object.keys(accounts).find((key) => normalizeAccountId(key) === normalized);
    return matchKey ? accounts[matchKey] : undefined;
}
