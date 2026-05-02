"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BARE_SESSION_RESET_PROMPT = void 0;
exports.resolveBareResetBootstrapFileAccess = resolveBareResetBootstrapFileAccess;
exports.resolveBareSessionResetPromptState = resolveBareSessionResetPromptState;
exports.buildBareSessionResetPrompt = buildBareSessionResetPrompt;
const bootstrap_mode_js_1 = require("../../agents/bootstrap-mode.js");
const bootstrap_prompt_js_1 = require("../../agents/bootstrap-prompt.js");
const current_time_js_1 = require("../../agents/current-time.js");
const tools_effective_inventory_js_1 = require("../../agents/tools-effective-inventory.js");
const workspace_js_1 = require("../../agents/workspace.js");
const BARE_SESSION_RESET_PROMPT_BASE = "A new session was started via /new or /reset. Execute your Session Startup sequence now - read the required files before responding to the user. If BOOTSTRAP.md exists in the provided Project Context, read it and follow its instructions first. Then greet the user in your configured persona, if one is provided. Be yourself - use your defined voice, mannerisms, and mood. Keep it to 1-3 sentences and ask what they want to do. If the runtime model differs from default_model in the system prompt, mention the default model. Do not mention internal steps, files, tools, or reasoning.";
const BARE_SESSION_RESET_PROMPT_BOOTSTRAP_PENDING = [
    "A new session was started via /new or /reset while bootstrap is still pending for this workspace.",
    ...(0, bootstrap_prompt_js_1.buildFullBootstrapPromptLines)({
        readLine: "Please read BOOTSTRAP.md from the workspace now and follow it before replying normally.",
        firstReplyLine: "Your first user-visible reply must follow BOOTSTRAP.md, not a generic greeting.",
    }),
    "If the runtime model differs from default_model in the system prompt, mention the default model only after handling BOOTSTRAP.md.",
    "Do not mention internal steps, files, tools, or reasoning.",
].join(" ");
const BARE_SESSION_RESET_PROMPT_BOOTSTRAP_LIMITED = [
    "A new session was started via /new or /reset while bootstrap is still pending for this workspace, but this run cannot safely complete the full BOOTSTRAP.md workflow here.",
    ...(0, bootstrap_prompt_js_1.buildLimitedBootstrapPromptLines)({
        introLine: "Bootstrap is still pending for this workspace, but this run cannot safely complete the full BOOTSTRAP.md workflow here.",
        nextStepLine: "Typical next steps include switching to a primary interactive run with normal workspace access or having the user complete the canonical BOOTSTRAP.md deletion afterward.",
    }).slice(1),
    "If the runtime model differs from default_model in the system prompt, mention the default model only after you have handled this limitation.",
    "Do not mention internal steps, files, tools, or reasoning.",
].join(" ");
function resolveBareResetBootstrapFileAccess(params) {
    if (!params.cfg) {
        return false;
    }
    const inventory = (0, tools_effective_inventory_js_1.resolveEffectiveToolInventory)({
        cfg: params.cfg,
        agentId: params.agentId,
        sessionKey: params.sessionKey,
        workspaceDir: params.workspaceDir,
        modelProvider: params.modelProvider,
        modelId: params.modelId,
    });
    return inventory.groups.some((group) => group.tools.some((tool) => tool.id === "read"));
}
async function resolveBareSessionResetPromptState(params) {
    const bootstrapPending = params.workspaceDir
        ? await (0, workspace_js_1.isWorkspaceBootstrapPending)(params.workspaceDir)
        : false;
    const bootstrapMode = (0, bootstrap_mode_js_1.resolveBootstrapMode)({
        bootstrapPending,
        runKind: "default",
        isInteractiveUserFacing: true,
        isPrimaryRun: params.isPrimaryRun ?? true,
        isCanonicalWorkspace: params.isCanonicalWorkspace ?? true,
        hasBootstrapFileAccess: params.hasBootstrapFileAccess ?? true,
    });
    return {
        bootstrapMode,
        prompt: buildBareSessionResetPrompt(params.cfg, params.nowMs, bootstrapMode),
        shouldPrependStartupContext: bootstrapMode === "none",
    };
}
/**
 * Build the bare session reset prompt, appending the current date/time so agents
 * know which daily memory files to read during their Session Startup sequence.
 * Without this, agents on /new or /reset guess the date from their training cutoff.
 */
function buildBareSessionResetPrompt(cfg, nowMs, bootstrapMode) {
    return (0, current_time_js_1.appendCronStyleCurrentTimeLine)(bootstrapMode === "full"
        ? BARE_SESSION_RESET_PROMPT_BOOTSTRAP_PENDING
        : bootstrapMode === "limited"
            ? BARE_SESSION_RESET_PROMPT_BOOTSTRAP_LIMITED
            : BARE_SESSION_RESET_PROMPT_BASE, cfg ?? {}, nowMs ?? Date.now());
}
/** @deprecated Use buildBareSessionResetPrompt(cfg) instead */
exports.BARE_SESSION_RESET_PROMPT = BARE_SESSION_RESET_PROMPT_BASE;
