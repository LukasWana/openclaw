"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.saveJsonFile = exports.loadJsonFile = void 0;
exports.readJsonFileWithFallback = readJsonFileWithFallback;
exports.writeJsonFileAtomically = writeJsonFileAtomically;
const node_fs_1 = __importDefault(require("node:fs"));
const json_file_js_1 = require("../infra/json-file.js");
Object.defineProperty(exports, "loadJsonFile", { enumerable: true, get: function () { return json_file_js_1.loadJsonFile; } });
Object.defineProperty(exports, "saveJsonFile", { enumerable: true, get: function () { return json_file_js_1.saveJsonFile; } });
const json_files_js_1 = require("../infra/json-files.js");
const utils_js_1 = require("../utils.js");
/** Read JSON from disk and fall back cleanly when the file is missing or invalid. */
async function readJsonFileWithFallback(filePath, fallback) {
    try {
        const raw = await node_fs_1.default.promises.readFile(filePath, "utf-8");
        const parsed = (0, utils_js_1.safeParseJson)(raw);
        if (parsed == null) {
            return { value: fallback, exists: true };
        }
        return { value: parsed, exists: true };
    }
    catch (err) {
        const code = err.code;
        if (code === "ENOENT") {
            return { value: fallback, exists: false };
        }
        return { value: fallback, exists: false };
    }
}
/** Write JSON with secure file permissions and atomic replacement semantics. */
async function writeJsonFileAtomically(filePath, value) {
    await (0, json_files_js_1.writeJsonAtomic)(filePath, value, {
        mode: 0o600,
        trailingNewline: true,
        ensureDirMode: 0o700,
    });
}
