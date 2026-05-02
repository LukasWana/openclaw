"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.basenameLower = basenameLower;
exports.normalizeExecutableToken = normalizeExecutableToken;
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const WINDOWS_EXECUTABLE_SUFFIXES = [".exe", ".cmd", ".bat", ".com"];
function stripWindowsExecutableSuffix(value) {
    for (const suffix of WINDOWS_EXECUTABLE_SUFFIXES) {
        if (value.endsWith(suffix)) {
            return value.slice(0, -suffix.length);
        }
    }
    return value;
}
function basenameLower(token) {
    const win = node_path_1.default.win32.basename(token);
    const posix = node_path_1.default.posix.basename(token);
    const base = win.length < posix.length ? win : posix;
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(base);
}
function normalizeExecutableToken(token) {
    return stripWindowsExecutableSuffix(basenameLower(token));
}
