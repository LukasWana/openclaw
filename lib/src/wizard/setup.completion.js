"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupWizardShellCompletion = setupWizardShellCompletion;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const cli_name_js_1 = require("../cli/cli-name.js");
const completion_runtime_js_1 = require("../cli/completion-runtime.js");
const doctor_completion_js_1 = require("../commands/doctor-completion.js");
const utils_js_1 = require("../utils.js");
async function resolveProfileHint(shell) {
    const home = process.env.HOME || node_os_1.default.homedir();
    if (shell === "zsh") {
        return "~/.zshrc";
    }
    if (shell === "bash") {
        const bashrc = node_path_1.default.join(home, ".bashrc");
        return (await (0, utils_js_1.pathExists)(bashrc)) ? "~/.bashrc" : "~/.bash_profile";
    }
    if (shell === "fish") {
        return "~/.config/fish/config.fish";
    }
    // Best-effort. PowerShell profile path varies; restart hint is still correct.
    return "$PROFILE";
}
function formatReloadHint(shell, profileHint) {
    if (shell === "powershell") {
        return "Restart your shell (or reload your PowerShell profile).";
    }
    return `Restart your shell or run: source ${profileHint}`;
}
async function setupWizardShellCompletion(params) {
    const deps = {
        resolveCliName: cli_name_js_1.resolveCliName,
        checkShellCompletionStatus: doctor_completion_js_1.checkShellCompletionStatus,
        ensureCompletionCacheExists: doctor_completion_js_1.ensureCompletionCacheExists,
        installCompletion: completion_runtime_js_1.installCompletion,
        ...params.deps,
    };
    const cliName = deps.resolveCliName();
    const completionStatus = await deps.checkShellCompletionStatus(cliName);
    if (completionStatus.usesSlowPattern) {
        // Case 1: Profile uses slow dynamic pattern - silently upgrade to cached version
        const cacheGenerated = await deps.ensureCompletionCacheExists(cliName);
        if (cacheGenerated) {
            await deps.installCompletion(completionStatus.shell, true, cliName);
        }
        return;
    }
    if (completionStatus.profileInstalled && !completionStatus.cacheExists) {
        // Case 2: Profile has completion but no cache - auto-fix silently
        await deps.ensureCompletionCacheExists(cliName);
        return;
    }
    if (!completionStatus.profileInstalled) {
        // Case 3: No completion at all
        const shouldInstall = params.flow === "quickstart"
            ? true
            : await params.prompter.confirm({
                message: `Enable ${completionStatus.shell} shell completion for ${cliName}?`,
                initialValue: true,
            });
        if (!shouldInstall) {
            return;
        }
        // Generate cache first (required for fast shell startup)
        const cacheGenerated = await deps.ensureCompletionCacheExists(cliName);
        if (!cacheGenerated) {
            await params.prompter.note(`Failed to generate completion cache. Run \`${cliName} completion --install\` later.`, "Shell completion");
            return;
        }
        // Install to shell profile
        await deps.installCompletion(completionStatus.shell, true, cliName);
        const profileHint = await resolveProfileHint(completionStatus.shell);
        await params.prompter.note(`Shell completion installed. ${formatReloadHint(completionStatus.shell, profileHint)}`, "Shell completion");
    }
    // Case 4: Both profile and cache exist (using cached version) - all good, nothing to do
}
