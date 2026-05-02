"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readLastGatewayErrorLine = readLastGatewayErrorLine;
const promises_1 = __importDefault(require("node:fs/promises"));
const launchd_js_1 = require("./launchd.js");
const GATEWAY_LOG_ERROR_PATTERNS = [
    /refusing to bind gateway/i,
    /gateway auth mode/i,
    /gateway start blocked/i,
    /failed to bind gateway socket/i,
    /tailscale .* requires/i,
];
async function readLastLogLine(filePath) {
    try {
        const raw = await promises_1.default.readFile(filePath, "utf8");
        const lines = raw.split(/\r?\n/).map((line) => line.trim());
        for (let i = lines.length - 1; i >= 0; i -= 1) {
            if (lines[i]) {
                return lines[i];
            }
        }
        return null;
    }
    catch {
        return null;
    }
}
async function readLastGatewayErrorLine(env) {
    const { stdoutPath, stderrPath } = (0, launchd_js_1.resolveGatewayLogPaths)(env);
    const stderrRaw = await promises_1.default.readFile(stderrPath, "utf8").catch(() => "");
    const stdoutRaw = await promises_1.default.readFile(stdoutPath, "utf8").catch(() => "");
    const lines = [...stderrRaw.split(/\r?\n/), ...stdoutRaw.split(/\r?\n/)].map((line) => line.trim());
    for (let i = lines.length - 1; i >= 0; i -= 1) {
        const line = lines[i];
        if (!line) {
            continue;
        }
        if (GATEWAY_LOG_ERROR_PATTERNS.some((pattern) => pattern.test(line))) {
            return line;
        }
    }
    return (await readLastLogLine(stderrPath)) ?? (await readLastLogLine(stdoutPath));
}
