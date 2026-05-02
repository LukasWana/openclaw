"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.asString = exports.asRecord = void 0;
exports.asNumber = asNumber;
exports.asBoolean = asBoolean;
exports.resolveTempPathParts = resolveTempPathParts;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const tmp_openclaw_dir_js_1 = require("../infra/tmp-openclaw-dir.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
var record_coerce_js_1 = require("../shared/record-coerce.js");
Object.defineProperty(exports, "asRecord", { enumerable: true, get: function () { return record_coerce_js_1.asRecord; } });
exports.asString = string_coerce_js_1.readStringValue;
function asNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function asBoolean(value) {
    return typeof value === "boolean" ? value : undefined;
}
function resolveTempPathParts(opts) {
    const tmpDir = opts.tmpDir ?? (0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)();
    if (!opts.tmpDir) {
        node_fs_1.default.mkdirSync(tmpDir, { recursive: true, mode: 0o700 });
    }
    return {
        tmpDir,
        id: opts.id ?? (0, node_crypto_1.randomUUID)(),
        ext: opts.ext.startsWith(".") ? opts.ext : `.${opts.ext}`,
    };
}
