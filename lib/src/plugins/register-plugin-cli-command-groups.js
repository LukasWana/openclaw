"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerPluginCliCommandGroups = registerPluginCliCommandGroups;
const register_command_groups_js_1 = require("../cli/program/register-command-groups.js");
function canRegisterPluginCliLazily(entry) {
    if (entry.placeholders.length === 0) {
        return false;
    }
    const descriptorNames = new Set(entry.placeholders.map((descriptor) => descriptor.name));
    return (0, register_command_groups_js_1.getCommandGroupNames)(entry).every((command) => descriptorNames.has(command));
}
async function registerPluginCliCommandGroups(program, entries, params) {
    for (const entry of entries) {
        const registerEntry = async () => {
            await entry.register(program);
            for (const command of (0, register_command_groups_js_1.getCommandGroupNames)(entry)) {
                params.existingCommands.add(command);
            }
        };
        if (params.primary && (0, register_command_groups_js_1.findCommandGroupEntry)([entry], params.primary)) {
            (0, register_command_groups_js_1.removeCommandGroupNames)(program, entry);
            await registerEntry();
            continue;
        }
        const overlaps = (0, register_command_groups_js_1.getCommandGroupNames)(entry).filter((command) => params.existingCommands.has(command));
        if (overlaps.length > 0) {
            params.logger.debug?.(`plugin CLI register skipped (${entry.pluginId}): command already registered (${overlaps.join(", ")})`);
            continue;
        }
        try {
            if (params.mode === "lazy" && canRegisterPluginCliLazily(entry)) {
                for (const placeholder of entry.placeholders) {
                    (0, register_command_groups_js_1.registerLazyCommandGroup)(program, entry, placeholder);
                }
                continue;
            }
            if (params.mode === "lazy" && entry.placeholders.length > 0) {
                params.logger.debug?.(`plugin CLI lazy register fallback to eager (${entry.pluginId}): descriptors do not cover all command roots`);
            }
            await registerEntry();
        }
        catch (error) {
            params.logger.warn(`plugin CLI register failed (${entry.pluginId}): ${String(error)}`);
        }
    }
}
