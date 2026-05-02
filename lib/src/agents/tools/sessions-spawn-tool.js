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
exports.createSessionsSpawnTool = createSessionsSpawnTool;
const typebox_1 = require("@sinclair/typebox");
const config_js_1 = require("../../config/config.js");
const call_js_1 = require("../../gateway/call.js");
const delivery_context_js_1 = require("../../utils/delivery-context.js");
const typebox_js_1 = require("../schema/typebox.js");
const subagent_registry_js_1 = require("../subagent-registry.js");
const subagent_spawn_js_1 = require("../subagent-spawn.js");
const tool_description_presets_js_1 = require("../tool-description-presets.js");
const common_js_1 = require("./common.js");
const sessions_helpers_js_1 = require("./sessions-helpers.js");
const SESSIONS_SPAWN_RUNTIMES = ["subagent", "acp"];
const SESSIONS_SPAWN_SANDBOX_MODES = ["inherit", "require"];
// Keep the schema local to avoid a circular import through acp-spawn/openclaw-tools.
const SESSIONS_SPAWN_ACP_STREAM_TARGETS = ["parent"];
const UNSUPPORTED_SESSIONS_SPAWN_PARAM_KEYS = [
    "target",
    "transport",
    "channel",
    "to",
    "threadId",
    "thread_id",
    "replyTo",
    "reply_to",
];
let acpSpawnModulePromise;
async function loadAcpSpawnModule() {
    acpSpawnModulePromise ?? (acpSpawnModulePromise = Promise.resolve().then(() => __importStar(require("../acp-spawn.js"))));
    return await acpSpawnModulePromise;
}
function summarizeError(err) {
    if (err instanceof Error) {
        return err.message;
    }
    if (typeof err === "string") {
        return err;
    }
    return "error";
}
function resolveTrackedSpawnMode(params) {
    if (params.requestedMode === "run" || params.requestedMode === "session") {
        return params.requestedMode;
    }
    return params.threadRequested ? "session" : "run";
}
async function cleanupUntrackedAcpSession(sessionKey) {
    const key = sessionKey.trim();
    if (!key) {
        return;
    }
    try {
        await (0, call_js_1.callGateway)({
            method: "sessions.delete",
            params: {
                key,
                deleteTranscript: true,
                emitLifecycleHooks: false,
            },
            timeoutMs: 10000,
        });
    }
    catch {
        // Best-effort cleanup only.
    }
}
const SessionsSpawnToolSchema = typebox_1.Type.Object({
    task: typebox_1.Type.String(),
    label: typebox_1.Type.Optional(typebox_1.Type.String()),
    runtime: (0, typebox_js_1.optionalStringEnum)(SESSIONS_SPAWN_RUNTIMES),
    agentId: typebox_1.Type.Optional(typebox_1.Type.String()),
    resumeSessionId: typebox_1.Type.Optional(typebox_1.Type.String({
        description: 'Resume an existing agent session by its ID (e.g. a Codex session UUID from ~/.codex/sessions/). Requires runtime="acp". The agent replays conversation history via session/load instead of starting fresh.',
    })),
    model: typebox_1.Type.Optional(typebox_1.Type.String()),
    thinking: typebox_1.Type.Optional(typebox_1.Type.String()),
    cwd: typebox_1.Type.Optional(typebox_1.Type.String()),
    runTimeoutSeconds: typebox_1.Type.Optional(typebox_1.Type.Number({ minimum: 0 })),
    // Back-compat: older callers used timeoutSeconds for this tool.
    timeoutSeconds: typebox_1.Type.Optional(typebox_1.Type.Number({ minimum: 0 })),
    thread: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    mode: (0, typebox_js_1.optionalStringEnum)(subagent_spawn_js_1.SUBAGENT_SPAWN_MODES),
    cleanup: (0, typebox_js_1.optionalStringEnum)(["delete", "keep"]),
    sandbox: (0, typebox_js_1.optionalStringEnum)(SESSIONS_SPAWN_SANDBOX_MODES),
    streamTo: (0, typebox_js_1.optionalStringEnum)(SESSIONS_SPAWN_ACP_STREAM_TARGETS),
    lightContext: typebox_1.Type.Optional(typebox_1.Type.Boolean({
        description: "When true, spawned subagent runs use lightweight bootstrap context. Only applies to runtime='subagent'.",
    })),
    // Inline attachments (snapshot-by-value).
    // NOTE: Attachment contents are redacted from transcript persistence by sanitizeToolCallInputs.
    attachments: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.Object({
        name: typebox_1.Type.String(),
        content: typebox_1.Type.String(),
        encoding: typebox_1.Type.Optional((0, typebox_js_1.optionalStringEnum)(["utf8", "base64"])),
        mimeType: typebox_1.Type.Optional(typebox_1.Type.String()),
    }), { maxItems: 50 })),
    attachAs: typebox_1.Type.Optional(typebox_1.Type.Object({
        // Where the spawned agent should look for attachments.
        // Kept as a hint; implementation materializes into the child workspace.
        mountPath: typebox_1.Type.Optional(typebox_1.Type.String()),
    })),
});
function createSessionsSpawnTool(opts) {
    return {
        label: "Sessions",
        name: "sessions_spawn",
        displaySummary: tool_description_presets_js_1.SESSIONS_SPAWN_TOOL_DISPLAY_SUMMARY,
        description: (0, tool_description_presets_js_1.describeSessionsSpawnTool)(),
        parameters: SessionsSpawnToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const unsupportedParam = UNSUPPORTED_SESSIONS_SPAWN_PARAM_KEYS.find((key) => Object.hasOwn(params, key));
            if (unsupportedParam) {
                throw new common_js_1.ToolInputError(`sessions_spawn does not support "${unsupportedParam}". Use "message" or "sessions_send" for channel delivery.`);
            }
            const task = (0, common_js_1.readStringParam)(params, "task", { required: true });
            const label = (0, common_js_1.readStringParam)(params, "label") ?? "";
            const runtime = params.runtime === "acp" ? "acp" : "subagent";
            const requestedAgentId = (0, common_js_1.readStringParam)(params, "agentId");
            const resumeSessionId = (0, common_js_1.readStringParam)(params, "resumeSessionId");
            const modelOverride = (0, common_js_1.readStringParam)(params, "model");
            const thinkingOverrideRaw = (0, common_js_1.readStringParam)(params, "thinking");
            const cwd = (0, common_js_1.readStringParam)(params, "cwd");
            const mode = params.mode === "run" || params.mode === "session" ? params.mode : undefined;
            const cleanup = params.cleanup === "keep" || params.cleanup === "delete" ? params.cleanup : "keep";
            const expectsCompletionMessage = params.expectsCompletionMessage !== false;
            const sandbox = params.sandbox === "require" ? "require" : "inherit";
            const streamTo = params.streamTo === "parent" ? "parent" : undefined;
            const lightContext = params.lightContext === true;
            if (runtime === "acp" && lightContext) {
                throw new Error("lightContext is only supported for runtime='subagent'.");
            }
            // Back-compat: older callers used timeoutSeconds for this tool.
            const timeoutSecondsCandidate = typeof params.runTimeoutSeconds === "number"
                ? params.runTimeoutSeconds
                : typeof params.timeoutSeconds === "number"
                    ? params.timeoutSeconds
                    : undefined;
            const runTimeoutSeconds = typeof timeoutSecondsCandidate === "number" && Number.isFinite(timeoutSecondsCandidate)
                ? Math.max(0, Math.floor(timeoutSecondsCandidate))
                : undefined;
            const thread = params.thread === true;
            const attachments = Array.isArray(params.attachments)
                ? params.attachments
                : undefined;
            if (streamTo && runtime !== "acp") {
                return (0, common_js_1.jsonResult)({
                    status: "error",
                    error: `streamTo is only supported for runtime=acp; got runtime=${runtime}`,
                });
            }
            if (resumeSessionId && runtime !== "acp") {
                return (0, common_js_1.jsonResult)({
                    status: "error",
                    error: `resumeSessionId is only supported for runtime=acp; got runtime=${runtime}`,
                });
            }
            if (runtime === "acp") {
                const { isSpawnAcpAcceptedResult, spawnAcpDirect } = await loadAcpSpawnModule();
                if (Array.isArray(attachments) && attachments.length > 0) {
                    return (0, common_js_1.jsonResult)({
                        status: "error",
                        error: "attachments are currently unsupported for runtime=acp; use runtime=subagent or remove attachments",
                    });
                }
                const result = await spawnAcpDirect({
                    task,
                    label: label || undefined,
                    agentId: requestedAgentId,
                    resumeSessionId,
                    cwd,
                    mode: mode === "run" || mode === "session" ? mode : undefined,
                    thread,
                    sandbox,
                    streamTo,
                }, {
                    agentSessionKey: opts?.agentSessionKey,
                    agentChannel: opts?.agentChannel,
                    agentAccountId: opts?.agentAccountId,
                    agentTo: opts?.agentTo,
                    agentThreadId: opts?.agentThreadId,
                    agentGroupId: opts?.agentGroupId ?? undefined,
                    sandboxed: opts?.sandboxed,
                });
                const childSessionKey = result.childSessionKey?.trim();
                const childRunId = isSpawnAcpAcceptedResult(result) ? result.runId?.trim() : undefined;
                const shouldTrackViaRegistry = result.status === "accepted" &&
                    Boolean(childSessionKey) &&
                    Boolean(childRunId) &&
                    streamTo !== "parent";
                if (shouldTrackViaRegistry && childSessionKey && childRunId) {
                    const cfg = (0, config_js_1.loadConfig)();
                    const trackedSpawnMode = resolveTrackedSpawnMode({
                        requestedMode: result.mode,
                        threadRequested: thread,
                    });
                    const trackedCleanup = trackedSpawnMode === "session" ? "keep" : cleanup;
                    const { mainKey, alias } = (0, sessions_helpers_js_1.resolveMainSessionAlias)(cfg);
                    const requesterInternalKey = opts?.agentSessionKey
                        ? (0, sessions_helpers_js_1.resolveInternalSessionKey)({
                            key: opts.agentSessionKey,
                            alias,
                            mainKey,
                        })
                        : alias;
                    const requesterDisplayKey = (0, sessions_helpers_js_1.resolveDisplaySessionKey)({
                        key: requesterInternalKey,
                        alias,
                        mainKey,
                    });
                    const requesterOrigin = (0, delivery_context_js_1.normalizeDeliveryContext)({
                        channel: opts?.agentChannel,
                        accountId: opts?.agentAccountId,
                        to: opts?.agentTo,
                        threadId: opts?.agentThreadId,
                    });
                    try {
                        (0, subagent_registry_js_1.registerSubagentRun)({
                            runId: childRunId,
                            childSessionKey,
                            requesterSessionKey: requesterInternalKey,
                            requesterOrigin,
                            requesterDisplayKey,
                            task,
                            cleanup: trackedCleanup,
                            label: label || undefined,
                            runTimeoutSeconds,
                            expectsCompletionMessage,
                            spawnMode: trackedSpawnMode,
                        });
                    }
                    catch (err) {
                        // Best-effort only: the ACP turn was already started above, so deleting the
                        // child session record here does not guarantee the in-flight run was aborted.
                        await cleanupUntrackedAcpSession(childSessionKey);
                        return (0, common_js_1.jsonResult)({
                            status: "error",
                            error: `Failed to register ACP run: ${summarizeError(err)}. Cleanup was attempted, but the already-started ACP run may still finish in the background.`,
                            childSessionKey,
                            runId: childRunId,
                        });
                    }
                }
                return (0, common_js_1.jsonResult)(result);
            }
            const result = await (0, subagent_spawn_js_1.spawnSubagentDirect)({
                task,
                label: label || undefined,
                agentId: requestedAgentId,
                model: modelOverride,
                thinking: thinkingOverrideRaw,
                runTimeoutSeconds,
                thread,
                mode,
                cleanup,
                sandbox,
                lightContext,
                expectsCompletionMessage,
                attachments,
                attachMountPath: params.attachAs && typeof params.attachAs === "object"
                    ? (0, common_js_1.readStringParam)(params.attachAs, "mountPath")
                    : undefined,
            }, {
                agentSessionKey: opts?.agentSessionKey,
                agentChannel: opts?.agentChannel,
                agentAccountId: opts?.agentAccountId,
                agentTo: opts?.agentTo,
                agentThreadId: opts?.agentThreadId,
                agentGroupId: opts?.agentGroupId,
                agentGroupChannel: opts?.agentGroupChannel,
                agentGroupSpace: opts?.agentGroupSpace,
                requesterAgentIdOverride: opts?.requesterAgentIdOverride,
                workspaceDir: opts?.workspaceDir,
            });
            return (0, common_js_1.jsonResult)(result);
        },
    };
}
