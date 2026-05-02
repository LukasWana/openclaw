"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runNonInteractiveSetup = runNonInteractiveSetup;
const command_format_js_1 = require("../cli/command-format.js");
const io_js_1 = require("../config/io.js");
const runtime_js_1 = require("../runtime.js");
const local_js_1 = require("./onboard-non-interactive/local.js");
const remote_js_1 = require("./onboard-non-interactive/remote.js");
async function runNonInteractiveSetup(opts, runtime = runtime_js_1.defaultRuntime) {
    const snapshot = await (0, io_js_1.readConfigFileSnapshot)();
    if (snapshot.exists && !snapshot.valid) {
        runtime.error(`Config invalid. Run \`${(0, command_format_js_1.formatCliCommand)("openclaw doctor")}\` to repair it, then re-run setup.`);
        runtime.exit(1);
        return;
    }
    const baseConfig = snapshot.valid
        ? snapshot.exists
            ? (snapshot.sourceConfig ?? snapshot.config)
            : {}
        : {};
    const mode = opts.mode ?? "local";
    if (mode !== "local" && mode !== "remote") {
        runtime.error(`Invalid --mode "${String(mode)}" (use local|remote).`);
        runtime.exit(1);
        return;
    }
    if (mode === "remote") {
        await (0, remote_js_1.runNonInteractiveRemoteSetup)({ opts, runtime, baseConfig, baseHash: snapshot.hash });
        return;
    }
    await (0, local_js_1.runNonInteractiveLocalSetup)({ opts, runtime, baseConfig, baseHash: snapshot.hash });
}
