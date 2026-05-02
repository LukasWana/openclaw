"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeInputHostnameAllowlist = normalizeInputHostnameAllowlist;
/**
 * Normalize optional gateway URL-input hostname allowlists.
 *
 * Semantics are intentionally:
 * - missing / empty / whitespace-only list => no hostname allowlist restriction
 * - deny-all URL fetching => use the corresponding `allowUrl: false` switch
 */
function normalizeInputHostnameAllowlist(values) {
    if (!values || values.length === 0) {
        return undefined;
    }
    const normalized = values.map((value) => value.trim()).filter((value) => value.length > 0);
    return normalized.length > 0 ? normalized : undefined;
}
