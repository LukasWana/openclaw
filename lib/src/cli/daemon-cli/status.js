"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runDaemonStatus = runDaemonStatus;
const runtime_js_1 = require("../../runtime.js");
const theme_js_1 = require("../../terminal/theme.js");
const status_gather_js_1 = require("./status.gather.js");
const status_print_js_1 = require("./status.print.js");
async function runDaemonStatus(opts) {
    try {
        if (opts.requireRpc && !opts.probe) {
            runtime_js_1.defaultRuntime.error("Gateway status failed: --require-rpc cannot be used with --no-probe.");
            runtime_js_1.defaultRuntime.exit(1);
            return;
        }
        const status = await (0, status_gather_js_1.gatherDaemonStatus)({
            rpc: opts.rpc,
            probe: opts.probe,
            requireRpc: opts.requireRpc,
            deep: opts.deep === true,
        });
        (0, status_print_js_1.printDaemonStatus)(status, { json: opts.json });
        if (opts.requireRpc && !status.rpc?.ok) {
            runtime_js_1.defaultRuntime.exit(1);
        }
    }
    catch (err) {
        const rich = (0, theme_js_1.isRich)();
        runtime_js_1.defaultRuntime.error((0, theme_js_1.colorize)(rich, theme_js_1.theme.error, `Gateway status failed: ${String(err)}`));
        runtime_js_1.defaultRuntime.exit(1);
    }
}
