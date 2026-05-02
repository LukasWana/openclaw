"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CronToolSchema = void 0;
exports.createCronTool = createCronTool;
const typebox_1 = require("@sinclair/typebox");
const config_js_1 = require("../../config/config.js");
const normalize_js_1 = require("../../cron/normalize.js");
const webhook_url_js_1 = require("../../cron/webhook-url.js");
const session_key_utils_js_1 = require("../../sessions/session-key-utils.js");
const chat_content_js_1 = require("../../shared/chat-content.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const agent_scope_js_1 = require("../agent-scope.js");
const typebox_js_1 = require("../schema/typebox.js");
const tool_description_presets_js_1 = require("../tool-description-presets.js");
const common_js_1 = require("./common.js");
const gateway_js_1 = require("./gateway.js");
const owner_only_tools_js_1 = require("./owner-only-tools.js");
const sessions_helpers_js_1 = require("./sessions-helpers.js");
// We spell out job/patch properties so that LLMs know what fields to send.
// Nested unions are avoided; runtime validation happens in normalizeCronJob*.
const CRON_ACTIONS = ["status", "list", "add", "update", "remove", "run", "runs", "wake"];
const CRON_SCHEDULE_KINDS = ["at", "every", "cron"];
const CRON_WAKE_MODES = ["now", "next-heartbeat"];
const CRON_PAYLOAD_KINDS = ["systemEvent", "agentTurn"];
const CRON_DELIVERY_MODES = ["none", "announce", "webhook"];
const CRON_RUN_MODES = ["due", "force"];
const CRON_FLAT_PAYLOAD_KEYS = [
    "message",
    "text",
    "model",
    "fallbacks",
    "toolsAllow",
    "thinking",
    "timeoutSeconds",
    "lightContext",
    "allowUnsafeExternalContent",
];
const CRON_RECOVERABLE_OBJECT_KEYS = new Set([
    "name",
    "schedule",
    "sessionTarget",
    "wakeMode",
    "payload",
    "delivery",
    "enabled",
    "description",
    "deleteAfterRun",
    "agentId",
    "sessionKey",
    "failureAlert",
    ...CRON_FLAT_PAYLOAD_KEYS,
]);
const REMINDER_CONTEXT_MESSAGES_MAX = 10;
const REMINDER_CONTEXT_PER_MESSAGE_MAX = 220;
const REMINDER_CONTEXT_TOTAL_MAX = 700;
const REMINDER_CONTEXT_MARKER = "\n\nRecent context:\n";
function nullableStringSchema(description) {
    return typebox_1.Type.Optional(typebox_1.Type.String({ description }));
}
function nullableStringArraySchema(description) {
    return typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String(), { description }));
}
function cronPayloadObjectSchema(params) {
    return typebox_1.Type.Object({
        kind: (0, typebox_js_1.optionalStringEnum)(CRON_PAYLOAD_KINDS, { description: "Payload type" }),
        text: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Message text (kind=systemEvent)" })),
        message: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Agent prompt (kind=agentTurn)" })),
        model: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Model override" })),
        thinking: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Thinking level override" })),
        timeoutSeconds: typebox_1.Type.Optional(typebox_1.Type.Number()),
        lightContext: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        allowUnsafeExternalContent: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        fallbacks: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String(), { description: "Fallback model ids" })),
        toolsAllow: params.toolsAllow,
    }, { additionalProperties: true });
}
const CronScheduleSchema = typebox_1.Type.Optional(typebox_1.Type.Object({
    kind: (0, typebox_js_1.optionalStringEnum)(CRON_SCHEDULE_KINDS, { description: "Schedule type" }),
    at: typebox_1.Type.Optional(typebox_1.Type.String({ description: "ISO-8601 timestamp (kind=at)" })),
    everyMs: typebox_1.Type.Optional(typebox_1.Type.Number({ description: "Interval in milliseconds (kind=every)" })),
    anchorMs: typebox_1.Type.Optional(typebox_1.Type.Number({ description: "Optional start anchor in milliseconds (kind=every)" })),
    expr: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Cron expression (kind=cron)" })),
    tz: typebox_1.Type.Optional(typebox_1.Type.String({ description: "IANA timezone (kind=cron)" })),
    staggerMs: typebox_1.Type.Optional(typebox_1.Type.Number({ description: "Random jitter in ms (kind=cron)" })),
}, { additionalProperties: true }));
const CronPayloadSchema = typebox_1.Type.Optional(cronPayloadObjectSchema({
    toolsAllow: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String(), { description: "Allowed tool ids" })),
}));
const CronDeliverySchema = typebox_1.Type.Optional(typebox_1.Type.Object({
    mode: (0, typebox_js_1.optionalStringEnum)(CRON_DELIVERY_MODES, { description: "Delivery mode" }),
    channel: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Delivery channel" })),
    to: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Delivery target" })),
    bestEffort: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    accountId: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Account target for delivery" })),
    failureDestination: typebox_1.Type.Optional(typebox_1.Type.Object({
        channel: typebox_1.Type.Optional(typebox_1.Type.String()),
        to: typebox_1.Type.Optional(typebox_1.Type.String()),
        accountId: typebox_1.Type.Optional(typebox_1.Type.String()),
        mode: (0, typebox_js_1.optionalStringEnum)(["announce", "webhook"]),
    }, { additionalProperties: true })),
}, { additionalProperties: true }));
// Omitting `failureAlert` means "leave defaults/unchanged"; `false` explicitly disables alerts.
// Runtime handles `failureAlert === false` in cron/service/timer.ts.
// The schema declares `type: "object"` to stay compatible with providers that
// enforce an OpenAPI 3.0 subset (e.g. Gemini via GitHub Copilot).  The
// description tells the LLM that `false` is also accepted.
const CronFailureAlertSchema = typebox_1.Type.Optional(typebox_1.Type.Unsafe({
    type: "object",
    properties: {
        after: typebox_1.Type.Optional(typebox_1.Type.Number({ description: "Failures before alerting" })),
        channel: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Alert channel" })),
        to: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Alert target" })),
        cooldownMs: typebox_1.Type.Optional(typebox_1.Type.Number({ description: "Cooldown between alerts in ms" })),
        mode: (0, typebox_js_1.optionalStringEnum)(["announce", "webhook"]),
        accountId: typebox_1.Type.Optional(typebox_1.Type.String()),
    },
    additionalProperties: true,
    description: "Failure alert config object, or the boolean value false to disable alerts for this job",
}));
const CronJobObjectSchema = typebox_1.Type.Optional(typebox_1.Type.Object({
    name: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Job name" })),
    schedule: CronScheduleSchema,
    sessionTarget: typebox_1.Type.Optional(typebox_1.Type.String({
        description: 'Session target: "main", "isolated", "current", or "session:<id>"',
    })),
    wakeMode: (0, typebox_js_1.optionalStringEnum)(CRON_WAKE_MODES, { description: "When to wake the session" }),
    payload: CronPayloadSchema,
    delivery: CronDeliverySchema,
    agentId: nullableStringSchema("Agent id, or null to keep it unset"),
    description: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Human-readable description" })),
    enabled: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    deleteAfterRun: typebox_1.Type.Optional(typebox_1.Type.Boolean({ description: "Delete after first execution" })),
    sessionKey: nullableStringSchema("Explicit session key, or null to clear it"),
    failureAlert: CronFailureAlertSchema,
}, { additionalProperties: true }));
const CronPatchObjectSchema = typebox_1.Type.Optional(typebox_1.Type.Object({
    name: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Job name" })),
    schedule: CronScheduleSchema,
    sessionTarget: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Session target" })),
    wakeMode: (0, typebox_js_1.optionalStringEnum)(CRON_WAKE_MODES),
    payload: typebox_1.Type.Optional(cronPayloadObjectSchema({
        toolsAllow: nullableStringArraySchema("Allowed tool ids, or null to clear"),
    })),
    delivery: CronDeliverySchema,
    description: typebox_1.Type.Optional(typebox_1.Type.String()),
    enabled: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    deleteAfterRun: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    agentId: nullableStringSchema("Agent id, or null to clear it"),
    sessionKey: nullableStringSchema("Explicit session key, or null to clear it"),
    failureAlert: CronFailureAlertSchema,
}, { additionalProperties: true }));
// Flattened schema: runtime validates per-action requirements.
exports.CronToolSchema = typebox_1.Type.Object({
    action: (0, typebox_js_1.stringEnum)(CRON_ACTIONS),
    gatewayUrl: typebox_1.Type.Optional(typebox_1.Type.String()),
    gatewayToken: typebox_1.Type.Optional(typebox_1.Type.String()),
    timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
    includeDisabled: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    job: CronJobObjectSchema,
    jobId: typebox_1.Type.Optional(typebox_1.Type.String()),
    id: typebox_1.Type.Optional(typebox_1.Type.String()),
    patch: CronPatchObjectSchema,
    text: typebox_1.Type.Optional(typebox_1.Type.String()),
    mode: (0, typebox_js_1.optionalStringEnum)(CRON_WAKE_MODES),
    runMode: (0, typebox_js_1.optionalStringEnum)(CRON_RUN_MODES),
    contextMessages: typebox_1.Type.Optional(typebox_1.Type.Number({ minimum: 0, maximum: REMINDER_CONTEXT_MESSAGES_MAX })),
}, { additionalProperties: true });
function stripExistingContext(text) {
    const index = text.indexOf(REMINDER_CONTEXT_MARKER);
    if (index === -1) {
        return text;
    }
    return text.slice(0, index).trim();
}
function truncateText(input, maxLen) {
    if (input.length <= maxLen) {
        return input;
    }
    const truncated = (0, utils_js_1.truncateUtf16Safe)(input, Math.max(0, maxLen - 3)).trimEnd();
    return `${truncated}...`;
}
function extractMessageText(message) {
    const role = typeof message.role === "string" ? message.role : "";
    if (role !== "user" && role !== "assistant") {
        return null;
    }
    const text = (0, chat_content_js_1.extractTextFromChatContent)(message.content);
    return text ? { role, text } : null;
}
async function buildReminderContextLines(params) {
    const maxMessages = Math.min(REMINDER_CONTEXT_MESSAGES_MAX, Math.max(0, Math.floor(params.contextMessages)));
    if (maxMessages <= 0) {
        return [];
    }
    const sessionKey = params.agentSessionKey?.trim();
    if (!sessionKey) {
        return [];
    }
    const cfg = (0, config_js_1.loadConfig)();
    const { mainKey, alias } = (0, sessions_helpers_js_1.resolveMainSessionAlias)(cfg);
    const resolvedKey = (0, sessions_helpers_js_1.resolveInternalSessionKey)({ key: sessionKey, alias, mainKey });
    try {
        const res = await params.callGatewayTool("chat.history", params.gatewayOpts, {
            sessionKey: resolvedKey,
            limit: maxMessages,
        });
        const messages = Array.isArray(res?.messages) ? res.messages : [];
        const parsed = messages
            .map((msg) => extractMessageText(msg))
            .filter((msg) => Boolean(msg));
        const recent = parsed.slice(-maxMessages);
        if (recent.length === 0) {
            return [];
        }
        const lines = [];
        let total = 0;
        for (const entry of recent) {
            const label = entry.role === "user" ? "User" : "Assistant";
            const text = truncateText(entry.text, REMINDER_CONTEXT_PER_MESSAGE_MAX);
            const line = `- ${label}: ${text}`;
            total += line.length;
            if (total > REMINDER_CONTEXT_TOTAL_MAX) {
                break;
            }
            lines.push(line);
        }
        return lines;
    }
    catch {
        return [];
    }
}
function stripThreadSuffixFromSessionKey(sessionKey) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
    const idx = normalized.lastIndexOf(":thread:");
    if (idx <= 0) {
        return sessionKey;
    }
    const parent = sessionKey.slice(0, idx).trim();
    return parent ? parent : sessionKey;
}
function inferDeliveryFromSessionKey(agentSessionKey) {
    const rawSessionKey = agentSessionKey?.trim();
    if (!rawSessionKey) {
        return null;
    }
    const parsed = (0, session_key_utils_js_1.parseAgentSessionKey)(stripThreadSuffixFromSessionKey(rawSessionKey));
    if (!parsed || !parsed.rest) {
        return null;
    }
    const parts = parsed.rest.split(":").filter(Boolean);
    if (parts.length === 0) {
        return null;
    }
    const head = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parts[0]);
    if (!head || head === "main" || head === "subagent" || head === "acp") {
        return null;
    }
    // buildAgentPeerSessionKey encodes peers as:
    // - direct:<peerId>
    // - <channel>:direct:<peerId>
    // - <channel>:<accountId>:direct:<peerId>
    // - <channel>:group:<peerId>
    // - <channel>:channel:<peerId>
    // Note: legacy keys may use "dm" instead of "direct".
    // Threaded sessions append :thread:<id>, which we strip so delivery targets the parent peer.
    // NOTE: Telegram forum topics encode as <chatId>:topic:<topicId> and should be preserved.
    const markerIndex = parts.findIndex((part) => part === "direct" || part === "dm" || part === "group" || part === "channel");
    if (markerIndex === -1) {
        return null;
    }
    const peerId = parts
        .slice(markerIndex + 1)
        .join(":")
        .trim();
    if (!peerId) {
        return null;
    }
    let channel;
    if (markerIndex >= 1) {
        channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parts[0]);
    }
    const delivery = { mode: "announce", to: peerId };
    if (channel) {
        delivery.channel = channel;
    }
    return delivery;
}
function createCronTool(opts, deps) {
    const callGateway = deps?.callGatewayTool ?? gateway_js_1.callGatewayTool;
    return {
        label: "Cron",
        name: "cron",
        ownerOnly: (0, owner_only_tools_js_1.isOpenClawOwnerOnlyCoreToolName)("cron"),
        displaySummary: tool_description_presets_js_1.CRON_TOOL_DISPLAY_SUMMARY,
        description: `Manage Gateway cron jobs (status/list/add/update/remove/run/runs) and send wake events. Use this for reminders, "check back later" requests, delayed follow-ups, and recurring tasks. Do not emulate scheduling with exec sleep or process polling.

Main-session cron jobs enqueue system events for heartbeat handling. Isolated cron jobs create background task runs that appear in \`openclaw tasks\`.

ACTIONS:
- status: Check cron scheduler status
- list: List jobs (use includeDisabled:true to include disabled)
- add: Create job (requires job object, see schema below)
- update: Modify job (requires jobId + patch object)
- remove: Delete job (requires jobId)
- run: Trigger job immediately (requires jobId)
- runs: Get job run history (requires jobId)
- wake: Send wake event (requires text, optional mode)

JOB SCHEMA (for add action):
{
  "name": "string (optional)",
  "schedule": { ... },      // Required: when to run
  "payload": { ... },       // Required: what to execute
  "delivery": { ... },      // Optional: announce summary (isolated/current/session:xxx only) or webhook POST
  "sessionTarget": "main" | "isolated" | "current" | "session:<custom-id>",  // Optional, defaults based on context
  "enabled": true | false   // Optional, default true
}

SESSION TARGET OPTIONS:
- "main": Run in the main session (requires payload.kind="systemEvent")
- "isolated": Run in an ephemeral isolated session (requires payload.kind="agentTurn")
- "current": Bind to the current session where the cron is created (resolved at creation time)
- "session:<custom-id>": Run in a persistent named session (e.g., "session:project-alpha-daily")

DEFAULT BEHAVIOR (unchanged for backward compatibility):
- payload.kind="systemEvent" → defaults to "main"
- payload.kind="agentTurn" → defaults to "isolated"
To use current session binding, explicitly set sessionTarget="current".

SCHEDULE TYPES (schedule.kind):
- "at": One-shot at absolute time
  { "kind": "at", "at": "<ISO-8601 timestamp>" }
- "every": Recurring interval
  { "kind": "every", "everyMs": <interval-ms>, "anchorMs": <optional-start-ms> }
- "cron": Cron expression
  { "kind": "cron", "expr": "<cron-expression>", "tz": "<optional-timezone>" }

ISO timestamps without an explicit timezone are treated as UTC.

PAYLOAD TYPES (payload.kind):
- "systemEvent": Injects text as system event into session
  { "kind": "systemEvent", "text": "<message>" }
- "agentTurn": Runs agent with message (isolated sessions only)
  { "kind": "agentTurn", "message": "<prompt>", "model": "<optional>", "thinking": "<optional>", "timeoutSeconds": <optional, 0 means no timeout> }

DELIVERY (top-level):
  { "mode": "none|announce|webhook", "channel": "<optional>", "to": "<optional>", "bestEffort": <optional-bool> }
  - Default for isolated agentTurn jobs (when delivery omitted): "announce"
  - announce: send to chat channel (optional channel/to target)
  - webhook: send finished-run event as HTTP POST to delivery.to (URL required)
  - If the task needs to send to a specific chat/recipient, set announce delivery.channel/to; do not call messaging tools inside the run.

CRITICAL CONSTRAINTS:
- sessionTarget="main" REQUIRES payload.kind="systemEvent"
- sessionTarget="isolated" | "current" | "session:xxx" REQUIRES payload.kind="agentTurn"
- For webhook callbacks, use delivery.mode="webhook" with delivery.to set to a URL.
Default: prefer isolated agentTurn jobs unless the user explicitly wants current-session binding.

WAKE MODES (for wake action):
- "next-heartbeat" (default): Wake on next heartbeat
- "now": Wake immediately

Use jobId as the canonical identifier; id is accepted for compatibility. Use contextMessages (0-10) to add previous messages as context to the job text.`,
        parameters: exports.CronToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const action = (0, common_js_1.readStringParam)(params, "action", { required: true });
            const gatewayOpts = {
                ...(0, gateway_js_1.readGatewayCallOptions)(params),
                timeoutMs: typeof params.timeoutMs === "number" && Number.isFinite(params.timeoutMs)
                    ? params.timeoutMs
                    : 60000,
            };
            switch (action) {
                case "status":
                    return (0, common_js_1.jsonResult)(await callGateway("cron.status", gatewayOpts, {}));
                case "list":
                    return (0, common_js_1.jsonResult)(await callGateway("cron.list", gatewayOpts, {
                        includeDisabled: Boolean(params.includeDisabled),
                    }));
                case "add": {
                    // Flat-params recovery: non-frontier models (e.g. Grok) sometimes flatten
                    // job properties to the top level alongside `action` instead of nesting
                    // them inside `job`. When `params.job` is missing or empty, reconstruct
                    // a synthetic job object from any recognised top-level job fields.
                    // See: https://github.com/openclaw/openclaw/issues/11310
                    if (!params.job ||
                        (typeof params.job === "object" &&
                            params.job !== null &&
                            Object.keys(params.job).length === 0)) {
                        const synthetic = {};
                        let found = false;
                        for (const key of Object.keys(params)) {
                            if (CRON_RECOVERABLE_OBJECT_KEYS.has(key) && params[key] !== undefined) {
                                synthetic[key] = params[key];
                                found = true;
                            }
                        }
                        // Only use the synthetic job if at least one meaningful field is present
                        // (schedule, payload, message, or text are the minimum signals that the
                        // LLM intended to create a job).
                        if (found &&
                            (synthetic.schedule !== undefined ||
                                synthetic.payload !== undefined ||
                                synthetic.message !== undefined ||
                                synthetic.text !== undefined)) {
                            params.job = synthetic;
                        }
                    }
                    if (!params.job || typeof params.job !== "object") {
                        throw new Error("job required");
                    }
                    const job = (0, normalize_js_1.normalizeCronJobCreate)(params.job, {
                        sessionContext: { sessionKey: opts?.agentSessionKey },
                    }) ?? params.job;
                    if (job && typeof job === "object") {
                        const cfg = (0, config_js_1.loadConfig)();
                        const { mainKey, alias } = (0, sessions_helpers_js_1.resolveMainSessionAlias)(cfg);
                        const resolvedSessionKey = opts?.agentSessionKey
                            ? (0, sessions_helpers_js_1.resolveInternalSessionKey)({ key: opts.agentSessionKey, alias, mainKey })
                            : undefined;
                        if (!("agentId" in job)) {
                            const agentId = opts?.agentSessionKey
                                ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: opts.agentSessionKey, config: cfg })
                                : undefined;
                            if (agentId) {
                                job.agentId = agentId;
                            }
                        }
                        if (!("sessionKey" in job) && resolvedSessionKey) {
                            job.sessionKey = resolvedSessionKey;
                        }
                    }
                    if (opts?.agentSessionKey &&
                        job &&
                        typeof job === "object" &&
                        "payload" in job &&
                        job.payload?.kind === "agentTurn") {
                        const deliveryValue = job.delivery;
                        const delivery = (0, utils_js_1.isRecord)(deliveryValue) ? deliveryValue : undefined;
                        const modeRaw = typeof delivery?.mode === "string" ? delivery.mode : "";
                        const mode = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modeRaw);
                        if (mode === "webhook") {
                            const webhookUrl = (0, webhook_url_js_1.normalizeHttpWebhookUrl)(delivery?.to);
                            if (!webhookUrl) {
                                throw new Error('delivery.mode="webhook" requires delivery.to to be a valid http(s) URL');
                            }
                            if (delivery) {
                                delivery.to = webhookUrl;
                            }
                        }
                        const hasTarget = (typeof delivery?.channel === "string" && delivery.channel.trim()) ||
                            (typeof delivery?.to === "string" && delivery.to.trim());
                        const shouldInfer = (deliveryValue == null || delivery) &&
                            (mode === "" || mode === "announce") &&
                            !hasTarget;
                        if (shouldInfer) {
                            const inferred = inferDeliveryFromSessionKey(opts.agentSessionKey);
                            if (inferred) {
                                job.delivery = {
                                    ...delivery,
                                    ...inferred,
                                };
                            }
                        }
                    }
                    const contextMessages = typeof params.contextMessages === "number" && Number.isFinite(params.contextMessages)
                        ? params.contextMessages
                        : 0;
                    if (job &&
                        typeof job === "object" &&
                        "payload" in job &&
                        job.payload?.kind === "systemEvent") {
                        const payload = job.payload;
                        if (typeof payload.text === "string" && payload.text.trim()) {
                            const contextLines = await buildReminderContextLines({
                                agentSessionKey: opts?.agentSessionKey,
                                gatewayOpts,
                                contextMessages,
                                callGatewayTool: callGateway,
                            });
                            if (contextLines.length > 0) {
                                const baseText = stripExistingContext(payload.text);
                                payload.text = `${baseText}${REMINDER_CONTEXT_MARKER}${contextLines.join("\n")}`;
                            }
                        }
                    }
                    return (0, common_js_1.jsonResult)(await callGateway("cron.add", gatewayOpts, job));
                }
                case "update": {
                    const id = (0, common_js_1.readStringParam)(params, "jobId") ?? (0, common_js_1.readStringParam)(params, "id");
                    if (!id) {
                        throw new Error("jobId required (id accepted for backward compatibility)");
                    }
                    // Flat-params recovery for patch
                    let recoveredFlatPatch = false;
                    if (!params.patch ||
                        (typeof params.patch === "object" &&
                            params.patch !== null &&
                            Object.keys(params.patch).length === 0)) {
                        const synthetic = {};
                        let found = false;
                        for (const key of Object.keys(params)) {
                            if (CRON_RECOVERABLE_OBJECT_KEYS.has(key) && params[key] !== undefined) {
                                synthetic[key] = params[key];
                                found = true;
                            }
                        }
                        if (found) {
                            params.patch = synthetic;
                            recoveredFlatPatch = true;
                        }
                    }
                    if (!params.patch || typeof params.patch !== "object") {
                        throw new Error("patch required");
                    }
                    const patch = (0, normalize_js_1.normalizeCronJobPatch)(params.patch) ?? params.patch;
                    if (recoveredFlatPatch &&
                        typeof patch === "object" &&
                        patch !== null &&
                        Object.keys(patch).length === 0) {
                        throw new Error("patch required");
                    }
                    return (0, common_js_1.jsonResult)(await callGateway("cron.update", gatewayOpts, {
                        id,
                        patch,
                    }));
                }
                case "remove": {
                    const id = (0, common_js_1.readStringParam)(params, "jobId") ?? (0, common_js_1.readStringParam)(params, "id");
                    if (!id) {
                        throw new Error("jobId required (id accepted for backward compatibility)");
                    }
                    return (0, common_js_1.jsonResult)(await callGateway("cron.remove", gatewayOpts, { id }));
                }
                case "run": {
                    const id = (0, common_js_1.readStringParam)(params, "jobId") ?? (0, common_js_1.readStringParam)(params, "id");
                    if (!id) {
                        throw new Error("jobId required (id accepted for backward compatibility)");
                    }
                    const runMode = params.runMode === "due" || params.runMode === "force" ? params.runMode : "force";
                    return (0, common_js_1.jsonResult)(await callGateway("cron.run", gatewayOpts, { id, mode: runMode }));
                }
                case "runs": {
                    const id = (0, common_js_1.readStringParam)(params, "jobId") ?? (0, common_js_1.readStringParam)(params, "id");
                    if (!id) {
                        throw new Error("jobId required (id accepted for backward compatibility)");
                    }
                    return (0, common_js_1.jsonResult)(await callGateway("cron.runs", gatewayOpts, { id }));
                }
                case "wake": {
                    const text = (0, common_js_1.readStringParam)(params, "text", { required: true });
                    const mode = params.mode === "now" || params.mode === "next-heartbeat"
                        ? params.mode
                        : "next-heartbeat";
                    return (0, common_js_1.jsonResult)(await callGateway("wake", gatewayOpts, { mode, text }, { expectFinal: false }));
                }
                default:
                    throw new Error(`Unknown action: ${action}`);
            }
        },
    };
}
