"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TELEGRAM_COMMAND_NAME_PATTERN = void 0;
exports.getTelegramCommandNamePattern = getTelegramCommandNamePattern;
exports.normalizeTelegramCommandName = normalizeTelegramCommandName;
exports.normalizeTelegramCommandDescription = normalizeTelegramCommandDescription;
exports.resolveTelegramCustomCommands = resolveTelegramCustomCommands;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const TELEGRAM_COMMAND_NAME_PATTERN_VALUE = /^[a-z0-9_]{1,32}$/;
function normalizeTelegramCommandNameImpl(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return "";
    }
    const withoutSlash = trimmed.startsWith("/") ? trimmed.slice(1) : trimmed;
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(withoutSlash).replace(/-/g, "_");
}
function normalizeTelegramCommandDescriptionImpl(value) {
    return value.trim();
}
function resolveTelegramCustomCommandsImpl(params) {
    const entries = Array.isArray(params.commands) ? params.commands : [];
    const reserved = params.reservedCommands ?? new Set();
    const checkReserved = params.checkReserved !== false;
    const checkDuplicates = params.checkDuplicates !== false;
    const seen = new Set();
    const resolved = [];
    const issues = [];
    for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        const normalized = normalizeTelegramCommandNameImpl(entry?.command ?? "");
        if (!normalized) {
            issues.push({
                index,
                field: "command",
                message: "Telegram custom command is missing a command name.",
            });
            continue;
        }
        if (!TELEGRAM_COMMAND_NAME_PATTERN_VALUE.test(normalized)) {
            issues.push({
                index,
                field: "command",
                message: `Telegram custom command "/${normalized}" is invalid (use a-z, 0-9, underscore; max 32 chars).`,
            });
            continue;
        }
        if (checkReserved && reserved.has(normalized)) {
            issues.push({
                index,
                field: "command",
                message: `Telegram custom command "/${normalized}" conflicts with a native command.`,
            });
            continue;
        }
        if (checkDuplicates && seen.has(normalized)) {
            issues.push({
                index,
                field: "command",
                message: `Telegram custom command "/${normalized}" is duplicated.`,
            });
            continue;
        }
        const description = normalizeTelegramCommandDescriptionImpl(entry?.description ?? "");
        if (!description) {
            issues.push({
                index,
                field: "description",
                message: `Telegram custom command "/${normalized}" is missing a description.`,
            });
            continue;
        }
        if (checkDuplicates) {
            seen.add(normalized);
        }
        resolved.push({ command: normalized, description });
    }
    return { commands: resolved, issues };
}
function getTelegramCommandNamePattern() {
    return TELEGRAM_COMMAND_NAME_PATTERN_VALUE;
}
exports.TELEGRAM_COMMAND_NAME_PATTERN = TELEGRAM_COMMAND_NAME_PATTERN_VALUE;
function normalizeTelegramCommandName(value) {
    return normalizeTelegramCommandNameImpl(value);
}
function normalizeTelegramCommandDescription(value) {
    return normalizeTelegramCommandDescriptionImpl(value);
}
function resolveTelegramCustomCommands(params) {
    return resolveTelegramCustomCommandsImpl(params);
}
