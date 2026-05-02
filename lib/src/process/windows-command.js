"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveWindowsCommandShim = resolveWindowsCommandShim;
const node_path_1 = __importDefault(require("node:path"));
const node_process_1 = __importDefault(require("node:process"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveWindowsCommandShim(params) {
    if ((params.platform ?? node_process_1.default.platform) !== "win32") {
        return params.command;
    }
    const basename = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(params.command));
    if (node_path_1.default.extname(basename)) {
        return params.command;
    }
    if (params.cmdCommands.includes(basename)) {
        return `${params.command}.cmd`;
    }
    return params.command;
}
