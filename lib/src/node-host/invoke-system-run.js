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
exports.buildSystemRunApprovalPlan = exports.formatSystemRunAllowlistMissMessage = void 0;
exports.handleSystemRunInvoke = handleSystemRunInvoke;
const node_crypto_1 = __importDefault(require("node:crypto"));
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
const exec_inline_eval_js_1 = require("../infra/exec-inline-eval.js");
const exec_safe_bin_runtime_policy_js_1 = require("../infra/exec-safe-bin-runtime-policy.js");
const exec_wrapper_resolution_js_1 = require("../infra/exec-wrapper-resolution.js");
const host_env_security_js_1 = require("../infra/host-env-security.js");
const system_run_approval_binding_js_1 = require("../infra/system-run-approval-binding.js");
const system_run_command_js_1 = require("../infra/system-run-command.js");
const logger_js_1 = require("../logger.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const exec_policy_js_1 = require("./exec-policy.js");
const invoke_system_run_allowlist_js_1 = require("./invoke-system-run-allowlist.js");
const invoke_system_run_plan_js_1 = require("./invoke-system-run-plan.js");
const safeBinTrustedDirWarningCache = new Set();
const APPROVAL_CWD_DRIFT_DENIED_MESSAGE = "SYSTEM_RUN_DENIED: approval cwd changed before execution";
const APPROVAL_SCRIPT_OPERAND_BINDING_DENIED_MESSAGE = "SYSTEM_RUN_DENIED: approval missing script operand binding";
const APPROVAL_SCRIPT_OPERAND_DRIFT_DENIED_MESSAGE = "SYSTEM_RUN_DENIED: approval script operand changed before execution";
function warnWritableTrustedDirOnce(message) {
    if (safeBinTrustedDirWarningCache.has(message)) {
        return;
    }
    safeBinTrustedDirWarningCache.add(message);
    (0, logger_js_1.logWarn)(message);
}
function normalizeDeniedReason(reason) {
    switch (reason) {
        case "security=deny":
        case "approval-required":
        case "allowlist-miss":
        case "execution-plan-miss":
        case "companion-unavailable":
        case "permission:screenRecording":
            return reason;
        default:
            return "approval-required";
    }
}
function resolveAgentExecConfig(cfg, agentId) {
    if (!agentId) {
        return undefined;
    }
    const normalizedAgentId = (0, session_key_js_1.normalizeAgentId)(agentId);
    const entry = cfg.agents?.list?.find((candidate) => candidate !== null &&
        typeof candidate === "object" &&
        (0, session_key_js_1.normalizeAgentId)(candidate.id) === normalizedAgentId);
    return entry?.tools?.exec;
}
async function loadSystemRunConfig(opts) {
    if (opts.loadConfig) {
        return opts.loadConfig();
    }
    const { loadConfig } = await Promise.resolve().then(() => __importStar(require("../config/config.js")));
    return loadConfig();
}
async function sendSystemRunDenied(opts, execution, params) {
    await opts.sendNodeEvent(opts.client, "exec.denied", opts.buildExecEventPayload({
        sessionKey: execution.sessionKey,
        runId: execution.runId,
        host: "node",
        command: execution.commandText,
        reason: params.reason,
        suppressNotifyOnExit: execution.suppressNotifyOnExit,
    }));
    await opts.sendInvokeResult({
        ok: false,
        error: { code: "UNAVAILABLE", message: params.message },
    });
}
async function sendSystemRunCompleted(opts, execution, result, payloadJSON) {
    await opts.sendExecFinishedEvent({
        sessionKey: execution.sessionKey,
        runId: execution.runId,
        commandText: execution.commandText,
        result,
        suppressNotifyOnExit: execution.suppressNotifyOnExit,
    });
    await opts.sendInvokeResult({
        ok: true,
        payloadJSON,
    });
}
var exec_policy_js_2 = require("./exec-policy.js");
Object.defineProperty(exports, "formatSystemRunAllowlistMissMessage", { enumerable: true, get: function () { return exec_policy_js_2.formatSystemRunAllowlistMissMessage; } });
var invoke_system_run_plan_js_2 = require("./invoke-system-run-plan.js");
Object.defineProperty(exports, "buildSystemRunApprovalPlan", { enumerable: true, get: function () { return invoke_system_run_plan_js_2.buildSystemRunApprovalPlan; } });
async function parseSystemRunPhase(opts) {
    const command = (0, system_run_command_js_1.resolveSystemRunCommandRequest)({
        command: opts.params.command,
        rawCommand: opts.params.rawCommand,
    });
    if (!command.ok) {
        await opts.sendInvokeResult({
            ok: false,
            error: { code: "INVALID_REQUEST", message: command.message },
        });
        return null;
    }
    if (command.argv.length === 0) {
        await opts.sendInvokeResult({
            ok: false,
            error: { code: "INVALID_REQUEST", message: "command required" },
        });
        return null;
    }
    const shellPayload = command.shellPayload;
    const shellWrapperInvocation = (0, exec_wrapper_resolution_js_1.isShellWrapperInvocation)(command.argv);
    const commandText = command.commandText;
    const approvalPlan = opts.params.systemRunPlan === undefined
        ? null
        : (0, system_run_approval_binding_js_1.normalizeSystemRunApprovalPlan)(opts.params.systemRunPlan);
    if (opts.params.systemRunPlan !== undefined && !approvalPlan) {
        await opts.sendInvokeResult({
            ok: false,
            error: { code: "INVALID_REQUEST", message: "systemRunPlan invalid" },
        });
        return null;
    }
    const agentId = (0, string_coerce_js_1.normalizeOptionalString)(opts.params.agentId);
    const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(opts.params.sessionKey) ?? "node";
    const runId = (0, string_coerce_js_1.normalizeOptionalString)(opts.params.runId) ?? node_crypto_1.default.randomUUID();
    const suppressNotifyOnExit = opts.params.suppressNotifyOnExit === true;
    const envAssignmentKeys = (0, exec_wrapper_resolution_js_1.extractEnvAssignmentKeysFromDispatchWrappers)(command.argv);
    const envAssignmentOverrides = envAssignmentKeys.length > 0
        ? Object.fromEntries(envAssignmentKeys.map((key) => [key, "1"]))
        : undefined;
    const envAssignmentDiagnostics = (0, host_env_security_js_1.inspectHostExecEnvOverrides)({
        overrides: envAssignmentOverrides,
        blockPathOverrides: true,
    });
    // `extractEnvAssignmentKeysFromDispatchWrappers` only emits keys that satisfy
    // `isEnvAssignment` and therefore portable env-key syntax by construction.
    if (envAssignmentDiagnostics.rejectedOverrideBlockedKeys.length > 0) {
        await opts.sendInvokeResult({
            ok: false,
            error: {
                code: "INVALID_REQUEST",
                message: `SYSTEM_RUN_DENIED: command env assignment rejected (blocked env assignment keys: ${envAssignmentDiagnostics.rejectedOverrideBlockedKeys.join(", ")})`,
            },
        });
        return null;
    }
    const envOverrideDiagnostics = (0, host_env_security_js_1.inspectHostExecEnvOverrides)({
        overrides: opts.params.env ?? undefined,
        blockPathOverrides: true,
    });
    if (envOverrideDiagnostics.rejectedOverrideBlockedKeys.length > 0 ||
        envOverrideDiagnostics.rejectedOverrideInvalidKeys.length > 0) {
        const details = [];
        if (envOverrideDiagnostics.rejectedOverrideBlockedKeys.length > 0) {
            details.push(`blocked override keys: ${envOverrideDiagnostics.rejectedOverrideBlockedKeys.join(", ")}`);
        }
        if (envOverrideDiagnostics.rejectedOverrideInvalidKeys.length > 0) {
            details.push(`invalid non-portable override keys: ${envOverrideDiagnostics.rejectedOverrideInvalidKeys.join(", ")}`);
        }
        await opts.sendInvokeResult({
            ok: false,
            error: {
                code: "INVALID_REQUEST",
                message: `SYSTEM_RUN_DENIED: environment override rejected (${details.join("; ")})`,
            },
        });
        return null;
    }
    const envOverrides = (0, host_env_security_js_1.sanitizeSystemRunEnvOverrides)({
        overrides: opts.params.env ?? undefined,
        shellWrapper: shellWrapperInvocation,
    });
    return {
        argv: command.argv,
        shellPayload,
        shellWrapperInvocation,
        commandText,
        commandPreview: command.previewText,
        approvalPlan,
        agentId,
        sessionKey,
        runId,
        execution: { sessionKey, runId, commandText, suppressNotifyOnExit },
        approvalDecision: (0, exec_policy_js_1.resolveExecApprovalDecision)(opts.params.approvalDecision),
        envOverrides,
        env: opts.sanitizeEnv(envOverrides),
        cwd: (0, string_coerce_js_1.normalizeOptionalString)(opts.params.cwd),
        timeoutMs: opts.params.timeoutMs ?? undefined,
        needsScreenRecording: opts.params.needsScreenRecording === true,
        approved: opts.params.approved === true,
        suppressNotifyOnExit,
    };
}
async function evaluateSystemRunPolicyPhase(opts, parsed) {
    const cfg = await loadSystemRunConfig(opts);
    const agentExec = resolveAgentExecConfig(cfg, parsed.agentId);
    const configuredSecurity = opts.resolveExecSecurity(agentExec?.security ?? cfg.tools?.exec?.security);
    const configuredAsk = opts.resolveExecAsk(agentExec?.ask ?? cfg.tools?.exec?.ask);
    const approvals = (0, exec_approvals_js_1.resolveExecApprovals)(parsed.agentId, {
        security: configuredSecurity,
        ask: configuredAsk,
    });
    const security = approvals.agent.security;
    const ask = approvals.agent.ask;
    const autoAllowSkills = approvals.agent.autoAllowSkills;
    const { safeBins, safeBinProfiles, trustedSafeBinDirs } = (0, exec_safe_bin_runtime_policy_js_1.resolveExecSafeBinRuntimePolicy)({
        global: cfg.tools?.exec,
        local: agentExec,
        onWarning: warnWritableTrustedDirOnce,
    });
    const bins = autoAllowSkills ? await opts.skillBins.current() : [];
    let { analysisOk, allowlistMatches, allowlistSatisfied, segments, segmentAllowlistEntries } = (0, invoke_system_run_allowlist_js_1.evaluateSystemRunAllowlist)({
        shellCommand: parsed.shellPayload,
        argv: parsed.argv,
        approvals,
        security,
        safeBins,
        safeBinProfiles,
        trustedSafeBinDirs,
        cwd: parsed.cwd,
        env: parsed.env,
        skillBins: bins,
        autoAllowSkills,
    });
    const strictInlineEval = agentExec?.strictInlineEval === true || cfg.tools?.exec?.strictInlineEval === true;
    const inlineEvalHit = strictInlineEval
        ? (segments
            .map((segment) => (0, exec_inline_eval_js_1.detectInterpreterInlineEvalArgv)(segment.resolution?.effectiveArgv ?? segment.argv))
            .find((entry) => entry !== null) ?? null)
        : null;
    const isWindows = process.platform === "win32";
    // Detect Windows wrapper transport from the same shell-wrapper view used to
    // derive the inner payload. That keeps `cmd.exe /c` approval-gated even when
    // dispatch carriers like `env FOO=bar ...` wrap the shell invocation.
    const cmdDetectionArgv = (0, exec_wrapper_resolution_js_1.resolveShellWrapperTransportArgv)(parsed.argv) ?? parsed.argv;
    const cmdInvocation = opts.isCmdExeInvocation(cmdDetectionArgv);
    const durableApprovalSatisfied = (0, exec_approvals_js_1.hasDurableExecApproval)({
        analysisOk,
        segmentAllowlistEntries,
        allowlist: approvals.allowlist,
        commandText: parsed.commandText,
    });
    const inlineEvalExecutableTrusted = inlineEvalHit !== null &&
        segmentAllowlistEntries.some((entry) => entry?.source === "allow-always");
    const policy = (0, exec_policy_js_1.evaluateSystemRunPolicy)({
        security,
        ask,
        analysisOk,
        allowlistSatisfied,
        durableApprovalSatisfied: durableApprovalSatisfied || inlineEvalExecutableTrusted,
        approvalDecision: parsed.approvalDecision,
        approved: parsed.approved,
        isWindows,
        cmdInvocation,
        // Keep cmd.exe approval gating scoped to inline shell-wrapper transport.
        // Env sanitization uses broader shell-wrapper detection in parse phase.
        shellWrapperInvocation: parsed.shellPayload !== null,
    });
    analysisOk = policy.analysisOk;
    allowlistSatisfied = policy.allowlistSatisfied;
    const strictInlineEvalRequiresApproval = inlineEvalHit !== null &&
        !policy.approvedByAsk &&
        (policy.allowed ? true : policy.eventReason !== "security=deny");
    if (strictInlineEvalRequiresApproval) {
        await sendSystemRunDenied(opts, parsed.execution, {
            reason: "approval-required",
            message: `SYSTEM_RUN_DENIED: approval required (` +
                `${(0, exec_inline_eval_js_1.describeInterpreterInlineEval)(inlineEvalHit)} requires explicit approval in strictInlineEval mode)`,
        });
        return null;
    }
    if (!policy.allowed) {
        await sendSystemRunDenied(opts, parsed.execution, {
            reason: policy.eventReason,
            message: policy.errorMessage,
        });
        return null;
    }
    // Fail closed if policy/runtime drift re-allows Windows shell wrappers.
    if (policy.shellWrapperBlocked && !policy.approvedByAsk && !durableApprovalSatisfied) {
        await sendSystemRunDenied(opts, parsed.execution, {
            reason: "approval-required",
            message: "SYSTEM_RUN_DENIED: approval required",
        });
        return null;
    }
    const hardenedPaths = (0, invoke_system_run_plan_js_1.hardenApprovedExecutionPaths)({
        approvedByAsk: policy.approvedByAsk,
        argv: parsed.argv,
        shellCommand: parsed.shellPayload,
        cwd: parsed.cwd,
    });
    if (!hardenedPaths.ok) {
        await sendSystemRunDenied(opts, parsed.execution, {
            reason: "approval-required",
            message: hardenedPaths.message,
        });
        return null;
    }
    const approvedCwdSnapshot = policy.approvedByAsk ? hardenedPaths.approvedCwdSnapshot : undefined;
    if (policy.approvedByAsk && hardenedPaths.cwd && !approvedCwdSnapshot) {
        await sendSystemRunDenied(opts, parsed.execution, {
            reason: "approval-required",
            message: APPROVAL_CWD_DRIFT_DENIED_MESSAGE,
        });
        return null;
    }
    const plannedAllowlistArgv = (0, invoke_system_run_allowlist_js_1.resolvePlannedAllowlistArgv)({
        security,
        shellCommand: parsed.shellPayload,
        policy,
        segments,
    });
    if (plannedAllowlistArgv === null) {
        await sendSystemRunDenied(opts, parsed.execution, {
            reason: "execution-plan-miss",
            message: "SYSTEM_RUN_DENIED: execution plan mismatch",
        });
        return null;
    }
    return {
        ...parsed,
        argv: hardenedPaths.argv,
        cwd: hardenedPaths.cwd,
        approvals,
        security,
        policy,
        durableApprovalSatisfied,
        strictInlineEval,
        inlineEvalHit,
        allowlistMatches,
        analysisOk,
        allowlistSatisfied,
        segments,
        plannedAllowlistArgv: plannedAllowlistArgv ?? undefined,
        isWindows,
        approvedCwdSnapshot,
    };
}
async function executeSystemRunPhase(opts, phase) {
    if (phase.approvedCwdSnapshot &&
        !(0, invoke_system_run_plan_js_1.revalidateApprovedCwdSnapshot)({ snapshot: phase.approvedCwdSnapshot })) {
        (0, logger_js_1.logWarn)(`security: system.run approval cwd drift blocked (runId=${phase.runId})`);
        await sendSystemRunDenied(opts, phase.execution, {
            reason: "approval-required",
            message: APPROVAL_CWD_DRIFT_DENIED_MESSAGE,
        });
        return;
    }
    const expectedMutableFileOperand = phase.approvalPlan
        ? (0, invoke_system_run_plan_js_1.resolveMutableFileOperandSnapshotSync)({
            argv: phase.argv,
            cwd: phase.cwd,
            shellCommand: phase.shellPayload,
        })
        : null;
    if (expectedMutableFileOperand && !expectedMutableFileOperand.ok) {
        (0, logger_js_1.logWarn)(`security: system.run approval script binding blocked (runId=${phase.runId})`);
        await sendSystemRunDenied(opts, phase.execution, {
            reason: "approval-required",
            message: expectedMutableFileOperand.message,
        });
        return;
    }
    if (expectedMutableFileOperand?.snapshot && !phase.approvalPlan?.mutableFileOperand) {
        (0, logger_js_1.logWarn)(`security: system.run approval script binding missing (runId=${phase.runId})`);
        await sendSystemRunDenied(opts, phase.execution, {
            reason: "approval-required",
            message: APPROVAL_SCRIPT_OPERAND_BINDING_DENIED_MESSAGE,
        });
        return;
    }
    if (phase.approvalPlan?.mutableFileOperand &&
        !(0, invoke_system_run_plan_js_1.revalidateApprovedMutableFileOperand)({
            snapshot: phase.approvalPlan.mutableFileOperand,
            argv: phase.argv,
            cwd: phase.cwd,
        })) {
        (0, logger_js_1.logWarn)(`security: system.run approval script drift blocked (runId=${phase.runId})`);
        await sendSystemRunDenied(opts, phase.execution, {
            reason: "approval-required",
            message: APPROVAL_SCRIPT_OPERAND_DRIFT_DENIED_MESSAGE,
        });
        return;
    }
    const useMacAppExec = opts.preferMacAppExecHost;
    if (useMacAppExec) {
        const execRequest = {
            command: phase.plannedAllowlistArgv ?? phase.argv,
            // Forward canonical display text so companion approval/prompt surfaces bind to
            // the exact command context already validated on the node-host.
            rawCommand: phase.commandText || null,
            cwd: phase.cwd ?? null,
            env: phase.envOverrides ?? null,
            timeoutMs: phase.timeoutMs ?? null,
            needsScreenRecording: phase.needsScreenRecording,
            agentId: phase.agentId ?? null,
            sessionKey: phase.sessionKey ?? null,
            approvalDecision: phase.approvalDecision,
        };
        const response = await opts.runViaMacAppExecHost({
            approvals: phase.approvals,
            request: execRequest,
        });
        if (!response) {
            if (opts.execHostEnforced || !opts.execHostFallbackAllowed) {
                await sendSystemRunDenied(opts, phase.execution, {
                    reason: "companion-unavailable",
                    message: "COMPANION_APP_UNAVAILABLE: macOS app exec host unreachable",
                });
                return;
            }
        }
        else if (!response.ok) {
            await sendSystemRunDenied(opts, phase.execution, {
                reason: normalizeDeniedReason(response.error.reason),
                message: response.error.message,
            });
            return;
        }
        else {
            const result = response.payload;
            await sendSystemRunCompleted(opts, phase.execution, result, JSON.stringify(result));
            return;
        }
    }
    if (phase.policy.approvalDecision === "allow-always" && phase.inlineEvalHit === null) {
        const patterns = phase.policy.analysisOk
            ? (0, exec_approvals_js_1.persistAllowAlwaysPatterns)({
                approvals: phase.approvals.file,
                agentId: phase.agentId,
                segments: phase.segments,
                cwd: phase.cwd,
                env: phase.env,
                platform: process.platform,
                strictInlineEval: phase.strictInlineEval,
            })
            : [];
        if (patterns.length === 0) {
            (0, exec_approvals_js_1.addDurableCommandApproval)(phase.approvals.file, phase.agentId, phase.commandText);
        }
    }
    (0, exec_approvals_js_1.recordAllowlistMatchesUse)({
        approvals: phase.approvals.file,
        agentId: phase.agentId,
        matches: phase.allowlistMatches,
        command: phase.commandText,
        resolvedPath: (0, exec_approvals_js_1.resolveApprovalAuditCandidatePath)(phase.segments[0]?.resolution ?? null, phase.cwd),
    });
    if (phase.needsScreenRecording) {
        await sendSystemRunDenied(opts, phase.execution, {
            reason: "permission:screenRecording",
            message: "PERMISSION_MISSING: screenRecording",
        });
        return;
    }
    const execArgv = (0, invoke_system_run_allowlist_js_1.resolveSystemRunExecArgv)({
        plannedAllowlistArgv: phase.plannedAllowlistArgv,
        argv: phase.argv,
        security: phase.security,
        isWindows: phase.isWindows,
        policy: phase.policy,
        shellCommand: phase.shellPayload,
        segments: phase.segments,
    });
    const result = await opts.runCommand(execArgv, phase.cwd, phase.env, phase.timeoutMs);
    (0, invoke_system_run_allowlist_js_1.applyOutputTruncation)(result);
    await sendSystemRunCompleted(opts, phase.execution, result, JSON.stringify({
        exitCode: result.exitCode,
        timedOut: result.timedOut,
        success: result.success,
        stdout: result.stdout,
        stderr: result.stderr,
        error: result.error ?? null,
    }));
}
async function handleSystemRunInvoke(opts) {
    const parsed = await parseSystemRunPhase(opts);
    if (!parsed) {
        return;
    }
    const policyPhase = await evaluateSystemRunPolicyPhase(opts, parsed);
    if (!policyPhase) {
        return;
    }
    await executeSystemRunPhase(opts, policyPhase);
}
