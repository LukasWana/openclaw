"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setCommandJsonMode = setCommandJsonMode;
exports.getCommandJsonMode = getCommandJsonMode;
exports.isCommandJsonOutputMode = isCommandJsonOutputMode;
const argv_js_1 = require("../argv.js");
const jsonModeSymbol = Symbol("openclaw.cli.jsonMode");
function commandDefinesJsonOption(command) {
    return command.options.some((option) => option.long === "--json");
}
function getDeclaredCommandJsonMode(command) {
    for (let current = command; current; current = current.parent ?? null) {
        const metadata = current[jsonModeSymbol];
        if (metadata) {
            return metadata;
        }
        if (commandDefinesJsonOption(current)) {
            return "output";
        }
    }
    return null;
}
function commandSelectedJsonFlag(command, argv) {
    const commandWithGlobals = command;
    if (typeof commandWithGlobals.optsWithGlobals === "function") {
        const resolved = commandWithGlobals.optsWithGlobals().json;
        if (resolved === true) {
            return true;
        }
    }
    return (0, argv_js_1.hasFlag)(argv, "--json");
}
function setCommandJsonMode(command, mode) {
    command[jsonModeSymbol] = mode;
    return command;
}
function getCommandJsonMode(command, argv = process.argv) {
    if (!commandSelectedJsonFlag(command, argv)) {
        return null;
    }
    return getDeclaredCommandJsonMode(command);
}
function isCommandJsonOutputMode(command, argv = process.argv) {
    return getCommandJsonMode(command, argv) === "output";
}
