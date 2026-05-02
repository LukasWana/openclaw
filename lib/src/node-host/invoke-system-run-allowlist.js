"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateSystemRunAllowlist = evaluateSystemRunAllowlist;
exports.resolvePlannedAllowlistArgv = resolvePlannedAllowlistArgv;
exports.resolveSystemRunExecArgv = resolveSystemRunExecArgv;
exports.applyOutputTruncation = applyOutputTruncation;
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
function evaluateSystemRunAllowlist(params) {
    if (params.shellCommand) {
        const allowlistEval = (0, exec_approvals_js_1.evaluateShellAllowlist)({
            command: params.shellCommand,
            allowlist: params.approvals.allowlist,
            safeBins: params.safeBins,
            safeBinProfiles: params.safeBinProfiles,
            cwd: params.cwd,
            env: params.env,
            trustedSafeBinDirs: params.trustedSafeBinDirs,
            skillBins: params.skillBins,
            autoAllowSkills: params.autoAllowSkills,
            platform: process.platform,
        });
        return {
            analysisOk: allowlistEval.analysisOk,
            allowlistMatches: allowlistEval.allowlistMatches,
            allowlistSatisfied: params.security === "allowlist" && allowlistEval.analysisOk
                ? allowlistEval.allowlistSatisfied
                : false,
            segments: allowlistEval.segments,
            segmentAllowlistEntries: allowlistEval.segmentAllowlistEntries,
        };
    }
    const analysis = (0, exec_approvals_js_1.analyzeArgvCommand)({ argv: params.argv, cwd: params.cwd, env: params.env });
    const allowlistEval = (0, exec_approvals_js_1.evaluateExecAllowlist)({
        analysis,
        allowlist: params.approvals.allowlist,
        safeBins: params.safeBins,
        safeBinProfiles: params.safeBinProfiles,
        cwd: params.cwd,
        trustedSafeBinDirs: params.trustedSafeBinDirs,
        skillBins: params.skillBins,
        autoAllowSkills: params.autoAllowSkills,
    });
    return {
        analysisOk: analysis.ok,
        allowlistMatches: allowlistEval.allowlistMatches,
        allowlistSatisfied: params.security === "allowlist" && analysis.ok ? allowlistEval.allowlistSatisfied : false,
        segments: analysis.segments,
        segmentAllowlistEntries: allowlistEval.segmentAllowlistEntries,
    };
}
function resolvePlannedAllowlistArgv(params) {
    if (params.security !== "allowlist" ||
        params.policy.approvedByAsk ||
        params.shellCommand ||
        !params.policy.analysisOk ||
        !params.policy.allowlistSatisfied ||
        params.segments.length !== 1) {
        return undefined;
    }
    const plannedAllowlistArgv = (0, exec_approvals_js_1.resolvePlannedSegmentArgv)(params.segments[0]);
    return plannedAllowlistArgv && plannedAllowlistArgv.length > 0 ? plannedAllowlistArgv : null;
}
function resolveSystemRunExecArgv(params) {
    let execArgv = params.plannedAllowlistArgv ?? params.argv;
    if (params.security === "allowlist" &&
        params.isWindows &&
        !params.policy.approvedByAsk &&
        params.shellCommand &&
        params.policy.analysisOk &&
        params.policy.allowlistSatisfied &&
        params.segments.length === 1 &&
        params.segments[0]?.argv.length > 0) {
        execArgv = params.segments[0].argv;
    }
    return execArgv;
}
function applyOutputTruncation(result) {
    if (!result.truncated) {
        return;
    }
    const suffix = "... (truncated)";
    if (result.stderr.trim().length > 0) {
        result.stderr = `${result.stderr}\n${suffix}`;
    }
    else {
        result.stdout = `${result.stdout}\n${suffix}`;
    }
}
