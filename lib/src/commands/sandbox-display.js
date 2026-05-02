"use strict";
/**
 * Display utilities for sandbox CLI
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.displayContainers = displayContainers;
exports.displayBrowsers = displayBrowsers;
exports.displaySummary = displaySummary;
exports.displayRecreatePreview = displayRecreatePreview;
exports.displayRecreateResult = displayRecreateResult;
const command_format_js_1 = require("../cli/command-format.js");
const format_duration_ts_1 = require("../infra/format-time/format-duration.ts");
const sandbox_formatters_js_1 = require("./sandbox-formatters.js");
function displayItems(items, config, runtime) {
    if (items.length === 0) {
        runtime.log(config.emptyMessage);
        return;
    }
    runtime.log(`\n${config.title}\n`);
    for (const item of items) {
        config.renderItem(item, runtime);
    }
}
function displayContainers(containers, runtime) {
    displayItems(containers, {
        emptyMessage: "No sandbox runtimes found.",
        title: "📦 Sandbox Runtimes:",
        renderItem: (container, rt) => {
            rt.log(`  ${container.runtimeLabel ?? container.containerName}`);
            rt.log(`    Status:  ${(0, sandbox_formatters_js_1.formatStatus)(container.running)}`);
            rt.log(`    ${container.configLabelKind ?? "Image"}:   ${container.image} ${(0, sandbox_formatters_js_1.formatImageMatch)(container.imageMatch)}`);
            rt.log(`    Backend: ${container.backendId ?? "docker"}`);
            rt.log(`    Age:     ${(0, format_duration_ts_1.formatDurationCompact)(Date.now() - container.createdAtMs, { spaced: true }) ?? "0s"}`);
            rt.log(`    Idle:    ${(0, format_duration_ts_1.formatDurationCompact)(Date.now() - container.lastUsedAtMs, { spaced: true }) ?? "0s"}`);
            rt.log(`    Session: ${container.sessionKey}`);
            rt.log("");
        },
    }, runtime);
}
function displayBrowsers(browsers, runtime) {
    displayItems(browsers, {
        emptyMessage: "No sandbox browser containers found.",
        title: "🌐 Sandbox Browser Containers:",
        renderItem: (browser, rt) => {
            rt.log(`  ${browser.containerName}`);
            rt.log(`    Status:  ${(0, sandbox_formatters_js_1.formatStatus)(browser.running)}`);
            rt.log(`    Image:   ${browser.image} ${(0, sandbox_formatters_js_1.formatImageMatch)(browser.imageMatch)}`);
            rt.log(`    CDP:     ${browser.cdpPort}`);
            if (browser.noVncPort) {
                rt.log(`    noVNC:   ${browser.noVncPort}`);
            }
            rt.log(`    Age:     ${(0, format_duration_ts_1.formatDurationCompact)(Date.now() - browser.createdAtMs, { spaced: true }) ?? "0s"}`);
            rt.log(`    Idle:    ${(0, format_duration_ts_1.formatDurationCompact)(Date.now() - browser.lastUsedAtMs, { spaced: true }) ?? "0s"}`);
            rt.log(`    Session: ${browser.sessionKey}`);
            rt.log("");
        },
    }, runtime);
}
function displaySummary(containers, browsers, runtime) {
    const totalCount = containers.length + browsers.length;
    const runningCount = containers.filter((c) => c.running).length + browsers.filter((b) => b.running).length;
    const mismatchCount = containers.filter((c) => !c.imageMatch).length + browsers.filter((b) => !b.imageMatch).length;
    runtime.log(`Total: ${totalCount} (${runningCount} running)`);
    if (mismatchCount > 0) {
        runtime.log(`\n⚠️  ${mismatchCount} runtime(s) with config mismatch detected.`);
        runtime.log(`   Run '${(0, command_format_js_1.formatCliCommand)("openclaw sandbox recreate --all")}' to update all runtimes.`);
    }
}
function displayRecreatePreview(containers, browsers, runtime) {
    runtime.log("\nSandbox runtimes to be recreated:\n");
    if (containers.length > 0) {
        runtime.log("📦 Sandbox Runtimes:");
        for (const container of containers) {
            runtime.log(`  - ${container.runtimeLabel ?? container.containerName} [${container.backendId ?? "docker"}] (${(0, sandbox_formatters_js_1.formatSimpleStatus)(container.running)})`);
        }
    }
    if (browsers.length > 0) {
        runtime.log("\n🌐 Browser Containers:");
        for (const browser of browsers) {
            runtime.log(`  - ${browser.containerName} (${(0, sandbox_formatters_js_1.formatSimpleStatus)(browser.running)})`);
        }
    }
    const total = containers.length + browsers.length;
    runtime.log(`\nTotal: ${total} runtime(s)`);
}
function displayRecreateResult(result, runtime) {
    runtime.log(`\nDone: ${result.successCount} removed, ${result.failCount} failed`);
    if (result.successCount > 0) {
        runtime.log("\nRuntimes will be automatically recreated when the agent is next used.");
    }
}
