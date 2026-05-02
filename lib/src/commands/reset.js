"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetCommand = resetCommand;
const prompts_1 = require("@clack/prompts");
const command_format_js_1 = require("../cli/command-format.js");
const config_js_1 = require("../config/config.js");
const service_js_1 = require("../daemon/service.js");
const prompt_select_styled_js_1 = require("../terminal/prompt-select-styled.js");
const prompt_style_js_1 = require("../terminal/prompt-style.js");
const cleanup_plan_js_1 = require("./cleanup-plan.js");
const cleanup_utils_js_1 = require("./cleanup-utils.js");
async function stopGatewayIfRunning(runtime) {
    if (config_js_1.isNixMode) {
        return;
    }
    const service = (0, service_js_1.resolveGatewayService)();
    let loaded = false;
    try {
        loaded = await service.isLoaded({ env: process.env });
    }
    catch (err) {
        runtime.error(`Gateway service check failed: ${String(err)}`);
        return;
    }
    if (!loaded) {
        return;
    }
    try {
        await service.stop({ env: process.env, stdout: process.stdout });
    }
    catch (err) {
        runtime.error(`Gateway stop failed: ${String(err)}`);
    }
}
function logBackupRecommendation(runtime) {
    runtime.log(`Recommended first: ${(0, command_format_js_1.formatCliCommand)("openclaw backup create")}`);
}
async function resetCommand(runtime, opts) {
    const interactive = !opts.nonInteractive;
    if (!interactive && !opts.yes) {
        runtime.error("Non-interactive mode requires --yes.");
        runtime.exit(1);
        return;
    }
    let scope = opts.scope;
    if (!scope) {
        if (!interactive) {
            runtime.error("Non-interactive mode requires --scope.");
            runtime.exit(1);
            return;
        }
        const selection = await (0, prompt_select_styled_js_1.selectStyled)({
            message: "Reset scope",
            options: [
                {
                    value: "config",
                    label: "Config only",
                    hint: "openclaw.json",
                },
                {
                    value: "config+creds+sessions",
                    label: "Config + credentials + sessions",
                    hint: "keeps workspace + auth profiles",
                },
                {
                    value: "full",
                    label: "Full reset",
                    hint: "state dir + workspace",
                },
            ],
            initialValue: "config+creds+sessions",
        });
        if ((0, prompts_1.isCancel)(selection)) {
            (0, prompts_1.cancel)((0, prompt_style_js_1.stylePromptTitle)("Reset cancelled.") ?? "Reset cancelled.");
            runtime.exit(0);
            return;
        }
        scope = selection;
    }
    if (!["config", "config+creds+sessions", "full"].includes(scope)) {
        runtime.error('Invalid --scope. Expected "config", "config+creds+sessions", or "full".');
        runtime.exit(1);
        return;
    }
    if (interactive && !opts.yes) {
        const ok = await (0, prompts_1.confirm)({
            message: (0, prompt_style_js_1.stylePromptMessage)(`Proceed with ${scope} reset?`),
        });
        if ((0, prompts_1.isCancel)(ok) || !ok) {
            (0, prompts_1.cancel)((0, prompt_style_js_1.stylePromptTitle)("Reset cancelled.") ?? "Reset cancelled.");
            runtime.exit(0);
            return;
        }
    }
    const dryRun = Boolean(opts.dryRun);
    const { stateDir, configPath, oauthDir, configInsideState, oauthInsideState, workspaceDirs } = (0, cleanup_plan_js_1.resolveCleanupPlanFromDisk)();
    if (scope !== "config") {
        logBackupRecommendation(runtime);
        if (dryRun) {
            runtime.log("[dry-run] stop gateway service");
        }
        else {
            await stopGatewayIfRunning(runtime);
        }
    }
    if (scope === "config") {
        await (0, cleanup_utils_js_1.removePath)(configPath, runtime, { dryRun, label: configPath });
        return;
    }
    if (scope === "config+creds+sessions") {
        await (0, cleanup_utils_js_1.removePath)(configPath, runtime, { dryRun, label: configPath });
        await (0, cleanup_utils_js_1.removePath)(oauthDir, runtime, { dryRun, label: oauthDir });
        const sessionDirs = await (0, cleanup_utils_js_1.listAgentSessionDirs)(stateDir);
        for (const dir of sessionDirs) {
            await (0, cleanup_utils_js_1.removePath)(dir, runtime, { dryRun, label: dir });
        }
        runtime.log(`Next: ${(0, command_format_js_1.formatCliCommand)("openclaw onboard --install-daemon")}`);
        return;
    }
    if (scope === "full") {
        await (0, cleanup_utils_js_1.removeStateAndLinkedPaths)({ stateDir, configPath, oauthDir, configInsideState, oauthInsideState }, runtime, { dryRun });
        await (0, cleanup_utils_js_1.removeWorkspaceDirs)(workspaceDirs, runtime, { dryRun });
        runtime.log(`Next: ${(0, command_format_js_1.formatCliCommand)("openclaw onboard --install-daemon")}`);
        return;
    }
}
