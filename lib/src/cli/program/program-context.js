"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setProgramContext = setProgramContext;
exports.getProgramContext = getProgramContext;
const PROGRAM_CONTEXT_SYMBOL = Symbol.for("openclaw.cli.programContext");
function setProgramContext(program, ctx) {
    program[PROGRAM_CONTEXT_SYMBOL] =
        ctx;
}
function getProgramContext(program) {
    return program[PROGRAM_CONTEXT_SYMBOL];
}
