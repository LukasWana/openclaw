"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeAlias = normalizeAlias;
function normalizeAlias(alias) {
    const trimmed = alias.trim();
    if (!trimmed) {
        throw new Error("Alias cannot be empty.");
    }
    if (!/^[A-Za-z0-9_.:-]+$/.test(trimmed)) {
        throw new Error("Alias must use letters, numbers, dots, underscores, colons, or dashes.");
    }
    return trimmed;
}
