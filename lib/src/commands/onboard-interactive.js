"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runInteractiveSetup = runInteractiveSetup;
const runtime_js_1 = require("../runtime.js");
const restore_js_1 = require("../terminal/restore.js");
const clack_prompter_js_1 = require("../wizard/clack-prompter.js");
const prompts_js_1 = require("../wizard/prompts.js");
const setup_js_1 = require("../wizard/setup.js");
async function runInteractiveSetup(opts, runtime = runtime_js_1.defaultRuntime) {
    const prompter = (0, clack_prompter_js_1.createClackPrompter)();
    let exitCode = null;
    try {
        await (0, setup_js_1.runSetupWizard)(opts, runtime, prompter);
    }
    catch (err) {
        if (err instanceof prompts_js_1.WizardCancelledError) {
            // Best practice: cancellation is not a successful completion.
            exitCode = 1;
            return;
        }
        throw err;
    }
    finally {
        // Keep stdin paused so non-daemon runs can exit cleanly (e.g. Docker setup).
        (0, restore_js_1.restoreTerminalState)("setup finish", { resumeStdinIfPaused: false });
        if (exitCode !== null) {
            runtime.exit(exitCode);
        }
    }
}
