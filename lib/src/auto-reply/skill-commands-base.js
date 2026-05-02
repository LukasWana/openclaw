"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listReservedChatSlashCommandNames = listReservedChatSlashCommandNames;
exports.resolveSkillCommandInvocation = resolveSkillCommandInvocation;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const commands_registry_data_js_1 = require("./commands-registry.data.js");
function listReservedChatSlashCommandNames(extraNames = []) {
    const reserved = new Set();
    for (const command of (0, commands_registry_data_js_1.getChatCommands)()) {
        if (command.nativeName) {
            reserved.add((0, string_coerce_js_1.normalizeOptionalLowercaseString)(command.nativeName) ?? "");
        }
        for (const alias of command.textAliases) {
            const trimmed = alias.trim();
            if (!trimmed.startsWith("/")) {
                continue;
            }
            reserved.add((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed.slice(1)));
        }
    }
    for (const name of extraNames) {
        const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(name);
        if (trimmed) {
            reserved.add(trimmed);
        }
    }
    return reserved;
}
function normalizeSkillCommandLookup(value) {
    return ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(value) ?? "").replace(/[\s_]+/g, "-");
}
function findSkillCommand(skillCommands, rawName) {
    const trimmed = rawName.trim();
    if (!trimmed) {
        return undefined;
    }
    const lowered = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(trimmed) ?? "";
    const normalized = normalizeSkillCommandLookup(trimmed);
    return skillCommands.find((entry) => {
        if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.name) === lowered) {
            return true;
        }
        if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.skillName) === lowered) {
            return true;
        }
        return (normalizeSkillCommandLookup(entry.name) === normalized ||
            normalizeSkillCommandLookup(entry.skillName) === normalized);
    });
}
function resolveSkillCommandInvocation(params) {
    const trimmed = params.commandBodyNormalized.trim();
    if (!trimmed.startsWith("/")) {
        return null;
    }
    const match = trimmed.match(/^\/([^\s]+)(?:\s+([\s\S]+))?$/);
    if (!match) {
        return null;
    }
    const commandName = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(match[1]);
    if (!commandName) {
        return null;
    }
    if (commandName === "skill") {
        const remainder = match[2]?.trim();
        if (!remainder) {
            return null;
        }
        const skillMatch = remainder.match(/^([^\s]+)(?:\s+([\s\S]+))?$/);
        if (!skillMatch) {
            return null;
        }
        const skillCommand = findSkillCommand(params.skillCommands, skillMatch[1] ?? "");
        if (!skillCommand) {
            return null;
        }
        const args = skillMatch[2]?.trim();
        return { command: skillCommand, args: args || undefined };
    }
    const command = params.skillCommands.find((entry) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.name) === commandName);
    if (!command) {
        return null;
    }
    const args = match[2]?.trim();
    return { command, args: args || undefined };
}
