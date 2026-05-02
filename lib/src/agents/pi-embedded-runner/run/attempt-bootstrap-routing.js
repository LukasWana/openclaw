"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldStripBootstrapFromEmbeddedContext = shouldStripBootstrapFromEmbeddedContext;
exports.resolveAttemptBootstrapRouting = resolveAttemptBootstrapRouting;
exports.resolveAttemptWorkspaceBootstrapRouting = resolveAttemptWorkspaceBootstrapRouting;
const bootstrap_mode_js_1 = require("../../bootstrap-mode.js");
const system_prompt_js_1 = require("../../system-prompt.js");
function shouldStripBootstrapFromEmbeddedContext(_params) {
    return true;
}
function resolveAttemptBootstrapRouting(params) {
    const bootstrapMode = (0, bootstrap_mode_js_1.resolveBootstrapMode)({
        bootstrapPending: params.workspaceBootstrapPending,
        runKind: params.bootstrapContextRunKind ?? "default",
        isInteractiveUserFacing: params.trigger === "user" || params.trigger === "manual",
        isPrimaryRun: params.isPrimaryRun,
        isCanonicalWorkspace: (params.isCanonicalWorkspace ?? true) &&
            params.effectiveWorkspace === params.resolvedWorkspace,
        hasBootstrapFileAccess: params.hasBootstrapFileAccess,
    });
    return {
        bootstrapMode,
        shouldStripBootstrapFromContext: shouldStripBootstrapFromEmbeddedContext({
            bootstrapMode,
        }),
        userPromptPrefixText: (0, system_prompt_js_1.buildAgentUserPromptPrefix)({
            bootstrapMode,
        }),
    };
}
async function resolveAttemptWorkspaceBootstrapRouting(params) {
    const workspaceBootstrapPending = await params.isWorkspaceBootstrapPending(params.resolvedWorkspace);
    return resolveAttemptBootstrapRouting({
        ...params,
        workspaceBootstrapPending,
    });
}
