"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNodesTheme = getNodesTheme;
exports.runNodesCommand = runNodesCommand;
const runtime_js_1 = require("../../runtime.js");
const theme_js_1 = require("../../terminal/theme.js");
const cli_utils_js_1 = require("../cli-utils.js");
const rpc_js_1 = require("./rpc.js");
function getNodesTheme() {
    const rich = (0, theme_js_1.isRich)();
    const color = (fn) => (value) => (rich ? fn(value) : value);
    return {
        rich,
        heading: color(theme_js_1.theme.heading),
        ok: color(theme_js_1.theme.success),
        warn: color(theme_js_1.theme.warn),
        muted: color(theme_js_1.theme.muted),
        error: color(theme_js_1.theme.error),
    };
}
function runNodesCommand(label, action) {
    return (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, action, (err) => {
        const message = String(err);
        const { error, warn } = getNodesTheme();
        runtime_js_1.defaultRuntime.error(error(`nodes ${label} failed: ${message}`));
        const hint = (0, rpc_js_1.unauthorizedHintForMessage)(message);
        if (hint) {
            runtime_js_1.defaultRuntime.error(warn(hint));
        }
        runtime_js_1.defaultRuntime.exit(1);
    });
}
