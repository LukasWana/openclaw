"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureBinary = ensureBinary;
const exec_js_1 = require("../process/exec.js");
const runtime_js_1 = require("../runtime.js");
async function ensureBinary(name, exec = exec_js_1.runExec, runtime = runtime_js_1.defaultRuntime) {
    // Abort early if a required CLI tool is missing.
    await exec("which", [name]).catch(() => {
        runtime.error(`Missing required binary: ${name}. Please install it.`);
        runtime.exit(1);
    });
}
