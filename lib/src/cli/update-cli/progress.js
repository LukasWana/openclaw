"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inferUpdateFailureHints = inferUpdateFailureHints;
exports.createUpdateProgress = createUpdateProgress;
exports.printResult = printResult;
const prompts_1 = require("@clack/prompts");
const format_duration_ts_1 = require("../../infra/format-time/format-duration.ts");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const theme_js_1 = require("../../terminal/theme.js");
const STEP_LABELS = {
    "clean check": "Working directory is clean",
    "upstream check": "Upstream branch exists",
    "git fetch": "Fetching latest changes",
    "git rebase": "Rebasing onto target commit",
    "git rev-parse @{upstream}": "Resolving upstream commit",
    "git rev-list": "Enumerating candidate commits",
    "git clone": "Cloning git checkout",
    "preflight worktree": "Preparing preflight worktree",
    "preflight cleanup": "Cleaning preflight worktree",
    "deps install": "Installing dependencies",
    build: "Building",
    "ui:build": "Building UI assets",
    "ui:build (post-doctor repair)": "Restoring missing UI assets",
    "ui assets verify": "Validating UI assets",
    "openclaw doctor entry": "Checking doctor entrypoint",
    "openclaw doctor": "Running doctor checks",
    "git rev-parse HEAD (after)": "Verifying update",
    "global update": "Updating via package manager",
    "global update (omit optional)": "Retrying update without optional deps",
    "global install": "Installing global package",
};
function getStepLabel(step) {
    return STEP_LABELS[step.name] ?? step.name;
}
function inferUpdateFailureHints(result) {
    if (result.status !== "error") {
        return [];
    }
    if (result.reason === "pnpm-corepack-missing") {
        return [
            "This pnpm checkout could not auto-enable pnpm because corepack is missing.",
            "Install pnpm manually or install Node with corepack available, then rerun the update command.",
        ];
    }
    if (result.reason === "pnpm-corepack-enable-failed") {
        return [
            "This pnpm checkout could not auto-enable pnpm via corepack.",
            "Run `corepack enable` manually or install pnpm manually, then rerun the update command.",
        ];
    }
    if (result.reason === "pnpm-npm-bootstrap-failed") {
        return [
            "This pnpm checkout could not bootstrap pnpm from npm automatically.",
            "Install pnpm manually, then rerun the update command.",
        ];
    }
    if (result.reason === "preferred-manager-unavailable") {
        return [
            "This checkout requires its declared package manager and the updater could not find it.",
            "Install the missing package manager manually, then rerun the update command.",
        ];
    }
    if (result.mode !== "npm") {
        return [];
    }
    const failedStep = [...result.steps].toReversed().find((step) => step.exitCode !== 0);
    if (!failedStep) {
        return [];
    }
    const stderr = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(failedStep.stderrTail);
    const hints = [];
    if (failedStep.name.startsWith("global update") && stderr.includes("eacces")) {
        hints.push("Detected permission failure (EACCES). Re-run with a writable global prefix or sudo (for system-managed Node installs).");
        hints.push("Example: npm config set prefix ~/.local && npm i -g openclaw@latest");
    }
    if (failedStep.name.startsWith("global update") &&
        (stderr.includes("node-gyp") || stderr.includes("prebuild"))) {
        hints.push("Detected native optional dependency build failure. The updater retries with --omit=optional automatically.");
        hints.push("If it still fails: npm i -g openclaw@latest --omit=optional");
    }
    return hints;
}
function createUpdateProgress(enabled) {
    if (!enabled) {
        return {
            progress: {},
            stop: () => { },
        };
    }
    let currentSpinner = null;
    const progress = {
        onStepStart: (step) => {
            currentSpinner = (0, prompts_1.spinner)();
            currentSpinner.start(theme_js_1.theme.accent(getStepLabel(step)));
        },
        onStepComplete: (step) => {
            if (!currentSpinner) {
                return;
            }
            const label = getStepLabel(step);
            const duration = theme_js_1.theme.muted(`(${(0, format_duration_ts_1.formatDurationPrecise)(step.durationMs)})`);
            const icon = step.exitCode === 0 ? theme_js_1.theme.success("\u2713") : theme_js_1.theme.error("\u2717");
            currentSpinner.stop(`${icon} ${label} ${duration}`);
            currentSpinner = null;
            if (step.exitCode !== 0 && step.stderrTail) {
                const lines = step.stderrTail.split("\n").slice(-10);
                for (const line of lines) {
                    if (line.trim()) {
                        runtime_js_1.defaultRuntime.log(`    ${theme_js_1.theme.error(line)}`);
                    }
                }
            }
        },
    };
    return {
        progress,
        stop: () => {
            if (currentSpinner) {
                currentSpinner.stop();
                currentSpinner = null;
            }
        },
    };
}
function formatStepStatus(exitCode) {
    if (exitCode === 0) {
        return theme_js_1.theme.success("\u2713");
    }
    if (exitCode === null) {
        return theme_js_1.theme.warn("?");
    }
    return theme_js_1.theme.error("\u2717");
}
function printResult(result, opts) {
    if (opts.json) {
        runtime_js_1.defaultRuntime.writeJson(result);
        return;
    }
    const statusColor = result.status === "ok" ? theme_js_1.theme.success : result.status === "skipped" ? theme_js_1.theme.warn : theme_js_1.theme.error;
    runtime_js_1.defaultRuntime.log("");
    runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.heading("Update Result:")} ${statusColor(result.status.toUpperCase())}`);
    if (result.root) {
        runtime_js_1.defaultRuntime.log(`  Root: ${theme_js_1.theme.muted(result.root)}`);
    }
    if (result.reason) {
        runtime_js_1.defaultRuntime.log(`  Reason: ${theme_js_1.theme.muted(result.reason)}`);
    }
    if (result.before?.version || result.before?.sha) {
        const before = result.before.version ?? result.before.sha?.slice(0, 8) ?? "";
        runtime_js_1.defaultRuntime.log(`  Before: ${theme_js_1.theme.muted(before)}`);
    }
    if (result.after?.version || result.after?.sha) {
        const after = result.after.version ?? result.after.sha?.slice(0, 8) ?? "";
        runtime_js_1.defaultRuntime.log(`  After: ${theme_js_1.theme.muted(after)}`);
    }
    if (!opts.hideSteps && result.steps.length > 0) {
        runtime_js_1.defaultRuntime.log("");
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.heading("Steps:"));
        for (const step of result.steps) {
            const status = formatStepStatus(step.exitCode);
            const duration = theme_js_1.theme.muted(`(${(0, format_duration_ts_1.formatDurationPrecise)(step.durationMs)})`);
            runtime_js_1.defaultRuntime.log(`  ${status} ${step.name} ${duration}`);
            if (step.exitCode !== 0 && step.stderrTail) {
                const lines = step.stderrTail.split("\n").slice(0, 5);
                for (const line of lines) {
                    if (line.trim()) {
                        runtime_js_1.defaultRuntime.log(`      ${theme_js_1.theme.error(line)}`);
                    }
                }
            }
        }
    }
    const hints = inferUpdateFailureHints(result);
    if (hints.length > 0) {
        runtime_js_1.defaultRuntime.log("");
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.heading("Recovery hints:"));
        for (const hint of hints) {
            runtime_js_1.defaultRuntime.log(`  - ${theme_js_1.theme.warn(hint)}`);
        }
    }
    runtime_js_1.defaultRuntime.log("");
    runtime_js_1.defaultRuntime.log(`Total time: ${theme_js_1.theme.muted((0, format_duration_ts_1.formatDurationPrecise)(result.durationMs))}`);
}
