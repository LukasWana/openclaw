"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateWizardCommand = updateWizardCommand;
const prompts_1 = require("@clack/prompts");
const config_js_1 = require("../../config/config.js");
const update_channels_js_1 = require("../../infra/update-channels.js");
const update_check_js_1 = require("../../infra/update-check.js");
const runtime_js_1 = require("../../runtime.js");
const prompt_select_styled_js_1 = require("../../terminal/prompt-select-styled.js");
const prompt_style_js_1 = require("../../terminal/prompt-style.js");
const theme_js_1 = require("../../terminal/theme.js");
const utils_js_1 = require("../../utils.js");
const shared_js_1 = require("./shared.js");
const update_command_js_1 = require("./update-command.js");
async function updateWizardCommand(opts = {}) {
    if (!process.stdin.isTTY) {
        runtime_js_1.defaultRuntime.error("Update wizard requires a TTY. Use `openclaw update --channel <stable|beta|dev>` instead.");
        runtime_js_1.defaultRuntime.exit(1);
        return;
    }
    const timeoutMs = (0, shared_js_1.parseTimeoutMsOrExit)(opts.timeout);
    if (timeoutMs === null) {
        return;
    }
    const root = await (0, shared_js_1.resolveUpdateRoot)();
    const [updateStatus, configSnapshot] = await Promise.all([
        (0, update_check_js_1.checkUpdateStatus)({
            root,
            timeoutMs: timeoutMs ?? 3500,
            fetchGit: false,
            includeRegistry: false,
        }),
        (0, config_js_1.readConfigFileSnapshot)(),
    ]);
    const configChannel = configSnapshot.valid
        ? (0, update_channels_js_1.normalizeUpdateChannel)(configSnapshot.config.update?.channel)
        : null;
    const channelInfo = (0, update_channels_js_1.resolveEffectiveUpdateChannel)({
        configChannel,
        installKind: updateStatus.installKind,
        git: updateStatus.git
            ? { tag: updateStatus.git.tag, branch: updateStatus.git.branch }
            : undefined,
    });
    const channelLabel = (0, update_channels_js_1.formatUpdateChannelLabel)({
        channel: channelInfo.channel,
        source: channelInfo.source,
        gitTag: updateStatus.git?.tag ?? null,
        gitBranch: updateStatus.git?.branch ?? null,
    });
    const pickedChannel = await (0, prompt_select_styled_js_1.selectStyled)({
        message: "Update channel",
        options: [
            {
                value: "keep",
                label: `Keep current (${channelInfo.channel})`,
                hint: channelLabel,
            },
            {
                value: "stable",
                label: "Stable",
                hint: "Tagged releases (npm latest)",
            },
            {
                value: "beta",
                label: "Beta",
                hint: "Prereleases (npm beta)",
            },
            {
                value: "dev",
                label: "Dev",
                hint: "Git main",
            },
        ],
        initialValue: "keep",
    });
    if ((0, prompts_1.isCancel)(pickedChannel)) {
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("Update cancelled."));
        runtime_js_1.defaultRuntime.exit(0);
        return;
    }
    const requestedChannel = pickedChannel === "keep" ? null : pickedChannel;
    if (requestedChannel === "dev" && updateStatus.installKind !== "git") {
        const gitDir = (0, shared_js_1.resolveGitInstallDir)();
        const hasGit = await (0, shared_js_1.isGitCheckout)(gitDir);
        if (!hasGit) {
            const dirExists = await (0, utils_js_1.pathExists)(gitDir);
            if (dirExists) {
                const empty = await (0, shared_js_1.isEmptyDir)(gitDir);
                if (!empty) {
                    runtime_js_1.defaultRuntime.error(`OPENCLAW_GIT_DIR points at a non-git directory: ${gitDir}. Set OPENCLAW_GIT_DIR to an empty folder or an openclaw checkout.`);
                    runtime_js_1.defaultRuntime.exit(1);
                    return;
                }
            }
            const ok = await (0, prompts_1.confirm)({
                message: (0, prompt_style_js_1.stylePromptMessage)(`Create a git checkout at ${gitDir}? (override via OPENCLAW_GIT_DIR)`),
                initialValue: true,
            });
            if ((0, prompts_1.isCancel)(ok) || !ok) {
                runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("Update cancelled."));
                runtime_js_1.defaultRuntime.exit(0);
                return;
            }
        }
    }
    const restart = await (0, prompts_1.confirm)({
        message: (0, prompt_style_js_1.stylePromptMessage)("Restart the gateway service after update?"),
        initialValue: true,
    });
    if ((0, prompts_1.isCancel)(restart)) {
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("Update cancelled."));
        runtime_js_1.defaultRuntime.exit(0);
        return;
    }
    try {
        await (0, update_command_js_1.updateCommand)({
            channel: requestedChannel ?? undefined,
            restart,
            timeout: opts.timeout,
        });
    }
    catch (err) {
        runtime_js_1.defaultRuntime.error(String(err));
        runtime_js_1.defaultRuntime.exit(1);
    }
}
