"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.promptYesNo = promptYesNo;
const node_process_1 = require("node:process");
const promises_1 = __importDefault(require("node:readline/promises"));
const globals_js_1 = require("../globals.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
async function promptYesNo(question, defaultYes = false) {
    // Simple Y/N prompt honoring global --yes and verbosity flags.
    if ((0, globals_js_1.isVerbose)() && (0, globals_js_1.isYes)()) {
        return true;
    } // redundant guard when both flags set
    if ((0, globals_js_1.isYes)()) {
        return true;
    }
    const rl = promises_1.default.createInterface({ input: node_process_1.stdin, output: node_process_1.stdout });
    const suffix = defaultYes ? " [Y/n] " : " [y/N] ";
    const answer = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(await rl.question(`${question}${suffix}`));
    rl.close();
    if (!answer) {
        return defaultYes;
    }
    return answer.startsWith("y");
}
