"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeCommand = removeCommand;
exports.removeCommandByName = removeCommandByName;
function removeCommand(program, command) {
    const commands = program.commands;
    const index = commands.indexOf(command);
    if (index < 0) {
        return false;
    }
    commands.splice(index, 1);
    return true;
}
function removeCommandByName(program, name) {
    const existing = program.commands.find((command) => command.name() === name);
    if (!existing) {
        return false;
    }
    return removeCommand(program, existing);
}
