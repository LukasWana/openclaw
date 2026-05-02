"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeNodeHostCommand = executeNodeHostCommand;
const node_crypto_1 = __importDefault(require("node:crypto"));
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
const exec_inline_eval_js_1 = require("../infra/exec-inline-eval.js");
const node_shell_js_1 = require("../infra/node-shell.js");
const system_run_approval_context_js_1 = require("../infra/system-run-approval-context.js");
const bash_tools_exec_approval_request_js_1 = require("./bash-tools.exec-approval-request.js");
const execHostShared = __importStar(require("./bash-tools.exec-host-shared.js"));
const bash_tools_exec_runtime_js_1 = require("./bash-tools.exec-runtime.js");
const gateway_js_1 = require("./tools/gateway.js");
const nodes_utils_js_1 = require("./tools/nodes-utils.js");
async function executeNodeHostCommand(params) {
    const { hostSecurity, hostAsk, askFallback } = execHostShared.resolveExecHostApprovalContext({
        agentId: params.agentId,
        security: params.security,
        ask: params.ask,
        host: "node",
    });
    if (params.boundNode && params.requestedNode && params.boundNode !== params.requestedNode) {
        throw new Error(`exec node not allowed (bound to ${params.boundNode})`);
    }
    const nodeQuery = params.boundNode || params.requestedNode;
    const nodes = await (0, nodes_utils_js_1.listNodes)({});
    if (nodes.length === 0) {
        throw new Error("exec host=node requires a paired node (none available). This requires a companion app or node host.");
    }
    let nodeId;
    try {
        nodeId = (0, nodes_utils_js_1.resolveNodeIdFromList)(nodes, nodeQuery, !nodeQuery);
    }
    catch (err) {
        if (!nodeQuery && String(err).includes("node required")) {
            throw new Error("exec host=node requires a node id when multiple nodes are available (set tools.exec.node or exec.node).", { cause: err });
        }
        throw err;
    }
    const nodeInfo = nodes.find((entry) => entry.nodeId === nodeId);
    const supportsSystemRun = Array.isArray(nodeInfo?.commands)
        ? nodeInfo?.commands?.includes("system.run")
        : false;
    if (!supportsSystemRun) {
        throw new Error("exec host=node requires a node that supports system.run (companion app or node host).");
    }
    const argv = (0, node_shell_js_1.buildNodeShellCommand)(params.command, nodeInfo?.platform);
    const prepareRaw = await (0, gateway_js_1.callGatewayTool)("node.invoke", { timeoutMs: 15000 }, {
        nodeId,
        command: "system.run.prepare",
        params: {
            command: argv,
            rawCommand: params.command,
            ...(params.workdir != null ? { cwd: params.workdir } : {}),
            agentId: params.agentId,
            sessionKey: params.sessionKey,
        },
        idempotencyKey: node_crypto_1.default.randomUUID(),
    });
    const prepared = (0, system_run_approval_context_js_1.parsePreparedSystemRunPayload)(prepareRaw?.payload);
    if (!prepared) {
        throw new Error("invalid system.run.prepare response");
    }
    const runArgv = prepared.plan.argv;
    const runRawCommand = prepared.plan.commandText;
    const runCwd = prepared.plan.cwd ?? params.workdir;
    const runAgentId = prepared.plan.agentId ?? params.agentId;
    const runSessionKey = prepared.plan.sessionKey ?? params.sessionKey;
    const nodeEnv = params.requestedEnv ? { ...params.requestedEnv } : undefined;
    const baseAllowlistEval = (0, exec_approvals_js_1.evaluateShellAllowlist)({
        command: params.command,
        allowlist: [],
        safeBins: new Set(),
        cwd: params.workdir,
        env: params.env,
        platform: nodeInfo?.platform,
        trustedSafeBinDirs: params.trustedSafeBinDirs,
    });
    let analysisOk = baseAllowlistEval.analysisOk;
    let allowlistSatisfied = false;
    let durableApprovalSatisfied = false;
    const inlineEvalHit = params.strictInlineEval === true
        ? (baseAllowlistEval.segments
            .map((segment) => (0, exec_inline_eval_js_1.detectInterpreterInlineEvalArgv)(segment.resolution?.effectiveArgv ?? segment.argv))
            .find((entry) => entry !== null) ?? null)
        : null;
    if (inlineEvalHit) {
        params.warnings.push(`Warning: strict inline-eval mode requires explicit approval for ${(0, exec_inline_eval_js_1.describeInterpreterInlineEval)(inlineEvalHit)}.`);
    }
    if ((hostAsk === "always" || hostSecurity === "allowlist") && analysisOk) {
        try {
            const approvalsSnapshot = await (0, gateway_js_1.callGatewayTool)("exec.approvals.node.get", { timeoutMs: 10000 }, { nodeId });
            const approvalsFile = approvalsSnapshot && typeof approvalsSnapshot === "object"
                ? approvalsSnapshot.file
                : undefined;
            if (approvalsFile && typeof approvalsFile === "object") {
                const resolved = (0, exec_approvals_js_1.resolveExecApprovalsFromFile)({
                    file: approvalsFile,
                    agentId: params.agentId,
                    overrides: { security: "full" },
                });
                // Allowlist-only precheck; safe bins are node-local and may diverge.
                const allowlistEval = (0, exec_approvals_js_1.evaluateShellAllowlist)({
                    command: params.command,
                    allowlist: resolved.allowlist,
                    safeBins: new Set(),
                    cwd: params.workdir,
                    env: params.env,
                    platform: nodeInfo?.platform,
                    trustedSafeBinDirs: params.trustedSafeBinDirs,
                });
                durableApprovalSatisfied = (0, exec_approvals_js_1.hasDurableExecApproval)({
                    analysisOk: allowlistEval.analysisOk,
                    segmentAllowlistEntries: allowlistEval.segmentAllowlistEntries,
                    allowlist: resolved.allowlist,
                    commandText: runRawCommand,
                });
                allowlistSatisfied = allowlistEval.allowlistSatisfied;
                analysisOk = allowlistEval.analysisOk;
            }
        }
        catch {
            // Fall back to requiring approval if node approvals cannot be fetched.
        }
    }
    const requiresAsk = (0, exec_approvals_js_1.requiresExecApproval)({
        ask: hostAsk,
        security: hostSecurity,
        analysisOk,
        allowlistSatisfied,
        durableApprovalSatisfied,
    }) || inlineEvalHit !== null;
    const invokeTimeoutMs = Math.max(10000, (typeof params.timeoutSec === "number" ? params.timeoutSec : params.defaultTimeoutSec) * 1000 +
        5000);
    const buildInvokeParams = (approvedByAsk, approvalDecision, runId, suppressNotifyOnExit) => ({
        nodeId,
        command: "system.run",
        params: {
            command: runArgv,
            rawCommand: runRawCommand,
            systemRunPlan: prepared.plan,
            cwd: runCwd,
            env: nodeEnv,
            timeoutMs: typeof params.timeoutSec === "number" ? params.timeoutSec * 1000 : undefined,
            agentId: runAgentId,
            sessionKey: runSessionKey,
            approved: approvedByAsk,
            approvalDecision: approvalDecision === "allow-always" && inlineEvalHit !== null
                ? "allow-once"
                : (approvalDecision ?? undefined),
            runId: runId ?? undefined,
            suppressNotifyOnExit: suppressNotifyOnExit === true ? true : undefined,
        },
        idempotencyKey: node_crypto_1.default.randomUUID(),
    });
    let inlineApprovedByAsk = false;
    let inlineApprovalDecision = null;
    let inlineApprovalId;
    if (requiresAsk) {
        const requestArgs = execHostShared.buildDefaultExecApprovalRequestArgs({
            warnings: params.warnings,
            approvalRunningNoticeMs: params.approvalRunningNoticeMs,
            createApprovalSlug: bash_tools_exec_runtime_js_1.createApprovalSlug,
            turnSourceChannel: params.turnSourceChannel,
            turnSourceAccountId: params.turnSourceAccountId,
        });
        const registerNodeApproval = async (approvalId) => await (0, bash_tools_exec_approval_request_js_1.registerExecApprovalRequestForHostOrThrow)({
            approvalId,
            systemRunPlan: prepared.plan,
            env: nodeEnv,
            workdir: runCwd,
            host: "node",
            nodeId,
            security: hostSecurity,
            ask: hostAsk,
            ...(0, bash_tools_exec_approval_request_js_1.buildExecApprovalRequesterContext)({
                agentId: runAgentId,
                sessionKey: runSessionKey,
            }),
            ...(0, bash_tools_exec_approval_request_js_1.buildExecApprovalTurnSourceContext)(params),
        });
        const { approvalId, approvalSlug, warningText, expiresAtMs, preResolvedDecision, initiatingSurface, sentApproverDms, unavailableReason, } = await execHostShared.createAndRegisterDefaultExecApprovalRequest({
            ...requestArgs,
            register: registerNodeApproval,
        });
        if (execHostShared.shouldResolveExecApprovalUnavailableInline({
            trigger: params.trigger,
            unavailableReason,
            preResolvedDecision,
        })) {
            const { baseDecision, approvedByAsk, deniedReason } = execHostShared.createExecApprovalDecisionState({
                decision: preResolvedDecision,
                askFallback,
            });
            const strictInlineEvalDecision = execHostShared.enforceStrictInlineEvalApprovalBoundary({
                baseDecision,
                approvedByAsk,
                deniedReason,
                requiresInlineEvalApproval: inlineEvalHit !== null,
            });
            if (strictInlineEvalDecision.deniedReason || !strictInlineEvalDecision.approvedByAsk) {
                throw new Error(execHostShared.buildHeadlessExecApprovalDeniedMessage({
                    trigger: params.trigger,
                    host: "node",
                    security: hostSecurity,
                    ask: hostAsk,
                    askFallback,
                }));
            }
            inlineApprovedByAsk = strictInlineEvalDecision.approvedByAsk;
            inlineApprovalDecision = strictInlineEvalDecision.approvedByAsk ? "allow-once" : null;
            inlineApprovalId = approvalId;
        }
        else {
            const followupTarget = execHostShared.buildExecApprovalFollowupTarget({
                approvalId,
                sessionKey: params.notifySessionKey ?? params.sessionKey,
                turnSourceChannel: params.turnSourceChannel,
                turnSourceTo: params.turnSourceTo,
                turnSourceAccountId: params.turnSourceAccountId,
                turnSourceThreadId: params.turnSourceThreadId,
            });
            void (async () => {
                const decision = await execHostShared.resolveApprovalDecisionOrUndefined({
                    approvalId,
                    preResolvedDecision,
                    onFailure: () => void execHostShared.sendExecApprovalFollowupResult(followupTarget, `Exec denied (node=${nodeId} id=${approvalId}, approval-request-failed): ${params.command}`),
                });
                if (decision === undefined) {
                    return;
                }
                const { baseDecision, approvedByAsk: initialApprovedByAsk, deniedReason: initialDeniedReason, } = execHostShared.createExecApprovalDecisionState({
                    decision,
                    askFallback,
                });
                let approvedByAsk = initialApprovedByAsk;
                let approvalDecision = null;
                let deniedReason = initialDeniedReason;
                if (baseDecision.timedOut && askFallback === "full" && approvedByAsk) {
                    approvalDecision = "allow-once";
                }
                else if (decision === "allow-once") {
                    approvedByAsk = true;
                    approvalDecision = "allow-once";
                }
                else if (decision === "allow-always") {
                    approvedByAsk = true;
                    approvalDecision = "allow-always";
                }
                ({ approvedByAsk, deniedReason } = execHostShared.enforceStrictInlineEvalApprovalBoundary({
                    baseDecision,
                    approvedByAsk,
                    deniedReason,
                    requiresInlineEvalApproval: inlineEvalHit !== null,
                }));
                if (deniedReason) {
                    approvalDecision = null;
                }
                if (deniedReason) {
                    await execHostShared.sendExecApprovalFollowupResult(followupTarget, `Exec denied (node=${nodeId} id=${approvalId}, ${deniedReason}): ${params.command}`);
                    return;
                }
                try {
                    const raw = await (0, gateway_js_1.callGatewayTool)("node.invoke", { timeoutMs: invokeTimeoutMs }, buildInvokeParams(approvedByAsk, approvalDecision, approvalId, true));
                    const payload = raw?.payload && typeof raw.payload === "object"
                        ? raw.payload
                        : {};
                    const combined = [payload.stdout, payload.stderr, payload.error]
                        .filter(Boolean)
                        .join("\n");
                    const output = (0, bash_tools_exec_runtime_js_1.normalizeNotifyOutput)(combined.slice(-bash_tools_exec_runtime_js_1.DEFAULT_NOTIFY_TAIL_CHARS));
                    const exitLabel = payload.timedOut ? "timeout" : `code ${payload.exitCode ?? "?"}`;
                    const summary = output
                        ? `Exec finished (node=${nodeId} id=${approvalId}, ${exitLabel})\n${output}`
                        : `Exec finished (node=${nodeId} id=${approvalId}, ${exitLabel})`;
                    await execHostShared.sendExecApprovalFollowupResult(followupTarget, summary);
                }
                catch {
                    await execHostShared.sendExecApprovalFollowupResult(followupTarget, `Exec denied (node=${nodeId} id=${approvalId}, invoke-failed): ${params.command}`);
                }
            })();
            return execHostShared.buildExecApprovalPendingToolResult({
                host: "node",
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
                nodeId,
            });
        }
    }
    const startedAt = Date.now();
    const raw = await (0, gateway_js_1.callGatewayTool)("node.invoke", { timeoutMs: invokeTimeoutMs }, buildInvokeParams(inlineApprovedByAsk, inlineApprovalDecision, inlineApprovalId));
    const payload = raw && typeof raw === "object" ? raw.payload : undefined;
    const payloadObj = payload && typeof payload === "object" ? payload : {};
    const stdout = typeof payloadObj.stdout === "string" ? payloadObj.stdout : "";
    const stderr = typeof payloadObj.stderr === "string" ? payloadObj.stderr : "";
    const errorText = typeof payloadObj.error === "string" ? payloadObj.error : "";
    const success = typeof payloadObj.success === "boolean" ? payloadObj.success : false;
    const exitCode = typeof payloadObj.exitCode === "number" ? payloadObj.exitCode : null;
    return {
        content: [
            {
                type: "text",
                text: stdout || stderr || errorText || "",
            },
        ],
        details: {
            status: success ? "completed" : "failed",
            exitCode,
            durationMs: Date.now() - startedAt,
            aggregated: [stdout, stderr, errorText].filter(Boolean).join("\n"),
            cwd: params.workdir,
        },
    };
}
