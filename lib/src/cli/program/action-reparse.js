"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reparseProgramFromActionArgs = reparseProgramFromActionArgs;
const argv_js_1 = require("../argv.js");
const helpers_js_1 = require("./helpers.js");
async function reparseProgramFromActionArgs(program, actionArgs) {
    const actionCommand = actionArgs.at(-1);
    const root = actionCommand?.parent ?? program;
    const rawArgs = root.rawArgs;
    const actionArgsList = (0, helpers_js_1.resolveActionArgs)(actionCommand);
    const fallbackArgv = actionCommand?.name()
        ? [actionCommand.name(), ...actionArgsList]
        : actionArgsList;
    const parseArgv = (0, argv_js_1.buildParseArgv)({
        programName: program.name(),
        rawArgs,
        fallbackArgv,
    });
    await program.parseAsync(parseArgv);
}
