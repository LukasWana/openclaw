"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerLazyCommand = registerLazyCommand;
const action_reparse_js_1 = require("./action-reparse.js");
const command_tree_js_1 = require("./command-tree.js");
function registerLazyCommand({ program, name, description, removeNames, register, }) {
    const placeholder = program.command(name).description(description);
    placeholder.allowUnknownOption(true);
    placeholder.allowExcessArguments(true);
    placeholder.action(async (...actionArgs) => {
        for (const commandName of new Set(removeNames ?? [name])) {
            (0, command_tree_js_1.removeCommandByName)(program, commandName);
        }
        await register();
        await (0, action_reparse_js_1.reparseProgramFromActionArgs)(program, actionArgs);
    });
}
