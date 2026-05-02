"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeOfferUpdateBeforeDoctor = maybeOfferUpdateBeforeDoctor;
const command_format_js_1 = require("../cli/command-format.js");
const env_js_1 = require("../infra/env.js");
const update_runner_js_1 = require("../infra/update-runner.js");
const exec_js_1 = require("../process/exec.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const note_js_1 = require("../terminal/note.js");
async function detectOpenClawGitCheckout(root) {
    const res = await (0, exec_js_1.runCommandWithTimeout)(["git", "-C", root, "rev-parse", "--show-toplevel"], {
        timeoutMs: 5000,
    }).catch(() => null);
    if (!res) {
        return "unknown";
    }
    if (res.code !== 0) {
        // Avoid noisy "Update via package manager" notes when git is missing/broken,
        // but do show it when this is clearly not a git checkout.
        if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(res.stderr).includes("not a git repository")) {
            return "not-git";
        }
        return "unknown";
    }
    return res.stdout.trim() === root ? "git" : "not-git";
}
async function maybeOfferUpdateBeforeDoctor(params) {
    const updateInProgress = (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_UPDATE_IN_PROGRESS);
    const canOfferUpdate = !updateInProgress &&
        params.options.nonInteractive !== true &&
        params.options.yes !== true &&
        params.options.repair !== true &&
        process.stdin.isTTY;
    if (!canOfferUpdate || !params.root) {
        return { updated: false };
    }
    const git = await detectOpenClawGitCheckout(params.root);
    if (git === "git") {
        const shouldUpdate = await params.confirm({
            message: "Update OpenClaw from git before running doctor?",
            initialValue: true,
        });
        if (!shouldUpdate) {
            return { updated: false };
        }
        (0, note_js_1.note)("Running update (fetch/rebase/build/ui:build/doctor)…", "Update");
        const result = await (0, update_runner_js_1.runGatewayUpdate)({
            cwd: params.root,
            argv1: process.argv[1],
        });
        (0, note_js_1.note)([
            `Status: ${result.status}`,
            `Mode: ${result.mode}`,
            result.root ? `Root: ${result.root}` : null,
            result.reason ? `Reason: ${result.reason}` : null,
        ]
            .filter(Boolean)
            .join("\n"), "Update result");
        if (result.status === "ok") {
            params.outro("Update completed (doctor already ran as part of the update).");
            return { updated: true, handled: true };
        }
        return { updated: true, handled: false };
    }
    if (git === "not-git") {
        (0, note_js_1.note)([
            "This install is not a git checkout.",
            `Run \`${(0, command_format_js_1.formatCliCommand)("openclaw update")}\` to update via your package manager (npm/pnpm), then rerun doctor.`,
        ].join("\n"), "Update");
    }
    return { updated: false };
}
