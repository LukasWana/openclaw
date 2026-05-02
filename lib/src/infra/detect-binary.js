"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectBinary = detectBinary;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const exec_js_1 = require("../process/exec.js");
const utils_js_1 = require("../utils.js");
const exec_safety_js_1 = require("./exec-safety.js");
async function detectBinary(name) {
    if (!name?.trim()) {
        return false;
    }
    if (!(0, exec_safety_js_1.isSafeExecutableValue)(name)) {
        return false;
    }
    const resolved = name.startsWith("~") ? (0, utils_js_1.resolveUserPath)(name) : name;
    if (node_path_1.default.isAbsolute(resolved) ||
        resolved.startsWith(".") ||
        resolved.includes("/") ||
        resolved.includes("\\")) {
        try {
            await promises_1.default.access(resolved);
            return true;
        }
        catch {
            return false;
        }
    }
    const command = process.platform === "win32" ? ["where", name] : ["/usr/bin/env", "which", name];
    try {
        const result = await (0, exec_js_1.runCommandWithTimeout)(command, { timeoutMs: 2000 });
        return result.code === 0 && result.stdout.trim().length > 0;
    }
    catch {
        return false;
    }
}
