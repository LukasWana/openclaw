"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uninstallCommand = uninstallCommand;
const node_path_1 = __importDefault(require("node:path"));
const prompts_1 = require("@clack/prompts");
const command_format_js_1 = require("../cli/command-format.js");
const config_js_1 = require("../config/config.js");
const service_js_1 = require("../daemon/service.js");
const prompt_style_js_1 = require("../terminal/prompt-style.js");
const utils_js_1 = require("../utils.js");
const cleanup_plan_js_1 = require("./cleanup-plan.js");
const cleanup_utils_js_1 = require("./cleanup-utils.js");
const multiselectStyled = (params) => (0, prompts_1.multiselect)({
    ...params,
    message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
    options: params.options.map((opt) => opt.hint === undefined ? opt : { ...opt, hint: (0, prompt_style_js_1.stylePromptHint)(opt.hint) }),
});
function buildScopeSelection(opts) {
    const hadExplicit = Boolean(opts.all || opts.service || opts.state || opts.workspace || opts.app);
    const scopes = new Set();
    if (opts.all || opts.service) {
        scopes.add("service");
    }
    if (opts.all || opts.state) {
        scopes.add("state");
    }
    if (opts.all || opts.workspace) {
        scopes.add("workspace");
    }
    if (opts.all || opts.app) {
        scopes.add("app");
    }
    return { scopes, hadExplicit };
}
async function stopAndUninstallService(runtime) {
    if (config_js_1.isNixMode) {
        runtime.error("Nix mode detected; service uninstall is disabled.");
        return false;
    }
    const service = (0, service_js_1.resolveGatewayService)();
    let loaded = false;
    try {
        loaded = await service.isLoaded({ env: process.env });
    }
    catch (err) {
        runtime.error(`Gateway service check failed: ${String(err)}`);
        return false;
    }
    if (!loaded) {
        runtime.log(`Gateway service ${service.notLoadedText}.`);
        return true;
    }
    try {
        await service.stop({ env: process.env, stdout: process.stdout });
    }
    catch (err) {
        runtime.error(`Gateway stop failed: ${String(err)}`);
    }
    try {
        await service.uninstall({ env: process.env, stdout: process.stdout });
        return true;
    }
    catch (err) {
        runtime.error(`Gateway uninstall failed: ${String(err)}`);
        return false;
    }
}
async function removeMacApp(runtime, dryRun) {
    if (process.platform !== "darwin") {
        return;
    }
    await (0, cleanup_utils_js_1.removePath)("/Applications/OpenClaw.app", runtime, {
        dryRun,
        label: "/Applications/OpenClaw.app",
    });
}
function logBackupRecommendation(runtime) {
    runtime.log(`Recommended first: ${(0, command_format_js_1.formatCliCommand)("openclaw backup create")}`);
}
async function uninstallCommand(runtime, opts) {
    const { scopes, hadExplicit } = buildScopeSelection(opts);
    const interactive = !opts.nonInteractive;
    if (!interactive && !opts.yes) {
        runtime.error("Non-interactive mode requires --yes.");
        runtime.exit(1);
        return;
    }
    if (!hadExplicit) {
        if (!interactive) {
            runtime.error("Non-interactive mode requires explicit scopes (use --all).");
            runtime.exit(1);
            return;
        }
        const selection = await multiselectStyled({
            message: "Uninstall which components?",
            options: [
                {
                    value: "service",
                    label: "Gateway service",
                    hint: "launchd / systemd / schtasks",
                },
                { value: "state", label: "State + config", hint: "~/.openclaw" },
                { value: "workspace", label: "Workspace", hint: "agent files" },
                {
                    value: "app",
                    label: "macOS app",
                    hint: "/Applications/OpenClaw.app",
                },
            ],
            initialValues: ["service", "state", "workspace"],
        });
        if ((0, prompts_1.isCancel)(selection)) {
            (0, prompts_1.cancel)((0, prompt_style_js_1.stylePromptTitle)("Uninstall cancelled.") ?? "Uninstall cancelled.");
            runtime.exit(0);
            return;
        }
        for (const value of selection) {
            scopes.add(value);
        }
    }
    if (scopes.size === 0) {
        runtime.log("Nothing selected.");
        return;
    }
    if (interactive && !opts.yes) {
        const ok = await (0, prompts_1.confirm)({
            message: (0, prompt_style_js_1.stylePromptMessage)("Proceed with uninstall?"),
        });
        if ((0, prompts_1.isCancel)(ok) || !ok) {
            (0, prompts_1.cancel)((0, prompt_style_js_1.stylePromptTitle)("Uninstall cancelled.") ?? "Uninstall cancelled.");
            runtime.exit(0);
            return;
        }
    }
    const dryRun = Boolean(opts.dryRun);
    const { stateDir, configPath, oauthDir, configInsideState, oauthInsideState, workspaceDirs } = (0, cleanup_plan_js_1.resolveCleanupPlanFromDisk)();
    if (scopes.has("state") || scopes.has("workspace")) {
        logBackupRecommendation(runtime);
    }
    if (scopes.has("service")) {
        if (dryRun) {
            runtime.log("[dry-run] remove gateway service");
        }
        else {
            await stopAndUninstallService(runtime);
        }
    }
    if (scopes.has("state")) {
        await (0, cleanup_utils_js_1.removeStateAndLinkedPaths)({ stateDir, configPath, oauthDir, configInsideState, oauthInsideState }, runtime, { dryRun });
    }
    if (scopes.has("workspace")) {
        await (0, cleanup_utils_js_1.removeWorkspaceDirs)(workspaceDirs, runtime, { dryRun });
    }
    if (scopes.has("app")) {
        await removeMacApp(runtime, dryRun);
    }
    runtime.log("CLI still installed. Remove via npm/pnpm if desired.");
    if (scopes.has("state") && !scopes.has("workspace")) {
        const home = (0, utils_js_1.resolveHomeDir)();
        if (home && workspaceDirs.some((dir) => dir.startsWith(node_path_1.default.resolve(home)))) {
            runtime.log("Tip: workspaces were preserved. Re-run with --workspace to remove them.");
        }
    }
}
