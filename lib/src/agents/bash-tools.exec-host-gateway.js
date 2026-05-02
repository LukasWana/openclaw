"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.processGatewayAllowlist = processGatewayAllowlist;
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
const exec_inline_eval_js_1 = require("../infra/exec-inline-eval.js");
const bash_process_registry_js_1 = require("./bash-process-registry.js");
const bash_tools_exec_approval_request_js_1 = require("./bash-tools.exec-approval-request.js");
const bash_tools_exec_host_shared_js_1 = require("./bash-tools.exec-host-shared.js");
const bash_tools_exec_runtime_js_1 = require("./bash-tools.exec-runtime.js");
function hasGatewayAllowlistMiss(params) {
    return (params.hostSecurity === "allowlist" &&
        (!params.analysisOk || !params.allowlistSatisfied) &&
        !params.durableApprovalSatisfied);
}
async function processGatewayAllowlist(params) {
    const { approvals, hostSecurity, hostAsk, askFallback } = (0, bash_tools_exec_host_shared_js_1.resolveExecHostApprovalContext)({
        agentId: params.agentId,
        security: params.security,
        ask: params.ask,
        host: "gateway",
    });
    const allowlistEval = (0, exec_approvals_js_1.evaluateShellAllowlist)({
        command: params.command,
        allowlist: approvals.allowlist,
        safeBins: params.safeBins,
        safeBinProfiles: params.safeBinProfiles,
        cwd: params.workdir,
        env: params.env,
        platform: process.platform,
        trustedSafeBinDirs: params.trustedSafeBinDirs,
    });
    const allowlistMatches = allowlistEval.allowlistMatches;
    const analysisOk = allowlistEval.analysisOk;
    const allowlistSatisfied = hostSecurity === "allowlist" && analysisOk ? allowlistEval.allowlistSatisfied : false;
    const durableApprovalSatisfied = (0, exec_approvals_js_1.hasDurableExecApproval)({
        analysisOk,
        segmentAllowlistEntries: allowlistEval.segmentAllowlistEntries,
        allowlist: approvals.allowlist,
        commandText: params.command,
    });
    const inlineEvalHit = params.strictInlineEval === true
        ? (allowlistEval.segments
            .map((segment) => (0, exec_inline_eval_js_1.detectInterpreterInlineEvalArgv)(segment.resolution?.effectiveArgv ?? segment.argv))
            .find((entry) => entry !== null) ?? null)
        : null;
    if (inlineEvalHit) {
        params.warnings.push(`Warning: strict inline-eval mode requires explicit approval for ${(0, exec_inline_eval_js_1.describeInterpreterInlineEval)(inlineEvalHit)}.`);
    }
    let enforcedCommand;
    let allowlistPlanUnavailableReason = null;
    if (hostSecurity === "allowlist" && analysisOk && allowlistSatisfied) {
        const enforced = (0, exec_approvals_js_1.buildEnforcedShellCommand)({
            command: params.command,
            segments: allowlistEval.segments,
            platform: process.platform,
        });
        if (!enforced.ok || !enforced.command) {
            allowlistPlanUnavailableReason = enforced.reason ?? "unsupported platform";
        }
        else {
            enforcedCommand = enforced.command;
        }
    }
    const recordMatchedAllowlistUse = (resolvedPath) => (0, exec_approvals_js_1.recordAllowlistMatchesUse)({
        approvals: approvals.file,
        agentId: params.agentId,
        matches: allowlistMatches,
        command: params.command,
        resolvedPath,
    });
    const hasHeredocSegment = allowlistEval.segments.some((segment) => segment.argv.some((token) => token.startsWith("<<")));
    const requiresHeredocApproval = hostSecurity === "allowlist" && analysisOk && allowlistSatisfied && hasHeredocSegment;
    const requiresInlineEvalApproval = inlineEvalHit !== null;
    const requiresAllowlistPlanApproval = hostSecurity === "allowlist" &&
        analysisOk &&
        allowlistSatisfied &&
        !enforcedCommand &&
        allowlistPlanUnavailableReason !== null;
    const requiresAsk = (0, exec_approvals_js_1.requiresExecApproval)({
        ask: hostAsk,
        security: hostSecurity,
        analysisOk,
        allowlistSatisfied,
        durableApprovalSatisfied,
    }) ||
        requiresAllowlistPlanApproval ||
        requiresHeredocApproval ||
        requiresInlineEvalApproval;
    if (requiresHeredocApproval) {
        params.warnings.push("Warning: heredoc execution requires explicit approval in allowlist mode.");
    }
    if (requiresAllowlistPlanApproval) {
        params.warnings.push(`Warning: allowlist auto-execution is unavailable on ${process.platform}; explicit approval is required.`);
    }
    if (requiresAsk) {
        const requestArgs = (0, bash_tools_exec_host_shared_js_1.buildDefaultExecApprovalRequestArgs)({
            warnings: params.warnings,
            approvalRunningNoticeMs: params.approvalRunningNoticeMs,
            createApprovalSlug: bash_tools_exec_runtime_js_1.createApprovalSlug,
            turnSourceChannel: params.turnSourceChannel,
            turnSourceAccountId: params.turnSourceAccountId,
        });
        const registerGatewayApproval = async (approvalId) => await (0, bash_tools_exec_approval_request_js_1.registerExecApprovalRequestForHostOrThrow)({
            approvalId,
            command: params.command,
            env: params.requestedEnv,
            workdir: params.workdir,
            host: "gateway",
            security: hostSecurity,
            ask: hostAsk,
            ...(0, bash_tools_exec_approval_request_js_1.buildExecApprovalRequesterContext)({
                agentId: params.agentId,
                sessionKey: params.sessionKey,
            }),
            resolvedPath: (0, exec_approvals_js_1.resolveApprovalAuditCandidatePath)(allowlistEval.segments[0]?.resolution ?? null, params.workdir),
            ...(0, bash_tools_exec_approval_request_js_1.buildExecApprovalTurnSourceContext)(params),
        });
        const { approvalId, approvalSlug, warningText, expiresAtMs, preResolvedDecision, initiatingSurface, sentApproverDms, unavailableReason, } = await (0, bash_tools_exec_host_shared_js_1.createAndRegisterDefaultExecApprovalRequest)({
            ...requestArgs,
            register: registerGatewayApproval,
        });
        if ((0, bash_tools_exec_host_shared_js_1.shouldResolveExecApprovalUnavailableInline)({
            trigger: params.trigger,
            unavailableReason,
            preResolvedDecision,
        })) {
            const { baseDecision, approvedByAsk, deniedReason } = (0, bash_tools_exec_host_shared_js_1.createExecApprovalDecisionState)({
                decision: preResolvedDecision,
                askFallback,
            });
            const strictInlineEvalDecision = (0, bash_tools_exec_host_shared_js_1.enforceStrictInlineEvalApprovalBoundary)({
                baseDecision,
                approvedByAsk,
                deniedReason,
                requiresInlineEvalApproval,
            });
            if (strictInlineEvalDecision.deniedReason || !strictInlineEvalDecision.approvedByAsk) {
                throw new Error((0, bash_tools_exec_host_shared_js_1.buildHeadlessExecApprovalDeniedMessage)({
                    trigger: params.trigger,
                    host: "gateway",
                    security: hostSecurity,
                    ask: hostAsk,
                    askFallback,
                }));
            }
            recordMatchedAllowlistUse((0, exec_approvals_js_1.resolveApprovalAuditCandidatePath)(allowlistEval.segments[0]?.resolution ?? null, params.workdir));
            return {
                execCommandOverride: enforcedCommand,
                allowWithoutEnforcedCommand: enforcedCommand === undefined,
            };
        }
        const resolvedPath = (0, exec_approvals_js_1.resolveApprovalAuditCandidatePath)(allowlistEval.segments[0]?.resolution ?? null, params.workdir);
        const effectiveTimeout = typeof params.timeoutSec === "number" ? params.timeoutSec : params.defaultTimeoutSec;
        const followupTarget = (0, bash_tools_exec_host_shared_js_1.buildExecApprovalFollowupTarget)({
            approvalId,
            sessionKey: params.notifySessionKey ?? params.sessionKey,
            turnSourceChannel: params.turnSourceChannel,
            turnSourceTo: params.turnSourceTo,
            turnSourceAccountId: params.turnSourceAccountId,
            turnSourceThreadId: params.turnSourceThreadId,
        });
        void (async () => {
            const decision = await (0, bash_tools_exec_host_shared_js_1.resolveApprovalDecisionOrUndefined)({
                approvalId,
                preResolvedDecision,
                onFailure: () => void (0, bash_tools_exec_host_shared_js_1.sendExecApprovalFollowupResult)(followupTarget, `Exec denied (gateway id=${approvalId}, approval-request-failed): ${params.command}`),
            });
            if (decision === undefined) {
                return;
            }
            const { baseDecision, approvedByAsk: initialApprovedByAsk, deniedReason: initialDeniedReason, } = (0, bash_tools_exec_host_shared_js_1.createExecApprovalDecisionState)({
                decision,
                askFallback,
            });
            let approvedByAsk = initialApprovedByAsk;
            let deniedReason = initialDeniedReason;
            if (baseDecision.timedOut && askFallback === "allowlist") {
                if (!analysisOk || !allowlistSatisfied) {
                    deniedReason = "approval-timeout (allowlist-miss)";
                }
                else {
                    approvedByAsk = true;
                }
            }
            else if (decision === "allow-once") {
                approvedByAsk = true;
            }
            else if (decision === "allow-always") {
                approvedByAsk = true;
                if (!requiresInlineEvalApproval) {
                    const patterns = (0, exec_approvals_js_1.persistAllowAlwaysPatterns)({
                        approvals: approvals.file,
                        agentId: params.agentId,
                        segments: allowlistEval.segments,
                        cwd: params.workdir,
                        env: params.env,
                        platform: process.platform,
                        strictInlineEval: params.strictInlineEval === true,
                    });
                    if (patterns.length === 0) {
                        (0, exec_approvals_js_1.addDurableCommandApproval)(approvals.file, params.agentId, params.command);
                    }
                }
            }
            ({ approvedByAsk, deniedReason } = (0, bash_tools_exec_host_shared_js_1.enforceStrictInlineEvalApprovalBoundary)({
                baseDecision,
                approvedByAsk,
                deniedReason,
                requiresInlineEvalApproval,
            }));
            if (!approvedByAsk &&
                hasGatewayAllowlistMiss({
                    hostSecurity,
                    analysisOk,
                    allowlistSatisfied,
                    durableApprovalSatisfied,
                })) {
                deniedReason = deniedReason ?? "allowlist-miss";
            }
            if (deniedReason) {
                await (0, bash_tools_exec_host_shared_js_1.sendExecApprovalFollowupResult)(followupTarget, `Exec denied (gateway id=${approvalId}, ${deniedReason}): ${params.command}`);
                return;
            }
            recordMatchedAllowlistUse(resolvedPath ?? undefined);
            let run = null;
            try {
                run = await (0, bash_tools_exec_runtime_js_1.runExecProcess)({
                    command: params.command,
                    execCommand: enforcedCommand,
                    workdir: params.workdir,
                    env: params.env,
                    sandbox: undefined,
                    containerWorkdir: null,
                    usePty: params.pty,
                    warnings: params.warnings,
                    maxOutput: params.maxOutput,
                    pendingMaxOutput: params.pendingMaxOutput,
                    notifyOnExit: false,
                    notifyOnExitEmptySuccess: false,
                    scopeKey: params.scopeKey,
                    sessionKey: params.notifySessionKey ?? params.sessionKey,
                    timeoutSec: effectiveTimeout,
                });
            }
            catch {
                await (0, bash_tools_exec_host_shared_js_1.sendExecApprovalFollowupResult)(followupTarget, `Exec denied (gateway id=${approvalId}, spawn-failed): ${params.command}`);
                return;
            }
            (0, bash_process_registry_js_1.markBackgrounded)(run.session);
            const outcome = await run.promise;
            const output = (0, bash_tools_exec_runtime_js_1.normalizeNotifyOutput)((0, bash_process_registry_js_1.tail)(outcome.aggregated || "", bash_tools_exec_runtime_js_1.DEFAULT_NOTIFY_TAIL_CHARS));
            const exitLabel = outcome.timedOut ? "timeout" : `code ${outcome.exitCode ?? "?"}`;
            const summary = output
                ? `Exec finished (gateway id=${approvalId}, session=${run.session.id}, ${exitLabel})\n${output}`
                : `Exec finished (gateway id=${approvalId}, session=${run.session.id}, ${exitLabel})`;
            await (0, bash_tools_exec_host_shared_js_1.sendExecApprovalFollowupResult)(followupTarget, summary);
        })();
        return {
            pendingResult: (0, bash_tools_exec_host_shared_js_1.buildExecApprovalPendingToolResult)({
                host: "gateway",
                command: params.command,
                cwd: params.workdir,
                warningText,
                approvalId,
                approvalSlug,
                expiresAtMs,
                initiatingSurface,
                sentApproverDms,
                unavailableReason,
                allowedDecisions: (0, exec_approvals_js_1.resolveExecApprovalAllowedDecisions)({ ask: hostAsk }),
            }),
        };
    }
    if (hasGatewayAllowlistMiss({
        hostSecurity,
        analysisOk,
        allowlistSatisfied,
        durableApprovalSatisfied,
    })) {
        throw new Error("exec denied: allowlist miss");
    }
    recordMatchedAllowlistUse((0, exec_approvals_js_1.resolveApprovalAuditCandidatePath)(allowlistEval.segments[0]?.resolution ?? null, params.workdir));
    return { execCommandOverride: enforcedCommand };
}
