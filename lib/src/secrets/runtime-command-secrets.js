"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCommandSecretsFromActiveRuntimeSnapshot = resolveCommandSecretsFromActiveRuntimeSnapshot;
const command_config_js_1 = require("./command-config.js");
const runtime_js_1 = require("./runtime.js");
function resolveCommandSecretsFromActiveRuntimeSnapshot(params) {
    const activeSnapshot = (0, runtime_js_1.getActiveSecretsRuntimeSnapshot)();
    if (!activeSnapshot) {
        throw new Error("Secrets runtime snapshot is not active.");
    }
    if (params.targetIds.size === 0) {
        return { assignments: [], diagnostics: [], inactiveRefPaths: [] };
    }
    const inactiveRefPaths = [
        ...new Set(activeSnapshot.warnings
            .filter((warning) => warning.code === "SECRETS_REF_IGNORED_INACTIVE_SURFACE")
            .map((warning) => warning.path)),
    ];
    const resolved = (0, command_config_js_1.collectCommandSecretAssignmentsFromSnapshot)({
        sourceConfig: activeSnapshot.sourceConfig,
        resolvedConfig: activeSnapshot.config,
        commandName: params.commandName,
        targetIds: params.targetIds,
        inactiveRefPaths: new Set(inactiveRefPaths),
    });
    return {
        assignments: resolved.assignments,
        diagnostics: resolved.diagnostics,
        inactiveRefPaths,
    };
}
