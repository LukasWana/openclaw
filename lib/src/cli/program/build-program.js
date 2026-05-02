"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildProgram = buildProgram;
const node_process_1 = __importDefault(require("node:process"));
const commander_1 = require("commander");
const command_registry_js_1 = require("./command-registry.js");
const context_js_1 = require("./context.js");
const help_js_1 = require("./help.js");
const preaction_js_1 = require("./preaction.js");
const program_context_js_1 = require("./program-context.js");
function buildProgram() {
    const program = new commander_1.Command();
    program.enablePositionalOptions();
    // Preserve Commander-computed exit codes while still aborting parse flow.
    // Without this, commands like `openclaw sessions list` can print an error
    // but still report success when exits are intercepted.
    program.exitOverride((err) => {
        node_process_1.default.exitCode = typeof err.exitCode === "number" ? err.exitCode : 1;
        throw err;
    });
    const ctx = (0, context_js_1.createProgramContext)();
    const argv = node_process_1.default.argv;
    (0, program_context_js_1.setProgramContext)(program, ctx);
    (0, help_js_1.configureProgramHelp)(program, ctx);
    (0, preaction_js_1.registerPreActionHooks)(program, ctx.programVersion);
    (0, command_registry_js_1.registerProgramCommands)(program, ctx, argv);
    return program;
}
