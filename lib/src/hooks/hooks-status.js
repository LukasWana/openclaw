"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildWorkspaceHookStatus = buildWorkspaceHookStatus;
const node_path_1 = __importDefault(require("node:path"));
const entry_status_js_1 = require("../shared/entry-status.js");
const utils_js_1 = require("../utils.js");
const config_js_1 = require("./config.js");
const policy_js_1 = require("./policy.js");
const workspace_js_1 = require("./workspace.js");
function resolveHookKey(entry) {
    return entry.metadata?.hookKey ?? entry.hook.name;
}
function normalizeInstallOptions(entry) {
    const install = entry.metadata?.install ?? [];
    if (install.length === 0) {
        return [];
    }
    // For hooks, we just list all install options
    return install.map((spec, index) => {
        const id = (spec.id ?? `${spec.kind}-${index}`).trim();
        const bins = spec.bins ?? [];
        let label = (spec.label ?? "").trim();
        if (!label) {
            if (spec.kind === "bundled") {
                label = "Bundled with OpenClaw";
            }
            else if (spec.kind === "npm" && spec.package) {
                label = `Install ${spec.package} (npm)`;
            }
            else if (spec.kind === "git" && spec.repository) {
                label = `Install from ${spec.repository}`;
            }
            else {
                label = "Run installer";
            }
        }
        return { id, kind: spec.kind, label, bins };
    });
}
function buildHookStatus(entry, config, eligibility) {
    const hookKey = resolveHookKey(entry);
    const hookConfig = (0, policy_js_1.resolveHookConfig)(config, hookKey);
    const managedByPlugin = entry.hook.source === "openclaw-plugin";
    const enableState = (0, policy_js_1.resolveHookEnableState)({ entry, config, hookConfig });
    const always = entry.metadata?.always === true;
    const events = entry.metadata?.events ?? [];
    const isEnvSatisfied = (envName) => Boolean(process.env[envName] || hookConfig?.env?.[envName]);
    const isConfigSatisfied = (pathStr) => (0, config_js_1.isConfigPathTruthy)(config, pathStr);
    const { emoji, homepage, required, missing, requirementsSatisfied, configChecks } = (0, entry_status_js_1.evaluateEntryRequirementsForCurrentPlatform)({
        always,
        entry,
        hasLocalBin: config_js_1.hasBinary,
        remote: eligibility?.remote,
        isEnvSatisfied,
        isConfigSatisfied,
    });
    const enabledByConfig = enableState.enabled;
    const loadable = enabledByConfig && requirementsSatisfied;
    const blockedReason = enableState.reason ?? (requirementsSatisfied ? undefined : "missing requirements");
    return {
        name: entry.hook.name,
        description: entry.hook.description,
        source: entry.hook.source,
        pluginId: entry.hook.pluginId,
        filePath: entry.hook.filePath,
        baseDir: entry.hook.baseDir,
        handlerPath: entry.hook.handlerPath,
        hookKey,
        emoji,
        homepage,
        events,
        always,
        enabledByConfig,
        requirementsSatisfied,
        loadable,
        blockedReason,
        managedByPlugin,
        requirements: required,
        missing,
        configChecks,
        install: normalizeInstallOptions(entry),
    };
}
function buildWorkspaceHookStatus(workspaceDir, opts) {
    const managedHooksDir = opts?.managedHooksDir ?? node_path_1.default.join(utils_js_1.CONFIG_DIR, "hooks");
    const hookEntries = (0, policy_js_1.resolveHookEntries)(opts?.entries ?? (0, workspace_js_1.loadWorkspaceHookEntries)(workspaceDir, opts));
    return {
        workspaceDir,
        managedHooksDir,
        hooks: hookEntries.map((entry) => buildHookStatus(entry, opts?.config, opts?.eligibility)),
    };
}
