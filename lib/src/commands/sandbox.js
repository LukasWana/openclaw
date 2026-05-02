"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sandboxListCommand = sandboxListCommand;
exports.sandboxRecreateCommand = sandboxRecreateCommand;
const prompts_1 = require("@clack/prompts");
const sandbox_js_1 = require("../agents/sandbox.js");
const runtime_js_1 = require("../runtime.js");
const sandbox_display_js_1 = require("./sandbox-display.js");
// --- List Command ---
async function sandboxListCommand(opts, runtime) {
    const containers = opts.browser ? [] : await (0, sandbox_js_1.listSandboxContainers)().catch(() => []);
    const browsers = opts.browser ? await (0, sandbox_js_1.listSandboxBrowsers)().catch(() => []) : [];
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, { containers, browsers });
        return;
    }
    if (opts.browser) {
        (0, sandbox_display_js_1.displayBrowsers)(browsers, runtime);
    }
    else {
        (0, sandbox_display_js_1.displayContainers)(containers, runtime);
    }
    (0, sandbox_display_js_1.displaySummary)(containers, browsers, runtime);
}
// --- Recreate Command ---
async function sandboxRecreateCommand(opts, runtime) {
    if (!validateRecreateOptions(opts, runtime)) {
        return;
    }
    const filtered = await fetchAndFilterContainers(opts);
    if (filtered.containers.length + filtered.browsers.length === 0) {
        runtime.log("No sandbox runtimes found matching the criteria.");
        return;
    }
    (0, sandbox_display_js_1.displayRecreatePreview)(filtered.containers, filtered.browsers, runtime);
    if (!opts.force && !(await confirmRecreate())) {
        runtime.log("Cancelled.");
        return;
    }
    const result = await removeContainers(filtered, runtime);
    (0, sandbox_display_js_1.displayRecreateResult)(result, runtime);
    if (result.failCount > 0) {
        runtime.exit(1);
    }
}
// --- Validation ---
function validateRecreateOptions(opts, runtime) {
    if (!opts.all && !opts.session && !opts.agent) {
        runtime.error("Please specify --all, --session <key>, or --agent <id>");
        runtime.exit(1);
        return false;
    }
    const exclusiveCount = [opts.all, opts.session, opts.agent].filter(Boolean).length;
    if (exclusiveCount > 1) {
        runtime.error("Please specify only one of: --all, --session, --agent");
        runtime.exit(1);
        return false;
    }
    return true;
}
// --- Filtering ---
async function fetchAndFilterContainers(opts) {
    const allContainers = await (0, sandbox_js_1.listSandboxContainers)().catch(() => []);
    const allBrowsers = await (0, sandbox_js_1.listSandboxBrowsers)().catch(() => []);
    let containers = opts.browser ? [] : allContainers;
    let browsers = opts.browser ? allBrowsers : [];
    if (opts.session) {
        containers = containers.filter((c) => c.sessionKey === opts.session);
        browsers = browsers.filter((b) => b.sessionKey === opts.session);
    }
    else if (opts.agent) {
        const matchesAgent = createAgentMatcher(opts.agent);
        containers = containers.filter(matchesAgent);
        browsers = browsers.filter(matchesAgent);
    }
    return { containers, browsers };
}
function createAgentMatcher(agentId) {
    const agentPrefix = `agent:${agentId}`;
    return (item) => item.sessionKey === agentPrefix || item.sessionKey.startsWith(`${agentPrefix}:`);
}
// --- Container Operations ---
async function confirmRecreate() {
    const result = await (0, prompts_1.confirm)({
        message: "This will stop and remove these containers. Continue?",
        initialValue: false,
    });
    return result !== false && result !== Symbol.for("clack:cancel");
}
async function removeContainers(filtered, runtime) {
    runtime.log("\nRemoving sandbox runtimes...\n");
    let successCount = 0;
    let failCount = 0;
    for (const container of filtered.containers) {
        const result = await removeContainer(container.containerName, sandbox_js_1.removeSandboxContainer, runtime);
        if (result.success) {
            successCount++;
        }
        else {
            failCount++;
        }
    }
    for (const browser of filtered.browsers) {
        const result = await removeContainer(browser.containerName, sandbox_js_1.removeSandboxBrowserContainer, runtime);
        if (result.success) {
            successCount++;
        }
        else {
            failCount++;
        }
    }
    return { successCount, failCount };
}
async function removeContainer(containerName, removeFn, runtime) {
    try {
        await removeFn(containerName);
        runtime.log(`✓ Removed ${containerName}`);
        return { success: true };
    }
    catch (err) {
        runtime.error(`✗ Failed to remove ${containerName}: ${String(err)}`);
        return { success: false };
    }
}
