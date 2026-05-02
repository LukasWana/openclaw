"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCommandGroupNames = getCommandGroupNames;
exports.findCommandGroupEntry = findCommandGroupEntry;
exports.removeCommandGroupNames = removeCommandGroupNames;
exports.registerCommandGroupByName = registerCommandGroupByName;
exports.registerLazyCommandGroup = registerLazyCommandGroup;
exports.registerCommandGroups = registerCommandGroups;
const command_tree_js_1 = require("./command-tree.js");
const register_lazy_command_js_1 = require("./register-lazy-command.js");
function getCommandGroupNames(entry) {
    return entry.names ?? entry.placeholders.map((placeholder) => placeholder.name);
}
function findCommandGroupEntry(entries, name) {
    return entries.find((entry) => getCommandGroupNames(entry).includes(name));
}
function removeCommandGroupNames(program, entry) {
    for (const name of new Set(getCommandGroupNames(entry))) {
        (0, command_tree_js_1.removeCommandByName)(program, name);
    }
}
async function registerCommandGroupByName(program, entries, name) {
    const entry = findCommandGroupEntry(entries, name);
    if (!entry) {
        return false;
    }
    removeCommandGroupNames(program, entry);
    await entry.register(program);
    return true;
}
function registerLazyCommandGroup(program, entry, placeholder) {
    (0, register_lazy_command_js_1.registerLazyCommand)({
        program,
        name: placeholder.name,
        description: placeholder.description,
        removeNames: [...new Set(getCommandGroupNames(entry))],
        register: async () => {
            await entry.register(program);
        },
    });
}
function registerCommandGroups(program, entries, params) {
    if (params.eager) {
        for (const entry of entries) {
            void entry.register(program);
        }
        return;
    }
    if (params.primary && params.registerPrimaryOnly) {
        const entry = findCommandGroupEntry(entries, params.primary);
        if (entry) {
            const placeholder = entry.placeholders.find((candidate) => candidate.name === params.primary);
            if (placeholder) {
                registerLazyCommandGroup(program, entry, placeholder);
            }
            return;
        }
    }
    for (const entry of entries) {
        for (const placeholder of entry.placeholders) {
            registerLazyCommandGroup(program, entry, placeholder);
        }
    }
}
