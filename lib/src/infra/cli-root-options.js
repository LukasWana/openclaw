"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FLAG_TERMINATOR = void 0;
exports.isValueToken = isValueToken;
exports.consumeRootOptionToken = consumeRootOptionToken;
exports.FLAG_TERMINATOR = "--";
const ROOT_BOOLEAN_FLAGS = new Set(["--dev", "--no-color"]);
const ROOT_VALUE_FLAGS = new Set(["--profile", "--log-level", "--container"]);
function isValueToken(arg) {
    if (!arg || arg === exports.FLAG_TERMINATOR) {
        return false;
    }
    if (!arg.startsWith("-")) {
        return true;
    }
    return /^-\d+(?:\.\d+)?$/.test(arg);
}
function consumeRootOptionToken(args, index) {
    const arg = args[index];
    if (!arg) {
        return 0;
    }
    if (ROOT_BOOLEAN_FLAGS.has(arg)) {
        return 1;
    }
    if (arg.startsWith("--profile=") ||
        arg.startsWith("--log-level=") ||
        arg.startsWith("--container=")) {
        return 1;
    }
    if (ROOT_VALUE_FLAGS.has(arg)) {
        return isValueToken(args[index + 1]) ? 2 : 1;
    }
    return 0;
}
