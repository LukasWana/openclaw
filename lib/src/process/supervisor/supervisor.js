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
exports.createProcessSupervisor = createProcessSupervisor;
const node_crypto_1 = __importDefault(require("node:crypto"));
const shell_utils_js_1 = require("../../agents/shell-utils.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const child_js_1 = require("./adapters/child.js");
const pty_js_1 = require("./adapters/pty.js");
const registry_js_1 = require("./registry.js");
function clampTimeout(value) {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
        return undefined;
    }
    return Math.max(1, Math.floor(value));
}
function isTimeoutReason(reason) {
    return reason === "overall-timeout" || reason === "no-output-timeout";
}
function createProcessSupervisor() {
    const registry = (0, registry_js_1.createRunRegistry)();
    const active = new Map();
    const cancel = (runId, reason = "manual-cancel") => {
        const current = active.get(runId);
        if (!current) {
            return;
        }
        registry.updateState(runId, "exiting", {
            terminationReason: reason,
        });
        current.run.cancel(reason);
    };
    const cancelScope = (scopeKey, reason = "manual-cancel") => {
        if (!scopeKey.trim()) {
            return;
        }
        for (const [runId, run] of active.entries()) {
            if (run.scopeKey !== scopeKey) {
                continue;
            }
            cancel(runId, reason);
        }
    };
    const spawn = async (input) => {
        const runId = (0, string_coerce_js_1.normalizeOptionalString)(input.runId) ?? node_crypto_1.default.randomUUID();
        const scopeKey = (0, string_coerce_js_1.normalizeOptionalString)(input.scopeKey);
        if (input.replaceExistingScope && scopeKey) {
            cancelScope(scopeKey, "manual-cancel");
        }
        const startedAtMs = Date.now();
        const record = {
            runId,
            sessionId: input.sessionId,
            backendId: input.backendId,
            scopeKey,
            state: "starting",
            startedAtMs,
            lastOutputAtMs: startedAtMs,
            createdAtMs: startedAtMs,
            updatedAtMs: startedAtMs,
        };
        registry.add(record);
        let forcedReason = null;
        let settled = false;
        let stdout = "";
        let stderr = "";
        let timeoutTimer = null;
        let noOutputTimer = null;
        const captureOutput = input.captureOutput !== false;
        const overallTimeoutMs = clampTimeout(input.timeoutMs);
        const noOutputTimeoutMs = clampTimeout(input.noOutputTimeoutMs);
        const setForcedReason = (reason) => {
            if (forcedReason) {
                return;
            }
            forcedReason = reason;
            registry.updateState(runId, "exiting", { terminationReason: reason });
        };
        let cancelAdapter = null;
        const requestCancel = (reason) => {
            setForcedReason(reason);
            cancelAdapter?.(reason);
        };
        const touchOutput = () => {
            registry.touchOutput(runId);
            if (!noOutputTimeoutMs || settled) {
                return;
            }
            if (noOutputTimer) {
                clearTimeout(noOutputTimer);
            }
            noOutputTimer = setTimeout(() => {
                requestCancel("no-output-timeout");
            }, noOutputTimeoutMs);
        };
        try {
            if (input.mode === "child" && input.argv.length === 0) {
                throw new Error("spawn argv cannot be empty");
            }
            const adapter = input.mode === "pty"
                ? await (async () => {
                    const { shell, args: shellArgs } = (0, shell_utils_js_1.getShellConfig)();
                    const ptyCommand = input.ptyCommand.trim();
                    if (!ptyCommand) {
                        throw new Error("PTY command cannot be empty");
                    }
                    return await (0, pty_js_1.createPtyAdapter)({
                        shell,
                        args: [...shellArgs, ptyCommand],
                        cwd: input.cwd,
                        env: input.env,
                    });
                })()
                : await (0, child_js_1.createChildAdapter)({
                    argv: input.argv,
                    cwd: input.cwd,
                    env: input.env,
                    windowsVerbatimArguments: input.windowsVerbatimArguments,
                    input: input.input,
                    stdinMode: input.stdinMode,
                });
            registry.updateState(runId, "running", { pid: adapter.pid });
            const clearTimers = () => {
                if (timeoutTimer) {
                    clearTimeout(timeoutTimer);
                    timeoutTimer = null;
                }
                if (noOutputTimer) {
                    clearTimeout(noOutputTimer);
                    noOutputTimer = null;
                }
            };
            cancelAdapter = (_reason) => {
                if (settled) {
                    return;
                }
                adapter.kill("SIGKILL");
            };
            if (overallTimeoutMs) {
                timeoutTimer = setTimeout(() => {
                    requestCancel("overall-timeout");
                }, overallTimeoutMs);
            }
            if (noOutputTimeoutMs) {
                noOutputTimer = setTimeout(() => {
                    requestCancel("no-output-timeout");
                }, noOutputTimeoutMs);
            }
            adapter.onStdout((chunk) => {
                if (captureOutput) {
                    stdout += chunk;
                }
                input.onStdout?.(chunk);
                touchOutput();
            });
            adapter.onStderr((chunk) => {
                if (captureOutput) {
                    stderr += chunk;
                }
                input.onStderr?.(chunk);
                touchOutput();
            });
            const waitPromise = (async () => {
                const result = await adapter.wait();
                if (settled) {
                    return {
                        reason: forcedReason ?? "exit",
                        exitCode: result.code,
                        exitSignal: result.signal,
                        durationMs: Date.now() - startedAtMs,
                        stdout,
                        stderr,
                        timedOut: isTimeoutReason(forcedReason ?? "exit"),
                        noOutputTimedOut: forcedReason === "no-output-timeout",
                    };
                }
                settled = true;
                clearTimers();
                adapter.dispose();
                active.delete(runId);
                const reason = forcedReason ?? (result.signal != null ? "signal" : "exit");
                const exit = {
                    reason,
                    exitCode: result.code,
                    exitSignal: result.signal,
                    durationMs: Date.now() - startedAtMs,
                    stdout,
                    stderr,
                    timedOut: isTimeoutReason(forcedReason ?? reason),
                    noOutputTimedOut: forcedReason === "no-output-timeout",
                };
                registry.finalize(runId, {
                    reason: exit.reason,
                    exitCode: exit.exitCode,
                    exitSignal: exit.exitSignal,
                });
                return exit;
            })().catch((err) => {
                if (!settled) {
                    settled = true;
                    clearTimers();
                    active.delete(runId);
                    adapter.dispose();
                    registry.finalize(runId, {
                        reason: "spawn-error",
                        exitCode: null,
                        exitSignal: null,
                    });
                }
                throw err;
            });
            const managedRun = {
                runId,
                pid: adapter.pid,
                startedAtMs,
                stdin: adapter.stdin,
                wait: async () => await waitPromise,
                cancel: (reason = "manual-cancel") => {
                    requestCancel(reason);
                },
            };
            active.set(runId, {
                run: managedRun,
                scopeKey,
            });
            return managedRun;
        }
        catch (err) {
            registry.finalize(runId, {
                reason: "spawn-error",
                exitCode: null,
                exitSignal: null,
            });
            const { warnProcessSupervisorSpawnFailure } = await Promise.resolve().then(() => __importStar(require("./supervisor-log.runtime.js")));
            warnProcessSupervisorSpawnFailure(`spawn failed: runId=${runId} reason=${String(err)}`);
            throw err;
        }
    };
    return {
        spawn,
        cancel,
        cancelScope,
        reconcileOrphans: async () => {
            // Deliberate no-op: this supervisor uses in-memory ownership only.
            // Active runs are not recovered after process restart in the current model.
        },
        getRecord: (runId) => registry.get(runId),
    };
}
