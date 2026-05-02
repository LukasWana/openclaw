"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listChatCommands = listChatCommands;
exports.isCommandEnabled = isCommandEnabled;
exports.listChatCommandsForConfig = listChatCommandsForConfig;
const commands_flags_js_1 = require("../config/commands.flags.js");
const commands_registry_data_js_1 = require("./commands-registry.data.js");
function buildSkillCommandDefinitions(skillCommands) {
    if (!skillCommands || skillCommands.length === 0) {
        return [];
    }
    return skillCommands.map((spec) => ({
        key: `skill:${spec.skillName}`,
        nativeName: spec.name,
        description: spec.description,
        textAliases: [`/${spec.name}`],
        acceptsArgs: true,
        argsParsing: "none",
        scope: "both",
        category: "tools",
    }));
}
function listChatCommands(params) {
    const commands = (0, commands_registry_data_js_1.getChatCommands)();
    if (!params?.skillCommands?.length) {
        return [...commands];
    }
    return [...commands, ...buildSkillCommandDefinitions(params.skillCommands)];
}
function isCommandEnabled(cfg, commandKey) {
    if (commandKey === "config") {
        return (0, commands_flags_js_1.isCommandFlagEnabled)(cfg, "config");
    }
    if (commandKey === "mcp") {
        return (0, commands_flags_js_1.isCommandFlagEnabled)(cfg, "mcp");
    }
    if (commandKey === "plugins") {
        return (0, commands_flags_js_1.isCommandFlagEnabled)(cfg, "plugins");
    }
    if (commandKey === "debug") {
        return (0, commands_flags_js_1.isCommandFlagEnabled)(cfg, "debug");
    }
    if (commandKey === "bash") {
        return (0, commands_flags_js_1.isCommandFlagEnabled)(cfg, "bash");
    }
    return true;
}
function listChatCommandsForConfig(cfg, params) {
    const base = (0, commands_registry_data_js_1.getChatCommands)().filter((command) => isCommandEnabled(cfg, command.key));
    if (!params?.skillCommands?.length) {
        return base;
    }
    return [...base, ...buildSkillCommandDefinitions(params.skillCommands)];
}
