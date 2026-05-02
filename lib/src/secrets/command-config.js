"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeCommandSecretAssignmentsFromSnapshot = analyzeCommandSecretAssignmentsFromSnapshot;
exports.collectCommandSecretAssignmentsFromSnapshot = collectCommandSecretAssignmentsFromSnapshot;
const types_secrets_js_1 = require("../config/types.secrets.js");
const path_utils_js_1 = require("./path-utils.js");
const secret_value_js_1 = require("./secret-value.js");
const target_registry_js_1 = require("./target-registry.js");
function analyzeCommandSecretAssignmentsFromSnapshot(params) {
    const defaults = params.sourceConfig.secrets?.defaults;
    const assignments = [];
    const diagnostics = [];
    const unresolved = [];
    const inactive = [];
    for (const target of (0, target_registry_js_1.discoverConfigSecretTargetsByIds)(params.sourceConfig, params.targetIds)) {
        if (params.allowedPaths && !params.allowedPaths.has(target.path)) {
            continue;
        }
        const { explicitRef, ref } = (0, types_secrets_js_1.resolveSecretInputRef)({
            value: target.value,
            refValue: target.refValue,
            defaults,
        });
        const inlineCandidateRef = explicitRef ? (0, types_secrets_js_1.coerceSecretRef)(target.value, defaults) : null;
        if (!ref) {
            continue;
        }
        const resolved = (0, path_utils_js_1.getPath)(params.resolvedConfig, target.pathSegments);
        if (!(0, secret_value_js_1.isExpectedResolvedSecretValue)(resolved, target.entry.expectedResolvedValue)) {
            if (params.inactiveRefPaths?.has(target.path)) {
                diagnostics.push(`${target.path}: secret ref is configured on an inactive surface; skipping command-time assignment.`);
                inactive.push({
                    path: target.path,
                    pathSegments: [...target.pathSegments],
                });
                continue;
            }
            unresolved.push({
                path: target.path,
                pathSegments: [...target.pathSegments],
            });
            continue;
        }
        assignments.push({
            path: target.path,
            pathSegments: [...target.pathSegments],
            value: resolved,
        });
        const hasCompetingSiblingRef = target.entry.secretShape === "sibling_ref" && explicitRef && inlineCandidateRef; // pragma: allowlist secret
        if (hasCompetingSiblingRef) {
            diagnostics.push(`${target.path}: both inline and sibling ref were present; sibling ref took precedence.`);
        }
    }
    return { assignments, diagnostics, unresolved, inactive };
}
function collectCommandSecretAssignmentsFromSnapshot(params) {
    const analyzed = analyzeCommandSecretAssignmentsFromSnapshot({
        sourceConfig: params.sourceConfig,
        resolvedConfig: params.resolvedConfig,
        targetIds: params.targetIds,
        inactiveRefPaths: params.inactiveRefPaths,
        allowedPaths: params.allowedPaths,
    });
    if (analyzed.unresolved.length > 0) {
        throw new Error(`${params.commandName}: ${analyzed.unresolved[0]?.path ?? "target"} is unresolved in the active runtime snapshot.`);
    }
    return {
        assignments: analyzed.assignments,
        diagnostics: analyzed.diagnostics,
    };
}
