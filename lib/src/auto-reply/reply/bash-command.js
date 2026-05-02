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
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleBashChatCommand = handleBashChatCommand;
exports.resetBashChatCommandForTests = resetBashChatCommandForTests;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const bash_process_registry_js_1 = require("../../agents/bash-process-registry.js");
const bash_tools_js_1 = require("../../agents/bash-tools.js");
const sandbox_js_1 = require("../../agents/sandbox.js");
const commands_flags_js_1 = require("../../config/commands.flags.js");
const globals_js_1 = require("../../globals.js");
const errors_js_1 = require("../../infra/errors.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const command_gates_js_1 = require("./command-gates.js");
const elevated_unavailable_js_1 = require("./elevated-unavailable.js");
const mentions_js_1 = require("./mentions.js");
const CHAT_BASH_SCOPE_KEY = "chat:bash";
const DEFAULT_FOREGROUND_MS = 2000;
const MAX_FOREGROUND_MS = 30000;
let activeJob = null;
function resolveForegroundMs(cfg) {
    const raw = cfg.commands?.bashForegroundMs;
    if (typeof raw !== "number" || Number.isNaN(raw)) {
        return DEFAULT_FOREGROUND_MS;
    }
    return (0, utils_js_1.clampInt)(raw, 0, MAX_FOREGROUND_MS);
}
function formatSessionSnippet(sessionId) {
    const trimmed = sessionId.trim();
    if (trimmed.length <= 12) {
        return trimmed;
    }
    return `${trimmed.slice(0, 8)}…`;
}
function formatOutputBlock(text) {
    const trimmed = text.trim();
    if (!trimmed) {
        return "(no output)";
    }
    return `\`\`\`txt\n${trimmed}\n\`\`\``;
}
function parseBashRequest(raw) {
    const trimmed = raw.trimStart();
    let restSource = "";
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed).startsWith("/bash")) {
        const match = trimmed.match(/^\/bash(?:\s*:\s*|\s+|$)([\s\S]*)$/i);
        if (!match) {
            return null;
        }
        restSource = match[1] ?? "";
    }
    else if (trimmed.startsWith("!")) {
        restSource = trimmed.slice(1);
        if (restSource.trimStart().startsWith(":")) {
            restSource = restSource.trimStart().slice(1);
        }
    }
    else {
        return null;
    }
    const rest = restSource.trimStart();
    if (!rest) {
        return { action: "help" };
    }
    const tokenMatch = rest.match(/^(\S+)(?:\s+([\s\S]+))?$/);
    const token = (0, string_coerce_js_1.normalizeOptionalString)(tokenMatch?.[1]) ?? "";
    const remainder = (0, string_coerce_js_1.normalizeOptionalString)(tokenMatch?.[2]) ?? "";
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(token);
    if (lowered === "poll") {
        return { action: "poll", sessionId: remainder || undefined };
    }
    if (lowered === "stop") {
        return { action: "stop", sessionId: remainder || undefined };
    }
    if (lowered === "help") {
        return { action: "help" };
    }
    return { action: "run", command: rest };
}
function resolveRawCommandBody(params) {
    const source = params.ctx.CommandBody ?? params.ctx.RawBody ?? params.ctx.Body ?? "";
    const stripped = (0, mentions_js_1.stripStructuralPrefixes)(source);
    return params.isGroup
        ? (0, mentions_js_1.stripMentions)(stripped, params.ctx, params.cfg, params.agentId)
        : stripped;
}
function getScopedSession(sessionId) {
    const running = (0, bash_process_registry_js_1.getSession)(sessionId);
    if (running && running.scopeKey === CHAT_BASH_SCOPE_KEY) {
        return { running };
    }
    const finished = (0, bash_process_registry_js_1.getFinishedSession)(sessionId);
    if (finished && finished.scopeKey === CHAT_BASH_SCOPE_KEY) {
        return { finished };
    }
    return {};
}
function ensureActiveJobState() {
    if (!activeJob) {
        return null;
    }
    if (activeJob.state === "starting") {
        return activeJob;
    }
    const { running, finished } = getScopedSession(activeJob.sessionId);
    if (running) {
        return activeJob;
    }
    if (finished) {
        activeJob = null;
        return null;
    }
    activeJob = null;
    return null;
}
function attachActiveWatcher(sessionId) {
    if (!activeJob || activeJob.state !== "running") {
        return;
    }
    if (activeJob.sessionId !== sessionId) {
        return;
    }
    if (activeJob.watcherAttached) {
        return;
    }
    const { running } = getScopedSession(sessionId);
    const child = running?.child;
    if (!child) {
        return;
    }
    activeJob.watcherAttached = true;
    child.once("close", () => {
        if (activeJob?.state === "running" && activeJob.sessionId === sessionId) {
            activeJob = null;
        }
    });
}
function buildUsageReply() {
    return {
        text: [
            "⚙️ Usage:",
            "- ! <command>",
            "- !poll | ! poll",
            "- !stop | ! stop",
            "- /bash ... (alias; same subcommands as !)",
        ].join("\n"),
    };
}
async function handleBashChatCommand(params) {
    if (!(0, commands_flags_js_1.isCommandFlagEnabled)(params.cfg, "bash")) {
        return (0, command_gates_js_1.buildDisabledCommandReply)({
            label: "bash",
            configKey: "bash",
            docsUrl: "https://docs.openclaw.ai/tools/slash-commands#config",
        });
    }
    const agentId = params.agentId ??
        (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey: params.sessionKey,
            config: params.cfg,
        });
    if (!params.elevated.enabled || !params.elevated.allowed) {
        const runtimeSandboxed = (0, sandbox_js_1.resolveSandboxRuntimeStatus)({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
        }).sandboxed;
        return {
            text: (0, elevated_unavailable_js_1.formatElevatedUnavailableMessage)({
                runtimeSandboxed,
                failures: params.elevated.failures,
                sessionKey: params.sessionKey,
            }),
        };
    }
    const rawBody = resolveRawCommandBody({
        ctx: params.ctx,
        cfg: params.cfg,
        agentId,
        isGroup: params.isGroup,
    }).trim();
    const request = parseBashRequest(rawBody);
    if (!request) {
        return { text: "⚠️ Unrecognized bash request." };
    }
    const liveJob = ensureActiveJobState();
    if (request.action === "help") {
        return buildUsageReply();
    }
    if (request.action === "poll") {
        const sessionId = (0, string_coerce_js_1.normalizeOptionalString)(request.sessionId) ||
            (liveJob?.state === "running" ? liveJob.sessionId : "");
        if (!sessionId) {
            return { text: "⚙️ No active bash job." };
        }
        const { running, finished } = getScopedSession(sessionId);
        if (running) {
            attachActiveWatcher(sessionId);
            const runtimeSec = Math.max(0, Math.floor((Date.now() - running.startedAt) / 1000));
            const tail = running.tail || "(no output yet)";
            return {
                text: [
                    `⚙️ bash still running (session ${formatSessionSnippet(sessionId)}, ${runtimeSec}s).`,
                    formatOutputBlock(tail),
                    "Hint: !stop (or /bash stop)",
                ].join("\n"),
            };
        }
        if (finished) {
            if (activeJob?.state === "running" && activeJob.sessionId === sessionId) {
                activeJob = null;
            }
            const exitLabel = finished.exitSignal
                ? `signal ${String(finished.exitSignal)}`
                : `code ${String(finished.exitCode ?? 0)}`;
            const prefix = finished.status === "completed" ? "⚙️" : "⚠️";
            return {
                text: [
                    `${prefix} bash finished (session ${formatSessionSnippet(sessionId)}).`,
                    `Exit: ${exitLabel}`,
                    formatOutputBlock(finished.aggregated || finished.tail),
                ].join("\n"),
            };
        }
        if (activeJob?.state === "running" && activeJob.sessionId === sessionId) {
            activeJob = null;
        }
        return {
            text: `⚙️ No bash session found for ${formatSessionSnippet(sessionId)}.`,
        };
    }
    if (request.action === "stop") {
        const sessionId = (0, string_coerce_js_1.normalizeOptionalString)(request.sessionId) ||
            (liveJob?.state === "running" ? liveJob.sessionId : "");
        if (!sessionId) {
            return { text: "⚙️ No active bash job." };
        }
        const { running } = getScopedSession(sessionId);
        if (!running) {
            if (activeJob?.state === "running" && activeJob.sessionId === sessionId) {
                activeJob = null;
            }
            return {
                text: `⚙️ No running bash job found for ${formatSessionSnippet(sessionId)}.`,
            };
        }
        if (!running.backgrounded) {
            return {
                text: `⚠️ Session ${formatSessionSnippet(sessionId)} is not backgrounded.`,
            };
        }
        const pid = running.pid ?? running.child?.pid;
        if (!pid) {
            return {
                text: `⚠️ Unable to stop bash session ${formatSessionSnippet(sessionId)} because no process ID is available. Use !poll ${sessionId} to check whether it exits on its own.`,
            };
        }
        const { killProcessTree } = await Promise.resolve().then(() => __importStar(require("../../process/kill-tree.js")));
        killProcessTree(pid);
        return {
            text: `⚙️ bash stopping (session ${formatSessionSnippet(sessionId)}). Use !poll ${sessionId} to confirm exit.`,
        };
    }
    // request.action === "run"
    if (liveJob) {
        const label = liveJob.state === "running" ? formatSessionSnippet(liveJob.sessionId) : "starting";
        return {
            text: `⚠️ A bash job is already running (${label}). Use !poll / !stop (or /bash poll / /bash stop).`,
        };
    }
    const commandText = request.command.trim();
    if (!commandText) {
        return buildUsageReply();
    }
    activeJob = {
        state: "starting",
        startedAt: Date.now(),
        command: commandText,
    };
    try {
        const foregroundMs = resolveForegroundMs(params.cfg);
        const shouldBackgroundImmediately = foregroundMs <= 0;
        const timeoutSec = params.cfg.tools?.exec?.timeoutSec;
        const notifyOnExit = params.cfg.tools?.exec?.notifyOnExit;
        const notifyOnExitEmptySuccess = params.cfg.tools?.exec?.notifyOnExitEmptySuccess;
        const execTool = (0, bash_tools_js_1.createExecTool)({
            scopeKey: CHAT_BASH_SCOPE_KEY,
            allowBackground: true,
            timeoutSec,
            sessionKey: params.sessionKey,
            notifyOnExit,
            notifyOnExitEmptySuccess,
            elevated: {
                enabled: params.elevated.enabled,
                allowed: params.elevated.allowed,
                defaultLevel: "on",
            },
        });
        const result = await execTool.execute("chat-bash", {
            command: commandText,
            background: shouldBackgroundImmediately,
            yieldMs: shouldBackgroundImmediately ? undefined : foregroundMs,
            timeout: timeoutSec,
            elevated: true,
        });
        if (result.details?.status === "running") {
            const sessionId = result.details.sessionId;
            activeJob = {
                state: "running",
                sessionId,
                startedAt: result.details.startedAt,
                command: commandText,
                watcherAttached: false,
            };
            attachActiveWatcher(sessionId);
            const snippet = formatSessionSnippet(sessionId);
            (0, globals_js_1.logVerbose)(`Started bash session ${snippet}: ${commandText}`);
            return {
                text: `⚙️ bash started (session ${sessionId}). Still running; use !poll / !stop (or /bash poll / /bash stop).`,
            };
        }
        // Completed in foreground.
        activeJob = null;
        const exitCode = result.details?.status === "completed" ? result.details.exitCode : 0;
        const output = result.details?.status === "completed"
            ? result.details.aggregated
            : result.content.map((chunk) => (chunk.type === "text" ? chunk.text : "")).join("\n");
        return {
            text: [
                `⚙️ bash: ${commandText}`,
                `Exit: ${exitCode}`,
                formatOutputBlock(output || "(no output)"),
            ].join("\n"),
        };
    }
    catch (err) {
        activeJob = null;
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return {
            text: [`⚠️ bash failed: ${commandText}`, formatOutputBlock(message)].join("\n"),
        };
    }
}
function resetBashChatCommandForTests() {
    activeJob = null;
}
