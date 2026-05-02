"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_CLI_NAME = void 0;
exports.resolveCliName = resolveCliName;
exports.replaceCliName = replaceCliName;
const node_path_1 = __importDefault(require("node:path"));
exports.DEFAULT_CLI_NAME = "openclaw";
const KNOWN_CLI_NAMES = new Set([exports.DEFAULT_CLI_NAME]);
const CLI_PREFIX_RE = /^(?:((?:pnpm|npm|bunx|npx)\s+))?(openclaw)\b/;
function resolveCliName(argv = process.argv) {
    const argv1 = argv[1];
    if (!argv1) {
        return exports.DEFAULT_CLI_NAME;
    }
    const base = node_path_1.default.basename(argv1).trim();
    if (KNOWN_CLI_NAMES.has(base)) {
        return base;
    }
    return exports.DEFAULT_CLI_NAME;
}
function replaceCliName(command, cliName = resolveCliName()) {
    if (!command.trim()) {
        return command;
    }
    if (!CLI_PREFIX_RE.test(command)) {
        return command;
    }
    return command.replace(CLI_PREFIX_RE, (_match, runner) => {
        return `${runner ?? ""}${cliName}`;
    });
}
