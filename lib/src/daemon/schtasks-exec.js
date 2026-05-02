"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execSchtasks = execSchtasks;
const exec_js_1 = require("../process/exec.js");
const SCHTASKS_TIMEOUT_MS = 15000;
const SCHTASKS_NO_OUTPUT_TIMEOUT_MS = 5000;
async function execSchtasks(args) {
    const result = await (0, exec_js_1.runCommandWithTimeout)(["schtasks", ...args], {
        timeoutMs: SCHTASKS_TIMEOUT_MS,
        noOutputTimeoutMs: SCHTASKS_NO_OUTPUT_TIMEOUT_MS,
    });
    const timeoutDetail = result.termination === "timeout"
        ? `schtasks timed out after ${SCHTASKS_TIMEOUT_MS}ms`
        : result.termination === "no-output-timeout"
            ? `schtasks produced no output for ${SCHTASKS_NO_OUTPUT_TIMEOUT_MS}ms`
            : "";
    return {
        stdout: result.stdout,
        stderr: result.stderr || timeoutDetail,
        code: typeof result.code === "number" ? result.code : result.killed ? 124 : 1,
    };
}
