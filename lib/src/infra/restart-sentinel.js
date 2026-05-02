"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatDoctorNonInteractiveHint = formatDoctorNonInteractiveHint;
exports.resolveRestartSentinelPath = resolveRestartSentinelPath;
exports.writeRestartSentinel = writeRestartSentinel;
exports.readRestartSentinel = readRestartSentinel;
exports.consumeRestartSentinel = consumeRestartSentinel;
exports.formatRestartSentinelMessage = formatRestartSentinelMessage;
exports.summarizeRestartSentinel = summarizeRestartSentinel;
exports.trimLogTail = trimLogTail;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const command_format_js_1 = require("../cli/command-format.js");
const paths_js_1 = require("../config/paths.js");
const SENTINEL_FILENAME = "restart-sentinel.json";
function formatDoctorNonInteractiveHint(env = process.env) {
    return `Run: ${(0, command_format_js_1.formatCliCommand)("openclaw doctor --non-interactive", env)}`;
}
function resolveRestartSentinelPath(env = process.env) {
    return node_path_1.default.join((0, paths_js_1.resolveStateDir)(env), SENTINEL_FILENAME);
}
async function writeRestartSentinel(payload, env = process.env) {
    const filePath = resolveRestartSentinelPath(env);
    await promises_1.default.mkdir(node_path_1.default.dirname(filePath), { recursive: true });
    const data = { version: 1, payload };
    await promises_1.default.writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf-8");
    return filePath;
}
async function readRestartSentinel(env = process.env) {
    const filePath = resolveRestartSentinelPath(env);
    try {
        const raw = await promises_1.default.readFile(filePath, "utf-8");
        let parsed;
        try {
            parsed = JSON.parse(raw);
        }
        catch {
            await promises_1.default.unlink(filePath).catch(() => { });
            return null;
        }
        if (!parsed || parsed.version !== 1 || !parsed.payload) {
            await promises_1.default.unlink(filePath).catch(() => { });
            return null;
        }
        return parsed;
    }
    catch {
        return null;
    }
}
async function consumeRestartSentinel(env = process.env) {
    const filePath = resolveRestartSentinelPath(env);
    const parsed = await readRestartSentinel(env);
    if (!parsed) {
        return null;
    }
    await promises_1.default.unlink(filePath).catch(() => { });
    return parsed;
}
function formatRestartSentinelMessage(payload) {
    const message = payload.message?.trim();
    if (message && !payload.stats) {
        return message;
    }
    const lines = [summarizeRestartSentinel(payload)];
    if (message) {
        lines.push(message);
    }
    const reason = payload.stats?.reason?.trim();
    if (reason && reason !== message) {
        lines.push(`Reason: ${reason}`);
    }
    if (payload.doctorHint?.trim()) {
        lines.push(payload.doctorHint.trim());
    }
    return lines.join("\n");
}
function summarizeRestartSentinel(payload) {
    const kind = payload.kind;
    const status = payload.status;
    const mode = payload.stats?.mode ? ` (${payload.stats.mode})` : "";
    return `Gateway restart ${kind} ${status}${mode}`.trim();
}
function trimLogTail(input, maxChars = 8000) {
    if (!input) {
        return null;
    }
    const text = input.trimEnd();
    if (text.length <= maxChars) {
        return text;
    }
    return `…${text.slice(text.length - maxChars)}`;
}
