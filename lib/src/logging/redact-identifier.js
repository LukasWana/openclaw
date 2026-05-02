"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sha256HexPrefix = sha256HexPrefix;
exports.redactIdentifier = redactIdentifier;
const node_crypto_1 = __importDefault(require("node:crypto"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
function sha256HexPrefix(value, len = 12) {
    const safeLen = Number.isFinite(len) ? Math.max(1, Math.floor(len)) : 12;
    return node_crypto_1.default.createHash("sha256").update(value).digest("hex").slice(0, safeLen);
}
function redactIdentifier(value, opts) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return "-";
    }
    return `sha256:${sha256HexPrefix(trimmed, opts?.len ?? 12)}`;
}
