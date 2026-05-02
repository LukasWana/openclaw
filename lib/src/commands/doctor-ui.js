"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeRepairUiProtocolFreshness = maybeRepairUiProtocolFreshness;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const control_ui_assets_js_1 = require("../infra/control-ui-assets.js");
const openclaw_root_js_1 = require("../infra/openclaw-root.js");
const exec_js_1 = require("../process/exec.js");
const note_js_1 = require("../terminal/note.js");
async function maybeRepairUiProtocolFreshness(_runtime, prompter) {
    const root = await (0, openclaw_root_js_1.resolveOpenClawPackageRoot)({
        moduleUrl: import.meta.url,
        argv1: process.argv[1],
        cwd: process.cwd(),
    });
    if (!root) {
        return;
    }
    const schemaPath = node_path_1.default.join(root, "src/gateway/protocol/schema.ts");
    const uiHealth = await (0, control_ui_assets_js_1.resolveControlUiDistIndexHealth)({
        root,
        argv1: process.argv[1],
    });
    const uiIndexPath = uiHealth.indexPath ?? (0, control_ui_assets_js_1.resolveControlUiDistIndexPathForRoot)(root);
    try {
        const [schemaStats, uiStats] = await Promise.all([
            promises_1.default.stat(schemaPath).catch(() => null),
            promises_1.default.stat(uiIndexPath).catch(() => null),
        ]);
        if (schemaStats && !uiStats) {
            (0, note_js_1.note)(["- Control UI assets are missing.", "- Run: pnpm ui:build"].join("\n"), "UI");
            // In slim/docker environments we may not have the UI source tree. Trying
            // to build would fail (and spam logs), so skip the interactive repair.
            const uiSourcesPath = node_path_1.default.join(root, "ui/package.json");
            const uiSourcesExist = await promises_1.default.stat(uiSourcesPath).catch(() => null);
            if (!uiSourcesExist) {
                (0, note_js_1.note)("Skipping UI build: ui/ sources not present.", "UI");
                return;
            }
            const shouldRepair = await prompter.confirmAutoFix({
                message: "Build Control UI assets now?",
                initialValue: true,
            });
            if (shouldRepair) {
                (0, note_js_1.note)("Building Control UI assets... (this may take a moment)", "UI");
                const uiScriptPath = node_path_1.default.join(root, "scripts/ui.js");
                const buildResult = await (0, exec_js_1.runCommandWithTimeout)([process.execPath, uiScriptPath, "build"], {
                    cwd: root,
                    timeoutMs: 120000,
                    env: { ...process.env, FORCE_COLOR: "1" },
                });
                if (buildResult.code === 0) {
                    (0, note_js_1.note)("UI build complete.", "UI");
                }
                else {
                    const details = [
                        `UI build failed (exit ${buildResult.code ?? "unknown"}).`,
                        buildResult.stderr.trim() ? buildResult.stderr.trim() : null,
                    ]
                        .filter(Boolean)
                        .join("\n");
                    (0, note_js_1.note)(details, "UI");
                }
            }
            return;
        }
        if (!schemaStats || !uiStats) {
            return;
        }
        if (schemaStats.mtime > uiStats.mtime) {
            const uiMtimeIso = uiStats.mtime.toISOString();
            // Find changes since the UI build
            const gitLog = await (0, exec_js_1.runCommandWithTimeout)([
                "git",
                "-C",
                root,
                "log",
                `--since=${uiMtimeIso}`,
                "--format=%h %s",
                "src/gateway/protocol/schema.ts",
            ], { timeoutMs: 5000 }).catch(() => null);
            if (gitLog && gitLog.code === 0 && gitLog.stdout.trim()) {
                (0, note_js_1.note)(`UI assets are older than the protocol schema.\nFunctional changes since last build:\n${gitLog.stdout
                    .trim()
                    .split("\n")
                    .map((l) => `- ${l}`)
                    .join("\n")}`, "UI Freshness");
                const shouldRepair = await prompter.confirmAggressiveAutoFix({
                    message: "Rebuild UI now? (Detected protocol mismatch requiring update)",
                    initialValue: true,
                });
                if (shouldRepair) {
                    const uiSourcesPath = node_path_1.default.join(root, "ui/package.json");
                    const uiSourcesExist = await promises_1.default.stat(uiSourcesPath).catch(() => null);
                    if (!uiSourcesExist) {
                        (0, note_js_1.note)("Skipping UI rebuild: ui/ sources not present.", "UI");
                        return;
                    }
                    (0, note_js_1.note)("Rebuilding stale UI assets... (this may take a moment)", "UI");
                    // Use scripts/ui.js to build, assuming node is available as we are running in it.
                    // We use the same node executable to run the script.
                    const uiScriptPath = node_path_1.default.join(root, "scripts/ui.js");
                    const buildResult = await (0, exec_js_1.runCommandWithTimeout)([process.execPath, uiScriptPath, "build"], {
                        cwd: root,
                        timeoutMs: 120000,
                        env: { ...process.env, FORCE_COLOR: "1" },
                    });
                    if (buildResult.code === 0) {
                        (0, note_js_1.note)("UI rebuild complete.", "UI");
                    }
                    else {
                        const details = [
                            `UI rebuild failed (exit ${buildResult.code ?? "unknown"}).`,
                            buildResult.stderr.trim() ? buildResult.stderr.trim() : null,
                        ]
                            .filter(Boolean)
                            .join("\n");
                        (0, note_js_1.note)(details, "UI");
                    }
                }
            }
        }
    }
    catch {
        // If files don't exist, we can't check.
        // If git fails, we silently skip.
        // runtime.debug(`UI freshness check failed: ${String(err)}`);
    }
}
