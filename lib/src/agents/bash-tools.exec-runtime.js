"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_APPROVAL_REQUEST_TIMEOUT_MS = exports.DEFAULT_APPROVAL_TIMEOUT_MS = exports.DEFAULT_NOTIFY_TAIL_CHARS = exports.DEFAULT_PATH = exports.DEFAULT_PENDING_MAX_OUTPUT = exports.DEFAULT_MAX_OUTPUT = exports.execSchema = exports.normalizeExecTarget = exports.normalizeExecSecurity = exports.normalizeExecHost = exports.normalizeExecAsk = exports.normalizePathPrepend = exports.findPathKey = exports.applyPathPrepend = void 0;
exports.detectCursorKeyMode = detectCursorKeyMode;
exports.sanitizeHostBaseEnv = sanitizeHostBaseEnv;
exports.validateHostEnv = validateHostEnv;
exports.renderExecHostLabel = renderExecHostLabel;
exports.renderExecTargetLabel = renderExecTargetLabel;
exports.isRequestedExecTargetAllowed = isRequestedExecTargetAllowed;
exports.resolveExecTarget = resolveExecTarget;
exports.normalizeNotifyOutput = normalizeNotifyOutput;
exports.applyShellPath = applyShellPath;
exports.createApprovalSlug = createApprovalSlug;
exports.buildApprovalPendingMessage = buildApprovalPendingMessage;
exports.resolveApprovalRunningNoticeMs = resolveApprovalRunningNoticeMs;
exports.emitExecSystemEvent = emitExecSystemEvent;
exports.formatExecFailureReason = formatExecFailureReason;
exports.buildExecExitOutcome = buildExecExitOutcome;
exports.buildExecRuntimeErrorOutcome = buildExecRuntimeErrorOutcome;
exports.runExecProcess = runExecProcess;
const node_path_1 = __importDefault(require("node:path"));
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
const heartbeat_wake_js_1 = require("../infra/heartbeat-wake.js");
const host_env_security_js_1 = require("../infra/host-env-security.js");
const path_prepend_js_1 = require("../infra/path-prepend.js");
const system_events_js_1 = require("../infra/system-events.js");
const session_key_js_1 = require("../routing/session-key.js");
var path_prepend_js_2 = require("../infra/path-prepend.js");
Object.defineProperty(exports, "applyPathPrepend", { enumerable: true, get: function () { return path_prepend_js_2.applyPathPrepend; } });
Object.defineProperty(exports, "findPathKey", { enumerable: true, get: function () { return path_prepend_js_2.findPathKey; } });
Object.defineProperty(exports, "normalizePathPrepend", { enumerable: true, get: function () { return path_prepend_js_2.normalizePathPrepend; } });
var exec_approvals_js_2 = require("../infra/exec-approvals.js");
Object.defineProperty(exports, "normalizeExecAsk", { enumerable: true, get: function () { return exec_approvals_js_2.normalizeExecAsk; } });
Object.defineProperty(exports, "normalizeExecHost", { enumerable: true, get: function () { return exec_approvals_js_2.normalizeExecHost; } });
Object.defineProperty(exports, "normalizeExecSecurity", { enumerable: true, get: function () { return exec_approvals_js_2.normalizeExecSecurity; } });
Object.defineProperty(exports, "normalizeExecTarget", { enumerable: true, get: function () { return exec_approvals_js_2.normalizeExecTarget; } });
const logger_js_1 = require("../logger.js");
const index_js_1 = require("../process/supervisor/index.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const bash_process_registry_js_1 = require("./bash-process-registry.js");
const bash_tools_shared_js_1 = require("./bash-tools.shared.js");
const pty_dsr_js_1 = require("./pty-dsr.js");
const shell_utils_js_1 = require("./shell-utils.js");
var bash_tools_schemas_js_1 = require("./bash-tools.schemas.js");
Object.defineProperty(exports, "execSchema", { enumerable: true, get: function () { return bash_tools_schemas_js_1.execSchema; } });
const SMKX = "\x1b[?1h";
const RMKX = "\x1b[?1l";
/**
 * Detect cursor key mode from PTY output chunk.
 * Uses lastIndexOf to find the *last* toggle in the chunk.
 * Returns "application" if smkx is the last toggle, "normal" if rmkx is last,
 * or null if no toggle is found.
 */
function detectCursorKeyMode(raw) {
    const lastSmkx = raw.lastIndexOf(SMKX);
    const lastRmkx = raw.lastIndexOf(RMKX);
    if (lastSmkx === -1 && lastRmkx === -1) {
        return null;
    }
    // Whichever appears later in the chunk wins.
    return lastSmkx > lastRmkx ? "application" : "normal";
}
// Sanitize inherited host env before merge so dangerous variables from process.env
// are not propagated into non-sandboxed executions.
function sanitizeHostBaseEnv(env) {
    const sanitized = {};
    for (const [key, value] of Object.entries(env)) {
        const upperKey = key.toUpperCase();
        if (upperKey === "PATH") {
            sanitized[key] = value;
            continue;
        }
        if ((0, host_env_security_js_1.isDangerousHostInheritedEnvVarName)(upperKey)) {
            continue;
        }
        sanitized[key] = value;
    }
    return sanitized;
}
// Centralized sanitization helper.
// Throws an error if dangerous variables or PATH modifications are detected on the host.
function validateHostEnv(env) {
    for (const key of Object.keys(env)) {
        const upperKey = key.toUpperCase();
        // 1. Block known dangerous variables (Fail Closed)
        if ((0, host_env_security_js_1.isDangerousHostInheritedEnvVarName)(upperKey)) {
            throw new Error(`Security Violation: Environment variable '${key}' is forbidden during host execution.`);
        }
        // 2. Strictly block PATH modification on host
        // Allowing custom PATH on the gateway/node can lead to binary hijacking.
        if (upperKey === "PATH") {
            throw new Error("Security Violation: Custom 'PATH' variable is forbidden during host execution.");
        }
    }
}
exports.DEFAULT_MAX_OUTPUT = (0, bash_tools_shared_js_1.clampWithDefault)((0, bash_tools_shared_js_1.readEnvInt)("PI_BASH_MAX_OUTPUT_CHARS"), 200000, 1000, 200000);
exports.DEFAULT_PENDING_MAX_OUTPUT = (0, bash_tools_shared_js_1.clampWithDefault)((0, bash_tools_shared_js_1.readEnvInt)("OPENCLAW_BASH_PENDING_MAX_OUTPUT_CHARS"), 30000, 1000, 200000);
exports.DEFAULT_PATH = process.env.PATH ?? "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";
exports.DEFAULT_NOTIFY_TAIL_CHARS = 400;
const DEFAULT_NOTIFY_SNIPPET_CHARS = 180;
exports.DEFAULT_APPROVAL_TIMEOUT_MS = exec_approvals_js_1.DEFAULT_EXEC_APPROVAL_TIMEOUT_MS;
exports.DEFAULT_APPROVAL_REQUEST_TIMEOUT_MS = exports.DEFAULT_APPROVAL_TIMEOUT_MS + 10000;
const DEFAULT_APPROVAL_RUNNING_NOTICE_MS = 10000;
const APPROVAL_SLUG_LENGTH = 8;
function renderExecHostLabel(host) {
    return host === "sandbox" ? "sandbox" : host === "gateway" ? "gateway" : "node";
}
function renderExecTargetLabel(target) {
    return target === "auto" ? "auto" : renderExecHostLabel(target);
}
function isRequestedExecTargetAllowed(params) {
    if (params.requestedTarget === params.configuredTarget) {
        return true;
    }
    if (params.configuredTarget === "auto") {
        if (params.sandboxAvailable &&
            (params.requestedTarget === "gateway" || params.requestedTarget === "node")) {
            return false;
        }
        return true;
    }
    return false;
}
function resolveExecTarget(params) {
    const configuredTarget = params.configuredTarget ?? "auto";
    const requestedTarget = params.requestedTarget ?? null;
    if (requestedTarget &&
        !isRequestedExecTargetAllowed({
            configuredTarget,
            requestedTarget,
            sandboxAvailable: params.sandboxAvailable,
        })) {
        const allowedConfig = Array.from(new Set(configuredTarget === "auto" &&
            params.sandboxAvailable &&
            (requestedTarget === "gateway" || requestedTarget === "node")
            ? [renderExecTargetLabel(requestedTarget)]
            : requestedTarget === "gateway" && !params.sandboxAvailable
                ? ["gateway", "auto"]
                : [renderExecTargetLabel(requestedTarget), "auto"])).join(" or ");
        throw new Error(`exec host not allowed (requested ${renderExecTargetLabel(requestedTarget)}; ` +
            `configured host is ${renderExecTargetLabel(configuredTarget)}; ` +
            `set tools.exec.host=${allowedConfig} to allow this override).`);
    }
    const selectedTarget = requestedTarget ?? configuredTarget;
    const resolvedTarget = params.elevatedRequested
        ? selectedTarget === "node"
            ? "node"
            : "gateway"
        : selectedTarget;
    const effectiveHost = resolvedTarget === "auto" ? (params.sandboxAvailable ? "sandbox" : "gateway") : resolvedTarget;
    return {
        configuredTarget,
        requestedTarget,
        selectedTarget: resolvedTarget,
        effectiveHost,
    };
}
function normalizeNotifyOutput(value) {
    return value.replace(/\s+/g, " ").trim();
}
function compactNotifyOutput(value, maxChars = DEFAULT_NOTIFY_SNIPPET_CHARS) {
    const normalized = normalizeNotifyOutput(value);
    if (!normalized) {
        return "";
    }
    if (normalized.length <= maxChars) {
        return normalized;
    }
    const safe = Math.max(1, maxChars - 1);
    return `${normalized.slice(0, safe)}…`;
}
function applyShellPath(env, shellPath) {
    if (!shellPath) {
        return;
    }
    const entries = shellPath
        .split(node_path_1.default.delimiter)
        .map((part) => part.trim())
        .filter(Boolean);
    if (entries.length === 0) {
        return;
    }
    const pathKey = (0, path_prepend_js_1.findPathKey)(env);
    const merged = (0, path_prepend_js_1.mergePathPrepend)(env[pathKey], entries);
    if (merged) {
        env[pathKey] = merged;
    }
}
function maybeNotifyOnExit(session, status) {
    if (!session.backgrounded || !session.notifyOnExit || session.exitNotified) {
        return;
    }
    const sessionKey = session.sessionKey?.trim();
    if (!sessionKey) {
        return;
    }
    session.exitNotified = true;
    const exitLabel = session.exitSignal
        ? `signal ${session.exitSignal}`
        : `code ${session.exitCode ?? 0}`;
    const output = compactNotifyOutput((0, bash_process_registry_js_1.tail)(session.tail || session.aggregated || "", exports.DEFAULT_NOTIFY_TAIL_CHARS));
    if (status === "completed" && !output && session.notifyOnExitEmptySuccess !== true) {
        return;
    }
    const summary = output
        ? `Exec ${status} (${session.id.slice(0, 8)}, ${exitLabel}) :: ${output}`
        : `Exec ${status} (${session.id.slice(0, 8)}, ${exitLabel})`;
    (0, system_events_js_1.enqueueSystemEvent)(summary, {
        sessionKey,
        deliveryContext: session.notifyDeliveryContext,
        trusted: false,
    });
    (0, heartbeat_wake_js_1.requestHeartbeatNow)((0, session_key_js_1.scopedHeartbeatWakeOptions)(sessionKey, { reason: "exec-event" }));
}
function createApprovalSlug(id) {
    return id.slice(0, APPROVAL_SLUG_LENGTH);
}
function buildApprovalPendingMessage(params) {
    let fence = "```";
    while (params.command.includes(fence)) {
        fence += "`";
    }
    const commandBlock = `${fence}sh\n${params.command}\n${fence}`;
    const lines = [];
    const allowedDecisions = params.allowedDecisions ?? (0, exec_approvals_js_1.resolveExecApprovalAllowedDecisions)();
    const decisionText = allowedDecisions.join("|");
    const warningText = params.warningText?.trim();
    if (warningText) {
        lines.push(warningText, "");
    }
    lines.push(`Approval required (id ${params.approvalSlug}, full ${params.approvalId}).`);
    lines.push(`Host: ${params.host}`);
    if (params.nodeId) {
        lines.push(`Node: ${params.nodeId}`);
    }
    lines.push(`CWD: ${params.cwd ?? "(node default)"}`);
    lines.push("Command:");
    lines.push(commandBlock);
    lines.push("Mode: foreground (interactive approvals available).");
    lines.push(allowedDecisions.includes("allow-always")
        ? "Background mode requires pre-approved policy (allow-always or ask=off)."
        : "Background mode requires an effective policy that allows pre-approval (for example ask=off).");
    lines.push(`Reply with: /approve ${params.approvalSlug} ${decisionText}`);
    if (!allowedDecisions.includes("allow-always")) {
        lines.push("The effective approval policy requires approval every time, so Allow Always is unavailable.");
    }
    lines.push("If the short code is ambiguous, use the full id in /approve.");
    return lines.join("\n");
}
function resolveApprovalRunningNoticeMs(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        return DEFAULT_APPROVAL_RUNNING_NOTICE_MS;
    }
    if (value <= 0) {
        return 0;
    }
    return Math.floor(value);
}
function emitExecSystemEvent(text, opts) {
    const sessionKey = opts.sessionKey?.trim();
    if (!sessionKey) {
        return;
    }
    (0, system_events_js_1.enqueueSystemEvent)(text, {
        sessionKey,
        contextKey: opts.contextKey,
        deliveryContext: opts.deliveryContext,
    });
    (0, heartbeat_wake_js_1.requestHeartbeatNow)((0, session_key_js_1.scopedHeartbeatWakeOptions)(sessionKey, { reason: "exec-event" }));
}
function joinExecFailureOutput(aggregated, reason) {
    return aggregated ? `${aggregated}\n\n${reason}` : reason;
}
function classifyExecFailureKind(params) {
    if (params.isShellFailure) {
        return params.exitCode === 127 ? "shell-command-not-found" : "shell-not-executable";
    }
    if (params.exitReason === "overall-timeout") {
        return "overall-timeout";
    }
    if (params.exitReason === "no-output-timeout") {
        return "no-output-timeout";
    }
    if (params.exitSignal != null) {
        return "signal";
    }
    return "aborted";
}
function formatExecFailureReason(params) {
    switch (params.failureKind) {
        case "shell-command-not-found":
            return "Command not found";
        case "shell-not-executable":
            return "Command not executable (permission denied)";
        case "overall-timeout":
            return typeof params.timeoutSec === "number" && params.timeoutSec > 0
                ? `Command timed out after ${params.timeoutSec} seconds. If this command is expected to take longer, re-run with a higher timeout (e.g., exec timeout=300). If it should keep running, start it with exec background=true or yieldMs so OpenClaw can register a pollable process session. Do not rely on shell backgrounding with a trailing &.`
                : "Command timed out. If this command is expected to take longer, re-run with a higher timeout (e.g., exec timeout=300). If it should keep running, start it with exec background=true or yieldMs so OpenClaw can register a pollable process session. Do not rely on shell backgrounding with a trailing &.";
        case "no-output-timeout":
            return "Command timed out waiting for output";
        case "signal":
            return `Command aborted by signal ${params.exitSignal}`;
        case "aborted":
            return "Command aborted before exit code was captured";
    }
    throw new Error("Unsupported exec failure kind");
}
function buildExecExitOutcome(params) {
    const exitCode = params.exit.exitCode ?? 0;
    const isNormalExit = params.exit.reason === "exit";
    const isShellFailure = exitCode === 126 || exitCode === 127;
    const status = isNormalExit && !isShellFailure ? "completed" : "failed";
    if (status === "completed") {
        const exitMsg = exitCode !== 0 ? `\n\n(Command exited with code ${exitCode})` : "";
        return {
            status: "completed",
            exitCode,
            exitSignal: params.exit.exitSignal,
            durationMs: params.durationMs,
            aggregated: params.aggregated + exitMsg,
            timedOut: false,
        };
    }
    const failureKind = classifyExecFailureKind({
        exitReason: params.exit.reason,
        exitCode,
        isShellFailure,
        exitSignal: params.exit.exitSignal,
    });
    const reason = formatExecFailureReason({
        failureKind,
        exitSignal: params.exit.exitSignal,
        timeoutSec: params.timeoutSec,
    });
    return {
        status: "failed",
        exitCode: params.exit.exitCode,
        exitSignal: params.exit.exitSignal,
        durationMs: params.durationMs,
        aggregated: params.aggregated,
        timedOut: params.exit.timedOut,
        failureKind,
        reason: joinExecFailureOutput(params.aggregated, reason),
    };
}
function buildExecRuntimeErrorOutcome(params) {
    return {
        status: "failed",
        exitCode: null,
        exitSignal: null,
        durationMs: params.durationMs,
        aggregated: params.aggregated,
        timedOut: false,
        failureKind: "runtime-error",
        reason: joinExecFailureOutput(params.aggregated, String(params.error)),
    };
}
async function runExecProcess(opts) {
    const startedAt = Date.now();
    const sessionId = (0, bash_process_registry_js_1.createSessionSlug)();
    const execCommand = opts.execCommand ?? opts.command;
    const supervisor = (0, index_js_1.getProcessSupervisor)();
    const shellRuntimeEnv = {
        ...opts.env,
        OPENCLAW_SHELL: "exec",
    };
    const session = {
        id: sessionId,
        command: opts.command,
        scopeKey: opts.scopeKey,
        sessionKey: opts.sessionKey,
        notifyDeliveryContext: (0, delivery_context_js_1.normalizeDeliveryContext)(opts.notifyDeliveryContext),
        notifyOnExit: opts.notifyOnExit,
        notifyOnExitEmptySuccess: opts.notifyOnExitEmptySuccess === true,
        exitNotified: false,
        child: undefined,
        stdin: undefined,
        pid: undefined,
        startedAt,
        cwd: opts.workdir,
        maxOutputChars: opts.maxOutput,
        pendingMaxOutputChars: opts.pendingMaxOutput,
        totalOutputChars: 0,
        pendingStdout: [],
        pendingStderr: [],
        pendingStdoutChars: 0,
        pendingStderrChars: 0,
        aggregated: "",
        tail: "",
        exited: false,
        exitCode: undefined,
        exitSignal: undefined,
        truncated: false,
        backgrounded: false,
        cursorKeyMode: opts.usePty ? "unknown" : "normal",
    };
    (0, bash_process_registry_js_1.addSession)(session);
    // Tracks whether the exec run's promise has settled (process exited or
    // spawn failed).  Once settled the agent-loop no longer expects
    // tool_execution_update events, so emitUpdate must become a no-op to
    // prevent calling into a disposed agent run (the "Agent listener invoked
    // outside active run" crash — see #62520).
    let updatesDisabled = false;
    const emitUpdate = () => {
        if (!opts.onUpdate) {
            return;
        }
        if (session.backgrounded || session.exited || updatesDisabled) {
            return;
        }
        const tailText = session.tail || session.aggregated;
        const warningText = opts.warnings.length ? `${opts.warnings.join("\n")}\n\n` : "";
        // Note: opts.onUpdate() is provided by pi-agent-core's agent-loop and
        // internally pushes Promise.resolve(emit(event)) into an updateEvents
        // array.  Because emit → processEvents is async, any failure (e.g.
        // activeRun cleared) produces a *rejected Promise*, not a synchronous
        // throw — so a try-catch here would be ineffective.  Instead we rely
        // on the `updatesDisabled` flag being set proactively: by the promise
        // chain on process exit (Layer 1) and by `disableUpdates()` on abort
        // signal (Layer 2) — both of which prevent this call from ever being
        // reached after the agent run has ended.
        opts.onUpdate({
            content: [{ type: "text", text: warningText + (tailText || "") }],
            details: {
                status: "running",
                sessionId,
                pid: session.pid ?? undefined,
                startedAt,
                cwd: session.cwd,
                tail: session.tail,
            },
        });
    };
    const handleStdout = (data) => {
        const raw = data;
        // Detect smkx/rmkx BEFORE sanitizeBinaryOutput strips ESC sequences.
        // Note: PTY chunking is arbitrary, but smkx/rmkx sequences are typically short (4-5 bytes)
        // and sent atomically by terminals. Split across chunks is rare in practice.
        const mode = detectCursorKeyMode(raw);
        if (mode) {
            session.cursorKeyMode = mode;
        }
        const str = (0, shell_utils_js_1.sanitizeBinaryOutput)(raw);
        for (const chunk of (0, bash_tools_shared_js_1.chunkString)(str)) {
            (0, bash_process_registry_js_1.appendOutput)(session, "stdout", chunk);
            emitUpdate();
        }
    };
    const handleStderr = (data) => {
        const str = (0, shell_utils_js_1.sanitizeBinaryOutput)(data);
        for (const chunk of (0, bash_tools_shared_js_1.chunkString)(str)) {
            (0, bash_process_registry_js_1.appendOutput)(session, "stderr", chunk);
            emitUpdate();
        }
    };
    const timeoutMs = typeof opts.timeoutSec === "number" && opts.timeoutSec > 0
        ? Math.floor(opts.timeoutSec * 1000)
        : undefined;
    let sandboxFinalizeToken;
    const spawnSpec = await (async () => {
        if (opts.sandbox) {
            const backendExecSpec = await opts.sandbox.buildExecSpec?.({
                command: execCommand,
                workdir: opts.containerWorkdir ?? opts.sandbox.containerWorkdir,
                env: shellRuntimeEnv,
                usePty: opts.usePty,
            });
            sandboxFinalizeToken = backendExecSpec?.finalizeToken;
            return {
                mode: "child",
                argv: backendExecSpec?.argv ?? [
                    "docker",
                    ...(0, bash_tools_shared_js_1.buildDockerExecArgs)({
                        containerName: opts.sandbox.containerName,
                        command: execCommand,
                        workdir: opts.containerWorkdir ?? opts.sandbox.containerWorkdir,
                        env: shellRuntimeEnv,
                        tty: opts.usePty,
                    }),
                ],
                env: backendExecSpec?.env ?? process.env,
                stdinMode: backendExecSpec?.stdinMode ??
                    (opts.usePty ? "pipe-open" : "pipe-closed"),
            };
        }
        const { shell, args: shellArgs } = (0, shell_utils_js_1.getShellConfig)();
        const childArgv = [shell, ...shellArgs, execCommand];
        if (opts.usePty) {
            return {
                mode: "pty",
                ptyCommand: execCommand,
                childFallbackArgv: childArgv,
                env: shellRuntimeEnv,
                stdinMode: "pipe-open",
            };
        }
        return {
            mode: "child",
            argv: childArgv,
            env: shellRuntimeEnv,
            stdinMode: "pipe-closed",
        };
    })();
    let managedRun = null;
    let usingPty = spawnSpec.mode === "pty";
    const cursorResponse = (0, pty_dsr_js_1.buildCursorPositionResponse)();
    const onSupervisorStdout = (chunk) => {
        if (usingPty) {
            const { cleaned, requests } = (0, pty_dsr_js_1.stripDsrRequests)(chunk);
            if (requests > 0 && managedRun?.stdin) {
                for (let i = 0; i < requests; i += 1) {
                    managedRun.stdin.write(cursorResponse);
                }
            }
            handleStdout(cleaned);
            return;
        }
        handleStdout(chunk);
    };
    try {
        const spawnBase = {
            runId: sessionId,
            sessionId: opts.sessionKey?.trim() || sessionId,
            backendId: opts.sandbox ? "exec-sandbox" : "exec-host",
            scopeKey: opts.scopeKey,
            cwd: opts.workdir,
            env: spawnSpec.env,
            timeoutMs,
            captureOutput: false,
            onStdout: onSupervisorStdout,
            onStderr: handleStderr,
        };
        managedRun =
            spawnSpec.mode === "pty"
                ? await supervisor.spawn({
                    ...spawnBase,
                    mode: "pty",
                    ptyCommand: spawnSpec.ptyCommand,
                })
                : await supervisor.spawn({
                    ...spawnBase,
                    mode: "child",
                    argv: spawnSpec.argv,
                    stdinMode: spawnSpec.stdinMode,
                });
    }
    catch (err) {
        if (spawnSpec.mode === "pty") {
            const warning = `Warning: PTY spawn failed (${String(err)}); retrying without PTY for \`${opts.command}\`.`;
            (0, logger_js_1.logWarn)(`exec: PTY spawn failed (${String(err)}); retrying without PTY for "${opts.command}".`);
            opts.warnings.push(warning);
            usingPty = false;
            try {
                managedRun = await supervisor.spawn({
                    runId: sessionId,
                    sessionId: opts.sessionKey?.trim() || sessionId,
                    backendId: "exec-host",
                    scopeKey: opts.scopeKey,
                    mode: "child",
                    argv: spawnSpec.childFallbackArgv,
                    cwd: opts.workdir,
                    env: spawnSpec.env,
                    stdinMode: "pipe-open",
                    timeoutMs,
                    captureOutput: false,
                    onStdout: handleStdout,
                    onStderr: handleStderr,
                });
            }
            catch (retryErr) {
                (0, bash_process_registry_js_1.markExited)(session, null, null, "failed");
                maybeNotifyOnExit(session, "failed");
                throw retryErr;
            }
        }
        else {
            (0, bash_process_registry_js_1.markExited)(session, null, null, "failed");
            maybeNotifyOnExit(session, "failed");
            throw err;
        }
    }
    session.stdin = managedRun.stdin;
    session.pid = managedRun.pid;
    const promise = managedRun
        .wait()
        .then(async (exit) => {
        // Disable updates *before* markExited so that any late stdout/stderr
        // data events queued in the same event-loop tick cannot sneak through
        // the `session.exited` guard before it flips to true.
        updatesDisabled = true;
        const durationMs = Date.now() - startedAt;
        const outcome = buildExecExitOutcome({
            exit,
            aggregated: session.aggregated.trim(),
            durationMs,
            timeoutSec: opts.timeoutSec,
        });
        (0, bash_process_registry_js_1.markExited)(session, exit.exitCode, exit.exitSignal, outcome.status);
        maybeNotifyOnExit(session, outcome.status);
        if (!session.child && session.stdin) {
            session.stdin.destroyed = true;
        }
        if (opts.sandbox?.finalizeExec) {
            await opts.sandbox.finalizeExec({
                status: outcome.status,
                exitCode: exit.exitCode ?? null,
                timedOut: exit.timedOut,
                token: sandboxFinalizeToken,
            });
        }
        return outcome;
    })
        .catch((err) => {
        updatesDisabled = true;
        (0, bash_process_registry_js_1.markExited)(session, null, null, "failed");
        maybeNotifyOnExit(session, "failed");
        return buildExecRuntimeErrorOutcome({
            error: err,
            aggregated: session.aggregated.trim(),
            durationMs: Date.now() - startedAt,
        });
    });
    return {
        session,
        startedAt,
        pid: session.pid ?? undefined,
        promise,
        kill: () => {
            managedRun?.cancel("manual-cancel");
        },
        disableUpdates: () => {
            updatesDisabled = true;
        },
    };
}
