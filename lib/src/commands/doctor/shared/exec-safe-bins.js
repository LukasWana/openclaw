"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanExecSafeBinCoverage = scanExecSafeBinCoverage;
exports.scanExecSafeBinTrustedDirHints = scanExecSafeBinTrustedDirHints;
exports.collectExecSafeBinCoverageWarnings = collectExecSafeBinCoverageWarnings;
exports.collectExecSafeBinTrustedDirHintWarnings = collectExecSafeBinTrustedDirHintWarnings;
exports.maybeRepairExecSafeBinProfiles = maybeRepairExecSafeBinProfiles;
const exec_command_resolution_js_1 = require("../../../infra/exec-command-resolution.js");
const exec_safe_bin_runtime_policy_js_1 = require("../../../infra/exec-safe-bin-runtime-policy.js");
const exec_safe_bin_semantics_js_1 = require("../../../infra/exec-safe-bin-semantics.js");
const exec_safe_bin_trust_js_1 = require("../../../infra/exec-safe-bin-trust.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const ansi_js_1 = require("../../../terminal/ansi.js");
const object_js_1 = require("./object.js");
function normalizeConfiguredSafeBins(entries) {
    if (!Array.isArray(entries)) {
        return [];
    }
    return Array.from(new Set(entries
        .map((entry) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry) ?? "")
        .filter((entry) => entry.length > 0))).toSorted();
}
function normalizeConfiguredTrustedSafeBinDirs(entries) {
    if (!Array.isArray(entries)) {
        return [];
    }
    return (0, exec_safe_bin_trust_js_1.normalizeTrustedSafeBinDirs)(entries.filter((entry) => typeof entry === "string"));
}
function collectExecSafeBinScopes(cfg) {
    const scopes = [];
    const globalExec = (0, object_js_1.asObjectRecord)(cfg.tools?.exec);
    const globalTrustedDirs = normalizeConfiguredTrustedSafeBinDirs(globalExec?.safeBinTrustedDirs);
    if (globalExec) {
        const safeBins = normalizeConfiguredSafeBins(globalExec.safeBins);
        if (safeBins.length > 0) {
            scopes.push({
                scopePath: "tools.exec",
                safeBins,
                exec: globalExec,
                mergedProfiles: (0, exec_safe_bin_runtime_policy_js_1.resolveMergedSafeBinProfileFixtures)({
                    global: globalExec,
                }) ?? {},
                trustedSafeBinDirs: (0, exec_safe_bin_trust_js_1.getTrustedSafeBinDirs)({
                    extraDirs: globalTrustedDirs,
                }),
            });
        }
    }
    const agents = Array.isArray(cfg.agents?.list) ? cfg.agents.list : [];
    for (const agent of agents) {
        if (!agent || typeof agent !== "object" || typeof agent.id !== "string") {
            continue;
        }
        const agentExec = (0, object_js_1.asObjectRecord)(agent.tools?.exec);
        if (!agentExec) {
            continue;
        }
        const safeBins = normalizeConfiguredSafeBins(agentExec.safeBins);
        if (safeBins.length === 0) {
            continue;
        }
        scopes.push({
            scopePath: `agents.list.${agent.id}.tools.exec`,
            safeBins,
            exec: agentExec,
            mergedProfiles: (0, exec_safe_bin_runtime_policy_js_1.resolveMergedSafeBinProfileFixtures)({
                global: globalExec,
                local: agentExec,
            }) ?? {},
            trustedSafeBinDirs: (0, exec_safe_bin_trust_js_1.getTrustedSafeBinDirs)({
                extraDirs: [
                    ...globalTrustedDirs,
                    ...normalizeConfiguredTrustedSafeBinDirs(agentExec.safeBinTrustedDirs),
                ],
            }),
        });
    }
    return scopes;
}
function scanExecSafeBinCoverage(cfg) {
    const hits = [];
    for (const scope of collectExecSafeBinScopes(cfg)) {
        const interpreterBins = new Set((0, exec_safe_bin_runtime_policy_js_1.listInterpreterLikeSafeBins)(scope.safeBins));
        for (const bin of scope.safeBins) {
            if (scope.mergedProfiles[bin]) {
                continue;
            }
            hits.push({
                scopePath: scope.scopePath,
                bin,
                kind: "missingProfile",
                isInterpreter: interpreterBins.has(bin),
            });
        }
        for (const hit of (0, exec_safe_bin_semantics_js_1.listRiskyConfiguredSafeBins)(scope.safeBins)) {
            hits.push({
                scopePath: scope.scopePath,
                bin: hit.bin,
                kind: "riskySemantics",
                warning: hit.warning,
            });
        }
    }
    return hits;
}
function scanExecSafeBinTrustedDirHints(cfg) {
    const hits = [];
    for (const scope of collectExecSafeBinScopes(cfg)) {
        for (const bin of scope.safeBins) {
            const resolution = (0, exec_command_resolution_js_1.resolveCommandResolutionFromArgv)([bin]);
            if (!resolution?.execution.resolvedPath) {
                continue;
            }
            if ((0, exec_safe_bin_trust_js_1.isTrustedSafeBinPath)({
                resolvedPath: resolution.execution.resolvedPath,
                trustedDirs: scope.trustedSafeBinDirs,
            })) {
                continue;
            }
            hits.push({
                scopePath: scope.scopePath,
                bin,
                resolvedPath: resolution.execution.resolvedPath,
            });
        }
    }
    return hits;
}
function collectExecSafeBinCoverageWarnings(params) {
    if (params.hits.length === 0) {
        return [];
    }
    const interpreterHits = params.hits.filter((hit) => hit.kind === "missingProfile" && hit.isInterpreter);
    const customHits = params.hits.filter((hit) => hit.kind === "missingProfile" && !hit.isInterpreter);
    const riskyHits = params.hits.filter((hit) => hit.kind === "riskySemantics");
    const lines = [];
    if (interpreterHits.length > 0) {
        for (const hit of interpreterHits.slice(0, 5)) {
            lines.push(`- ${(0, ansi_js_1.sanitizeForLog)(hit.scopePath)}.safeBins includes interpreter/runtime '${(0, ansi_js_1.sanitizeForLog)(hit.bin)}' without profile.`);
        }
        if (interpreterHits.length > 5) {
            lines.push(`- ${interpreterHits.length - 5} more interpreter/runtime safeBins entries are missing profiles.`);
        }
    }
    if (customHits.length > 0) {
        for (const hit of customHits.slice(0, 5)) {
            lines.push(`- ${(0, ansi_js_1.sanitizeForLog)(hit.scopePath)}.safeBins entry '${(0, ansi_js_1.sanitizeForLog)(hit.bin)}' is missing safeBinProfiles.${(0, ansi_js_1.sanitizeForLog)(hit.bin)}.`);
        }
        if (customHits.length > 5) {
            lines.push(`- ${customHits.length - 5} more custom safeBins entries are missing profiles.`);
        }
    }
    if (riskyHits.length > 0) {
        for (const hit of riskyHits.slice(0, 5)) {
            lines.push(`- ${(0, ansi_js_1.sanitizeForLog)(hit.scopePath)}.safeBins includes '${(0, ansi_js_1.sanitizeForLog)(hit.bin)}': ${(0, ansi_js_1.sanitizeForLog)(hit.warning ?? "prefer explicit allowlist entries or approval-gated runs.")}`);
        }
        if (riskyHits.length > 5) {
            lines.push(`- ${riskyHits.length - 5} more safeBins entries should not use the low-risk safeBins fast path.`);
        }
    }
    lines.push(`- Run "${params.doctorFixCommand}" to scaffold missing custom safeBinProfiles entries.`);
    return lines;
}
function collectExecSafeBinTrustedDirHintWarnings(hits) {
    if (hits.length === 0) {
        return [];
    }
    const lines = hits
        .slice(0, 5)
        .map((hit) => `- ${(0, ansi_js_1.sanitizeForLog)(hit.scopePath)}.safeBins entry '${(0, ansi_js_1.sanitizeForLog)(hit.bin)}' resolves to '${(0, ansi_js_1.sanitizeForLog)(hit.resolvedPath)}' outside trusted safe-bin dirs.`);
    if (hits.length > 5) {
        lines.push(`- ${hits.length - 5} more safeBins entries resolve outside trusted safe-bin dirs.`);
    }
    lines.push("- If intentional, add the binary directory to tools.exec.safeBinTrustedDirs (global or agent scope).");
    return lines;
}
function maybeRepairExecSafeBinProfiles(cfg) {
    const next = structuredClone(cfg);
    const changes = [];
    const warnings = [];
    for (const scope of collectExecSafeBinScopes(next)) {
        const interpreterBins = new Set((0, exec_safe_bin_runtime_policy_js_1.listInterpreterLikeSafeBins)(scope.safeBins));
        for (const hit of (0, exec_safe_bin_semantics_js_1.listRiskyConfiguredSafeBins)(scope.safeBins)) {
            warnings.push(`- ${scope.scopePath}.safeBins includes '${hit.bin}': ${hit.warning}`);
        }
        const missingBins = scope.safeBins.filter((bin) => !scope.mergedProfiles[bin]);
        if (missingBins.length === 0) {
            continue;
        }
        const profileHolder = (0, object_js_1.asObjectRecord)(scope.exec.safeBinProfiles) ?? (scope.exec.safeBinProfiles = {});
        for (const bin of missingBins) {
            if (interpreterBins.has(bin)) {
                warnings.push(`- ${scope.scopePath}.safeBins includes interpreter/runtime '${bin}' without profile; remove it from safeBins or use explicit allowlist entries.`);
                continue;
            }
            if (profileHolder[bin] !== undefined) {
                continue;
            }
            profileHolder[bin] = {};
            changes.push(`- ${scope.scopePath}.safeBinProfiles.${bin}: added scaffold profile {} (review and tighten flags/positionals).`);
        }
    }
    if (changes.length === 0 && warnings.length === 0) {
        return { config: cfg, changes: [], warnings: [] };
    }
    return { config: next, changes, warnings };
}
