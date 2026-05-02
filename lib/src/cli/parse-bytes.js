"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseByteSize = parseByteSize;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const UNIT_MULTIPLIERS = {
    b: 1,
    kb: 1024,
    k: 1024,
    mb: 1024 ** 2,
    m: 1024 ** 2,
    gb: 1024 ** 3,
    g: 1024 ** 3,
    tb: 1024 ** 4,
    t: 1024 ** 4,
};
function parseByteSize(raw, opts) {
    const trimmed = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "");
    if (!trimmed) {
        throw new Error("invalid byte size (empty)");
    }
    const m = /^(\d+(?:\.\d+)?)([a-z]+)?$/.exec(trimmed);
    if (!m) {
        throw new Error(`invalid byte size: ${raw}`);
    }
    const value = Number(m[1]);
    if (!Number.isFinite(value) || value < 0) {
        throw new Error(`invalid byte size: ${raw}`);
    }
    const unit = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(m[2] ?? opts?.defaultUnit ?? "b");
    const multiplier = UNIT_MULTIPLIERS[unit];
    if (!multiplier) {
        throw new Error(`invalid byte size unit: ${raw}`);
    }
    const bytes = Math.round(value * multiplier);
    if (!Number.isFinite(bytes)) {
        throw new Error(`invalid byte size: ${raw}`);
    }
    return bytes;
}
