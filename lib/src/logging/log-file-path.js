"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveDefaultRollingLogFile = resolveDefaultRollingLogFile;
exports.resolveConfiguredLogFilePath = resolveConfiguredLogFilePath;
const node_path_1 = __importDefault(require("node:path"));
const tmp_openclaw_dir_js_1 = require("../infra/tmp-openclaw-dir.js");
const LOG_PREFIX = "openclaw";
const LOG_SUFFIX = ".log";
function canUseNodeFs() {
    const getBuiltinModule = process.getBuiltinModule;
    if (typeof getBuiltinModule !== "function") {
        return false;
    }
    try {
        return getBuiltinModule("fs") !== undefined;
    }
    catch {
        return false;
    }
}
function formatLocalDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}
function resolveDefaultRollingLogFile(date = new Date()) {
    const logDir = canUseNodeFs() ? (0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)() : tmp_openclaw_dir_js_1.POSIX_OPENCLAW_TMP_DIR;
    return node_path_1.default.join(logDir, `${LOG_PREFIX}-${formatLocalDate(date)}${LOG_SUFFIX}`);
}
function resolveConfiguredLogFilePath(config) {
    return config?.logging?.file ?? resolveDefaultRollingLogFile();
}
