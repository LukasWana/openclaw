"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logAcceptedEnvOption = logAcceptedEnvOption;
exports.normalizeZaiEnv = normalizeZaiEnv;
exports.isTruthyEnvValue = isTruthyEnvValue;
exports.normalizeEnv = normalizeEnv;
const subsystem_js_1 = require("../logging/subsystem.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
let log = null;
const loggedEnv = new Set();
function getLog() {
    if (!log) {
        log = (0, subsystem_js_1.createSubsystemLogger)("env");
    }
    return log;
}
function formatEnvValue(value, redact) {
    if (redact) {
        return "<redacted>";
    }
    const singleLine = value.replace(/\s+/g, " ").trim();
    if (singleLine.length <= 160) {
        return singleLine;
    }
    return `${singleLine.slice(0, 160)}…`;
}
function logAcceptedEnvOption(option) {
    if (process.env.VITEST || process.env.NODE_ENV === "test") {
        return;
    }
    if (loggedEnv.has(option.key)) {
        return;
    }
    const rawValue = option.value ?? process.env[option.key];
    if (!rawValue || !rawValue.trim()) {
        return;
    }
    loggedEnv.add(option.key);
    getLog().info(`env: ${option.key}=${formatEnvValue(rawValue, option.redact)} (${option.description})`);
}
function normalizeZaiEnv() {
    if (!process.env.ZAI_API_KEY?.trim() && process.env.Z_AI_API_KEY?.trim()) {
        process.env.ZAI_API_KEY = process.env.Z_AI_API_KEY;
    }
}
function isTruthyEnvValue(value) {
    if (typeof value !== "string") {
        return false;
    }
    switch ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value)) {
        case "1":
        case "on":
        case "true":
        case "yes":
            return true;
        default:
            return false;
    }
}
function normalizeEnv() {
    normalizeZaiEnv();
}
