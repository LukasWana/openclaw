"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.processTool = void 0;
exports.createProcessTool = createProcessTool;
const format_duration_ts_1 = require("../infra/format-time/format-duration.ts");
const diagnostic_session_state_js_1 = require("../logging/diagnostic-session-state.js");
const kill_tree_js_1 = require("../process/kill-tree.js");
const index_js_1 = require("../process/supervisor/index.js");
const bash_process_registry_js_1 = require("./bash-process-registry.js");
const bash_tools_descriptions_js_1 = require("./bash-tools.descriptions.js");
const bash_tools_process_send_keys_js_1 = require("./bash-tools.process-send-keys.js");
const bash_tools_schemas_js_1 = require("./bash-tools.schemas.js");
const bash_tools_shared_js_1 = require("./bash-tools.shared.js");
const command_poll_backoff_js_1 = require("./command-poll-backoff.js");
const pty_keys_js_1 = require("./pty-keys.js");
const tool_description_presets_js_1 = require("./tool-description-presets.js");
const DEFAULT_LOG_TAIL_LINES = 200;
function resolveLogSliceWindow(offset, limit) {
    const usingDefaultTail = offset === undefined && limit === undefined;
    const effectiveLimit = typeof limit === "number" && Number.isFinite(limit)
        ? limit
        : usingDefaultTail
            ? DEFAULT_LOG_TAIL_LINES
            : undefined;
    return { effectiveOffset: offset, effectiveLimit, usingDefaultTail };
}
function defaultTailNote(totalLines, usingDefaultTail) {
    if (!usingDefaultTail || totalLines <= DEFAULT_LOG_TAIL_LINES) {
        return "";
    }
    return `\n\n[showing last ${DEFAULT_LOG_TAIL_LINES} of ${totalLines} lines; pass offset/limit to page]`;
}
const MAX_POLL_WAIT_MS = 120000;
function resolvePollWaitMs(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
        return Math.max(0, Math.min(MAX_POLL_WAIT_MS, Math.floor(value)));
    }
    if (typeof value === "string") {
        const parsed = Number.parseInt(value.trim(), 10);
        if (Number.isFinite(parsed)) {
            return Math.max(0, Math.min(MAX_POLL_WAIT_MS, parsed));
        }
    }
    return 0;
}
function failText(text) {
    return {
        content: [
            {
                type: "text",
                text,
            },
        ],
        details: { status: "failed" },
    };
}
function recordPollRetrySuggestion(sessionId, hasNewOutput) {
    try {
        const sessionState = (0, diagnostic_session_state_js_1.getDiagnosticSessionState)({ sessionId });
        return (0, command_poll_backoff_js_1.recordCommandPoll)(sessionState, sessionId, hasNewOutput);
    }
    catch {
        return undefined;
    }
}
function resetPollRetrySuggestion(sessionId) {
    try {
        const sessionState = (0, diagnostic_session_state_js_1.getDiagnosticSessionState)({ sessionId });
        (0, command_poll_backoff_js_1.resetCommandPollCount)(sessionState, sessionId);
    }
    catch {
        // Ignore diagnostics state failures for process tool behavior.
    }
}
function createProcessTool(defaults) {
    if (defaults?.cleanupMs !== undefined) {
        (0, bash_process_registry_js_1.setJobTtlMs)(defaults.cleanupMs);
    }
    const scopeKey = defaults?.scopeKey;
    const supervisor = (0, index_js_1.getProcessSupervisor)();
    const isInScope = (session) => !scopeKey || session?.scopeKey === scopeKey;
    const cancelManagedSession = (sessionId) => {
        const record = supervisor.getRecord(sessionId);
        if (!record || record.state === "exited") {
            return false;
        }
        supervisor.cancel(sessionId, "manual-cancel");
        return true;
    };
    const terminateSessionFallback = (session) => {
        const pid = session.pid ?? session.child?.pid;
        if (typeof pid !== "number" || !Number.isFinite(pid) || pid <= 0) {
            return false;
        }
        (0, kill_tree_js_1.killProcessTree)(pid);
        return true;
    };
    return {
        name: "process",
        label: "process",
        displaySummary: tool_description_presets_js_1.PROCESS_TOOL_DISPLAY_SUMMARY,
        description: (0, bash_tools_descriptions_js_1.describeProcessTool)({ hasCronTool: defaults?.hasCronTool === true }),
        parameters: bash_tools_schemas_js_1.processSchema,
        execute: async (_toolCallId, args, _signal, _onUpdate) => {
            const params = args;
            if (params.action === "list") {
                const running = (0, bash_process_registry_js_1.listRunningSessions)()
                    .filter((s) => isInScope(s))
                    .map((s) => ({
                    sessionId: s.id,
                    status: "running",
                    pid: s.pid ?? undefined,
                    startedAt: s.startedAt,
                    runtimeMs: Date.now() - s.startedAt,
                    cwd: s.cwd,
                    command: s.command,
                    name: (0, bash_tools_shared_js_1.deriveSessionName)(s.command),
                    tail: s.tail,
                    truncated: s.truncated,
                }));
                const finished = (0, bash_process_registry_js_1.listFinishedSessions)()
                    .filter((s) => isInScope(s))
                    .map((s) => ({
                    sessionId: s.id,
                    status: s.status,
                    startedAt: s.startedAt,
                    endedAt: s.endedAt,
                    runtimeMs: s.endedAt - s.startedAt,
                    cwd: s.cwd,
                    command: s.command,
                    name: (0, bash_tools_shared_js_1.deriveSessionName)(s.command),
                    tail: s.tail,
                    truncated: s.truncated,
                    exitCode: s.exitCode ?? undefined,
                    exitSignal: s.exitSignal ?? undefined,
                }));
                const lines = [...running, ...finished]
                    .toSorted((a, b) => b.startedAt - a.startedAt)
                    .map((s) => {
                    const label = s.name ? (0, bash_tools_shared_js_1.truncateMiddle)(s.name, 80) : (0, bash_tools_shared_js_1.truncateMiddle)(s.command, 120);
                    return `${s.sessionId} ${(0, bash_tools_shared_js_1.pad)(s.status, 9)} ${(0, format_duration_ts_1.formatDurationCompact)(s.runtimeMs) ?? "n/a"} :: ${label}`;
                });
                return {
                    content: [
                        {
                            type: "text",
                            text: lines.join("\n") || "No running or recent sessions.",
                        },
                    ],
                    details: { status: "completed", sessions: [...running, ...finished] },
                };
            }
            if (!params.sessionId) {
                return {
                    content: [{ type: "text", text: "sessionId is required for this action." }],
                    details: { status: "failed" },
                };
            }
            const session = (0, bash_process_registry_js_1.getSession)(params.sessionId);
            const finished = (0, bash_process_registry_js_1.getFinishedSession)(params.sessionId);
            const scopedSession = isInScope(session) ? session : undefined;
            const scopedFinished = isInScope(finished) ? finished : undefined;
            const failedResult = (text) => ({
                content: [{ type: "text", text }],
                details: { status: "failed" },
            });
            const resolveBackgroundedWritableStdin = () => {
                if (!scopedSession) {
                    return {
                        ok: false,
                        result: failedResult(`No active session found for ${params.sessionId}`),
                    };
                }
                if (!scopedSession.backgrounded) {
                    return {
                        ok: false,
                        result: failedResult(`Session ${params.sessionId} is not backgrounded.`),
                    };
                }
                const stdin = scopedSession.stdin ?? scopedSession.child?.stdin;
                if (!stdin || stdin.destroyed) {
                    return {
                        ok: false,
                        result: failedResult(`Session ${params.sessionId} stdin is not writable.`),
                    };
                }
                return { ok: true, session: scopedSession, stdin: stdin };
            };
            const writeToStdin = async (stdin, data) => {
                await new Promise((resolve, reject) => {
                    stdin.write(data, (err) => {
                        if (err) {
                            reject(err);
                        }
                        else {
                            resolve();
                        }
                    });
                });
            };
            const runningSessionResult = (session, text) => ({
                content: [{ type: "text", text }],
                details: {
                    status: "running",
                    sessionId: params.sessionId,
                    name: (0, bash_tools_shared_js_1.deriveSessionName)(session.command),
                },
            });
            switch (params.action) {
                case "poll": {
                    if (!scopedSession) {
                        if (scopedFinished) {
                            resetPollRetrySuggestion(params.sessionId);
                            return {
                                content: [
                                    {
                                        type: "text",
                                        text: (scopedFinished.tail ||
                                            `(no output recorded${scopedFinished.truncated ? " — truncated to cap" : ""})`) +
                                            `\n\nProcess exited with ${scopedFinished.exitSignal
                                                ? `signal ${scopedFinished.exitSignal}`
                                                : `code ${scopedFinished.exitCode ?? 0}`}.`,
                                    },
                                ],
                                details: {
                                    status: scopedFinished.status === "completed" ? "completed" : "failed",
                                    sessionId: params.sessionId,
                                    exitCode: scopedFinished.exitCode ?? undefined,
                                    aggregated: scopedFinished.aggregated,
                                    name: (0, bash_tools_shared_js_1.deriveSessionName)(scopedFinished.command),
                                },
                            };
                        }
                        resetPollRetrySuggestion(params.sessionId);
                        return failText(`No session found for ${params.sessionId}`);
                    }
                    if (!scopedSession.backgrounded) {
                        return failText(`Session ${params.sessionId} is not backgrounded.`);
                    }
                    const pollWaitMs = resolvePollWaitMs(params.timeout);
                    if (pollWaitMs > 0 && !scopedSession.exited) {
                        const deadline = Date.now() + pollWaitMs;
                        while (!scopedSession.exited && Date.now() < deadline) {
                            await new Promise((resolve) => setTimeout(resolve, Math.max(0, Math.min(250, deadline - Date.now()))));
                        }
                    }
                    const { stdout, stderr } = (0, bash_process_registry_js_1.drainSession)(scopedSession);
                    const exited = scopedSession.exited;
                    const exitCode = scopedSession.exitCode ?? 0;
                    const exitSignal = scopedSession.exitSignal ?? undefined;
                    if (exited) {
                        const status = exitCode === 0 && exitSignal == null ? "completed" : "failed";
                        (0, bash_process_registry_js_1.markExited)(scopedSession, scopedSession.exitCode ?? null, scopedSession.exitSignal ?? null, status);
                    }
                    const status = exited
                        ? exitCode === 0 && exitSignal == null
                            ? "completed"
                            : "failed"
                        : "running";
                    const output = [stdout.trimEnd(), stderr.trimEnd()].filter(Boolean).join("\n").trim();
                    const hasNewOutput = output.length > 0;
                    const retryInMs = exited
                        ? undefined
                        : recordPollRetrySuggestion(params.sessionId, hasNewOutput);
                    if (exited) {
                        resetPollRetrySuggestion(params.sessionId);
                    }
                    return {
                        content: [
                            {
                                type: "text",
                                text: (output || "(no new output)") +
                                    (exited
                                        ? `\n\nProcess exited with ${exitSignal ? `signal ${exitSignal}` : `code ${exitCode}`}.`
                                        : "\n\nProcess still running."),
                            },
                        ],
                        details: {
                            status,
                            sessionId: params.sessionId,
                            exitCode: exited ? exitCode : undefined,
                            aggregated: scopedSession.aggregated,
                            name: (0, bash_tools_shared_js_1.deriveSessionName)(scopedSession.command),
                            ...(typeof retryInMs === "number" ? { retryInMs } : {}),
                        },
                    };
                }
                case "log": {
                    if (scopedSession) {
                        if (!scopedSession.backgrounded) {
                            return {
                                content: [
                                    {
                                        type: "text",
                                        text: `Session ${params.sessionId} is not backgrounded.`,
                                    },
                                ],
                                details: { status: "failed" },
                            };
                        }
                        const window = resolveLogSliceWindow(params.offset, params.limit);
                        const { slice, totalLines, totalChars } = (0, bash_tools_shared_js_1.sliceLogLines)(scopedSession.aggregated, window.effectiveOffset, window.effectiveLimit);
                        const logDefaultTailNote = defaultTailNote(totalLines, window.usingDefaultTail);
                        return {
                            content: [{ type: "text", text: (slice || "(no output yet)") + logDefaultTailNote }],
                            details: {
                                status: scopedSession.exited ? "completed" : "running",
                                sessionId: params.sessionId,
                                total: totalLines,
                                totalLines,
                                totalChars,
                                truncated: scopedSession.truncated,
                                name: (0, bash_tools_shared_js_1.deriveSessionName)(scopedSession.command),
                            },
                        };
                    }
                    if (scopedFinished) {
                        const window = resolveLogSliceWindow(params.offset, params.limit);
                        const { slice, totalLines, totalChars } = (0, bash_tools_shared_js_1.sliceLogLines)(scopedFinished.aggregated, window.effectiveOffset, window.effectiveLimit);
                        const status = scopedFinished.status === "completed" ? "completed" : "failed";
                        const logDefaultTailNote = defaultTailNote(totalLines, window.usingDefaultTail);
                        return {
                            content: [
                                { type: "text", text: (slice || "(no output recorded)") + logDefaultTailNote },
                            ],
                            details: {
                                status,
                                sessionId: params.sessionId,
                                total: totalLines,
                                totalLines,
                                totalChars,
                                truncated: scopedFinished.truncated,
                                exitCode: scopedFinished.exitCode ?? undefined,
                                exitSignal: scopedFinished.exitSignal ?? undefined,
                                name: (0, bash_tools_shared_js_1.deriveSessionName)(scopedFinished.command),
                            },
                        };
                    }
                    return {
                        content: [
                            {
                                type: "text",
                                text: `No session found for ${params.sessionId}`,
                            },
                        ],
                        details: { status: "failed" },
                    };
                }
                case "write": {
                    const resolved = resolveBackgroundedWritableStdin();
                    if (!resolved.ok) {
                        return resolved.result;
                    }
                    await writeToStdin(resolved.stdin, params.data ?? "");
                    if (params.eof) {
                        resolved.stdin.end();
                    }
                    return runningSessionResult(resolved.session, `Wrote ${(params.data ?? "").length} bytes to session ${params.sessionId}${params.eof ? " (stdin closed)" : ""}.`);
                }
                case "send-keys": {
                    const resolved = resolveBackgroundedWritableStdin();
                    if (!resolved.ok) {
                        return resolved.result;
                    }
                    return await (0, bash_tools_process_send_keys_js_1.handleProcessSendKeys)({
                        sessionId: params.sessionId,
                        session: resolved.session,
                        stdin: resolved.stdin,
                        keys: params.keys,
                        hex: params.hex,
                        literal: params.literal,
                    });
                }
                case "submit": {
                    const resolved = resolveBackgroundedWritableStdin();
                    if (!resolved.ok) {
                        return resolved.result;
                    }
                    await writeToStdin(resolved.stdin, "\r");
                    return runningSessionResult(resolved.session, `Submitted session ${params.sessionId} (sent CR).`);
                }
                case "paste": {
                    const resolved = resolveBackgroundedWritableStdin();
                    if (!resolved.ok) {
                        return resolved.result;
                    }
                    const payload = (0, pty_keys_js_1.encodePaste)(params.text ?? "", params.bracketed !== false);
                    if (!payload) {
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: "No paste text provided.",
                                },
                            ],
                            details: { status: "failed" },
                        };
                    }
                    await writeToStdin(resolved.stdin, payload);
                    return runningSessionResult(resolved.session, `Pasted ${params.text?.length ?? 0} chars to session ${params.sessionId}.`);
                }
                case "kill": {
                    if (!scopedSession) {
                        return failText(`No active session found for ${params.sessionId}`);
                    }
                    if (!scopedSession.backgrounded) {
                        return failText(`Session ${params.sessionId} is not backgrounded.`);
                    }
                    const canceled = cancelManagedSession(scopedSession.id);
                    if (!canceled) {
                        const terminated = terminateSessionFallback(scopedSession);
                        if (!terminated) {
                            return failText(`Unable to terminate session ${params.sessionId}: no active supervisor run or process id.`);
                        }
                        (0, bash_process_registry_js_1.markExited)(scopedSession, null, "SIGKILL", "failed");
                    }
                    resetPollRetrySuggestion(params.sessionId);
                    return {
                        content: [
                            {
                                type: "text",
                                text: canceled
                                    ? `Termination requested for session ${params.sessionId}.`
                                    : `Killed session ${params.sessionId}.`,
                            },
                        ],
                        details: {
                            status: "failed",
                            name: scopedSession ? (0, bash_tools_shared_js_1.deriveSessionName)(scopedSession.command) : undefined,
                        },
                    };
                }
                case "clear": {
                    if (scopedFinished) {
                        resetPollRetrySuggestion(params.sessionId);
                        (0, bash_process_registry_js_1.deleteSession)(params.sessionId);
                        return {
                            content: [{ type: "text", text: `Cleared session ${params.sessionId}.` }],
                            details: { status: "completed" },
                        };
                    }
                    return {
                        content: [
                            {
                                type: "text",
                                text: `No finished session found for ${params.sessionId}`,
                            },
                        ],
                        details: { status: "failed" },
                    };
                }
                case "remove": {
                    if (scopedSession) {
                        const canceled = cancelManagedSession(scopedSession.id);
                        if (canceled) {
                            // Keep remove semantics deterministic: drop from process registry now.
                            scopedSession.backgrounded = false;
                            (0, bash_process_registry_js_1.deleteSession)(params.sessionId);
                        }
                        else {
                            const terminated = terminateSessionFallback(scopedSession);
                            if (!terminated) {
                                return failText(`Unable to remove session ${params.sessionId}: no active supervisor run or process id.`);
                            }
                            (0, bash_process_registry_js_1.markExited)(scopedSession, null, "SIGKILL", "failed");
                            (0, bash_process_registry_js_1.deleteSession)(params.sessionId);
                        }
                        resetPollRetrySuggestion(params.sessionId);
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: canceled
                                        ? `Removed session ${params.sessionId} (termination requested).`
                                        : `Removed session ${params.sessionId}.`,
                                },
                            ],
                            details: {
                                status: "failed",
                                name: scopedSession ? (0, bash_tools_shared_js_1.deriveSessionName)(scopedSession.command) : undefined,
                            },
                        };
                    }
                    if (scopedFinished) {
                        resetPollRetrySuggestion(params.sessionId);
                        (0, bash_process_registry_js_1.deleteSession)(params.sessionId);
                        return {
                            content: [{ type: "text", text: `Removed session ${params.sessionId}.` }],
                            details: { status: "completed" },
                        };
                    }
                    return {
                        content: [
                            {
                                type: "text",
                                text: `No session found for ${params.sessionId}`,
                            },
                        ],
                        details: { status: "failed" },
                    };
                }
            }
            return {
                content: [{ type: "text", text: `Unknown action ${params.action}` }],
                details: { status: "failed" },
            };
        },
    };
}
exports.processTool = createProcessTool();
