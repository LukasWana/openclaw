"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkShellCompletionStatus = checkShellCompletionStatus;
exports.doctorShellCompletion = doctorShellCompletion;
exports.ensureCompletionCacheExists = ensureCompletionCacheExists;
const node_child_process_1 = require("node:child_process");
const node_path_1 = __importDefault(require("node:path"));
const cli_name_js_1 = require("../cli/cli-name.js");
const completion_runtime_js_1 = require("../cli/completion-runtime.js");
const openclaw_root_js_1 = require("../infra/openclaw-root.js");
const note_js_1 = require("../terminal/note.js");
/** Generate the completion cache by spawning the CLI. */
async function generateCompletionCache() {
    const root = await (0, openclaw_root_js_1.resolveOpenClawPackageRoot)({
        moduleUrl: import.meta.url,
        argv1: process.argv[1],
        cwd: process.cwd(),
    });
    if (!root) {
        return false;
    }
    const binPath = node_path_1.default.join(root, "openclaw.mjs");
    const result = (0, node_child_process_1.spawnSync)(process.execPath, [binPath, "completion", "--write-state"], {
        cwd: root,
        env: process.env,
        encoding: "utf-8",
    });
    return result.status === 0;
}
/** Check the status of shell completion for the current shell. */
async function checkShellCompletionStatus(binName = "openclaw") {
    const shell = (0, completion_runtime_js_1.resolveShellFromEnv)();
    const profileInstalled = await (0, completion_runtime_js_1.isCompletionInstalled)(shell, binName);
    const cacheExists = await (0, completion_runtime_js_1.completionCacheExists)(shell, binName);
    const cachePath = (0, completion_runtime_js_1.resolveCompletionCachePath)(shell, binName);
    const usesSlowPattern = await (0, completion_runtime_js_1.usesSlowDynamicCompletion)(shell, binName);
    return {
        shell,
        profileInstalled,
        cacheExists,
        cachePath,
        usesSlowPattern,
    };
}
/**
 * Doctor check for shell completion.
 * - If profile uses slow dynamic pattern: upgrade to cached version
 * - If profile has completion but no cache: auto-generate cache and upgrade profile
 * - If no completion at all: prompt to install (with user confirmation)
 */
async function doctorShellCompletion(runtime, prompter, options = {}) {
    const cliName = (0, cli_name_js_1.resolveCliName)();
    const status = await checkShellCompletionStatus(cliName);
    // Profile uses slow dynamic pattern - upgrade to cached version
    if (status.usesSlowPattern) {
        (0, note_js_1.note)(`Your ${status.shell} profile uses slow dynamic completion (source <(...)).\nUpgrading to cached completion for faster shell startup...`, "Shell completion");
        // Ensure cache exists first
        if (!status.cacheExists) {
            const generated = await generateCompletionCache();
            if (!generated) {
                (0, note_js_1.note)(`Failed to generate completion cache. Run \`${cliName} completion --write-state\` manually.`, "Shell completion");
                return;
            }
        }
        // Upgrade profile to use cached file
        await (0, completion_runtime_js_1.installCompletion)(status.shell, true, cliName);
        (0, note_js_1.note)(`Shell completion upgraded. Restart your shell or run: source ~/.${status.shell === "zsh" ? "zshrc" : status.shell === "bash" ? "bashrc" : "config/fish/config.fish"}`, "Shell completion");
        return;
    }
    // Profile has completion but no cache - auto-fix
    if (status.profileInstalled && !status.cacheExists) {
        (0, note_js_1.note)(`Shell completion is configured in your ${status.shell} profile but the cache is missing.\nRegenerating cache...`, "Shell completion");
        const generated = await generateCompletionCache();
        if (generated) {
            (0, note_js_1.note)(`Completion cache regenerated at ${status.cachePath}`, "Shell completion");
        }
        else {
            (0, note_js_1.note)(`Failed to regenerate completion cache. Run \`${cliName} completion --write-state\` manually.`, "Shell completion");
        }
        return;
    }
    // No completion at all - prompt to install
    if (!status.profileInstalled) {
        if (options.nonInteractive) {
            // In non-interactive mode, just note that completion is not installed
            return;
        }
        const shouldInstall = await prompter.confirm({
            message: `Enable ${status.shell} shell completion for ${cliName}?`,
            initialValue: true,
        });
        if (shouldInstall) {
            // First generate the cache
            const generated = await generateCompletionCache();
            if (!generated) {
                (0, note_js_1.note)(`Failed to generate completion cache. Run \`${cliName} completion --write-state\` manually.`, "Shell completion");
                return;
            }
            // Then install to profile
            await (0, completion_runtime_js_1.installCompletion)(status.shell, true, cliName);
            (0, note_js_1.note)(`Shell completion installed. Restart your shell or run: source ~/.${status.shell === "zsh" ? "zshrc" : status.shell === "bash" ? "bashrc" : "config/fish/config.fish"}`, "Shell completion");
        }
    }
}
/**
 * Ensure completion cache exists. Used during setup/update to fix
 * cases where profile has completion but no cache.
 * This is a silent fix - no prompts.
 */
async function ensureCompletionCacheExists(binName = "openclaw") {
    const shell = (0, completion_runtime_js_1.resolveShellFromEnv)();
    const cacheExists = await (0, completion_runtime_js_1.completionCacheExists)(shell, binName);
    if (cacheExists) {
        return true;
    }
    return generateCompletionCache();
}
