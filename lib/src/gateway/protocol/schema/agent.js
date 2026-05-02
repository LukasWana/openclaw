"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WakeParamsSchema = exports.AgentWaitParamsSchema = exports.AgentIdentityResultSchema = exports.AgentIdentityParamsSchema = exports.AgentParamsSchema = exports.PollParamsSchema = exports.SendParamsSchema = exports.MessageActionParamsSchema = exports.MessageActionToolContextSchema = exports.AgentEventSchema = exports.AgentInternalEventSchema = void 0;
const typebox_1 = require("@sinclair/typebox");
const internal_event_contract_js_1 = require("../../../agents/internal-event-contract.js");
const primitives_js_1 = require("./primitives.js");
exports.AgentInternalEventSchema = typebox_1.Type.Object({
    type: typebox_1.Type.Literal(internal_event_contract_js_1.AGENT_INTERNAL_EVENT_TYPE_TASK_COMPLETION),
    source: typebox_1.Type.String({ enum: [...internal_event_contract_js_1.AGENT_INTERNAL_EVENT_SOURCES] }),
    childSessionKey: typebox_1.Type.String(),
    childSessionId: typebox_1.Type.Optional(typebox_1.Type.String()),
    announceType: typebox_1.Type.String(),
    taskLabel: typebox_1.Type.String(),
    status: typebox_1.Type.String({ enum: [...internal_event_contract_js_1.AGENT_INTERNAL_EVENT_STATUSES] }),
    statusLabel: typebox_1.Type.String(),
    result: typebox_1.Type.String(),
    mediaUrls: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String())),
    statsLine: typebox_1.Type.Optional(typebox_1.Type.String()),
    replyInstruction: typebox_1.Type.String(),
}, { additionalProperties: false });
exports.AgentEventSchema = typebox_1.Type.Object({
    runId: primitives_js_1.NonEmptyString,
    seq: typebox_1.Type.Integer({ minimum: 0 }),
    stream: primitives_js_1.NonEmptyString,
    ts: typebox_1.Type.Integer({ minimum: 0 }),
    data: typebox_1.Type.Record(typebox_1.Type.String(), typebox_1.Type.Unknown()),
}, { additionalProperties: false });
exports.MessageActionToolContextSchema = typebox_1.Type.Object({
    currentChannelId: typebox_1.Type.Optional(typebox_1.Type.String()),
    currentGraphChannelId: typebox_1.Type.Optional(typebox_1.Type.String()),
    currentChannelProvider: typebox_1.Type.Optional(typebox_1.Type.String()),
    currentThreadTs: typebox_1.Type.Optional(typebox_1.Type.String()),
    currentMessageId: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.String(), typebox_1.Type.Number()])),
    replyToMode: typebox_1.Type.Optional(typebox_1.Type.Union([
        typebox_1.Type.Literal("off"),
        typebox_1.Type.Literal("first"),
        typebox_1.Type.Literal("all"),
        typebox_1.Type.Literal("batched"),
    ])),
    hasRepliedRef: typebox_1.Type.Optional(typebox_1.Type.Object({
        value: typebox_1.Type.Boolean(),
    }, { additionalProperties: false })),
    skipCrossContextDecoration: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.MessageActionParamsSchema = typebox_1.Type.Object({
    channel: primitives_js_1.NonEmptyString,
    action: primitives_js_1.NonEmptyString,
    params: typebox_1.Type.Record(typebox_1.Type.String(), typebox_1.Type.Unknown()),
    accountId: typebox_1.Type.Optional(typebox_1.Type.String()),
    requesterSenderId: typebox_1.Type.Optional(typebox_1.Type.String()),
    // Honored only when the RPC caller has the full operator scope set
    // (shared-secret bearer or `operator.admin`). For narrowly-scoped
    // callers (e.g. `operator.write`-only) the gateway forces this to
    // `false` regardless of the value sent here.
    senderIsOwner: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    sessionId: typebox_1.Type.Optional(typebox_1.Type.String()),
    agentId: typebox_1.Type.Optional(typebox_1.Type.String()),
    toolContext: typebox_1.Type.Optional(exports.MessageActionToolContextSchema),
    idempotencyKey: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.SendParamsSchema = typebox_1.Type.Object({
    to: primitives_js_1.NonEmptyString,
    message: typebox_1.Type.Optional(typebox_1.Type.String()),
    mediaUrl: typebox_1.Type.Optional(typebox_1.Type.String()),
    mediaUrls: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String())),
    gifPlayback: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    channel: typebox_1.Type.Optional(typebox_1.Type.String()),
    accountId: typebox_1.Type.Optional(typebox_1.Type.String()),
    /** Optional agent id for per-agent media root resolution on gateway sends. */
    agentId: typebox_1.Type.Optional(typebox_1.Type.String()),
    /** Thread id (channel-specific meaning, e.g. Telegram forum topic id). */
    threadId: typebox_1.Type.Optional(typebox_1.Type.String()),
    /** Optional session key for mirroring delivered output back into the transcript. */
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    idempotencyKey: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.PollParamsSchema = typebox_1.Type.Object({
    to: primitives_js_1.NonEmptyString,
    question: primitives_js_1.NonEmptyString,
    options: typebox_1.Type.Array(primitives_js_1.NonEmptyString, { minItems: 2, maxItems: 12 }),
    maxSelections: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1, maximum: 12 })),
    /** Poll duration in seconds (channel-specific limits may apply). */
    durationSeconds: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1, maximum: 604800 })),
    durationHours: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1 })),
    /** Send silently (no notification) where supported. */
    silent: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    /** Poll anonymity where supported (e.g. Telegram polls default to anonymous). */
    isAnonymous: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    /** Thread id (channel-specific meaning, e.g. Telegram forum topic id). */
    threadId: typebox_1.Type.Optional(typebox_1.Type.String()),
    channel: typebox_1.Type.Optional(typebox_1.Type.String()),
    accountId: typebox_1.Type.Optional(typebox_1.Type.String()),
    idempotencyKey: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.AgentParamsSchema = typebox_1.Type.Object({
    message: primitives_js_1.NonEmptyString,
    agentId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    provider: typebox_1.Type.Optional(typebox_1.Type.String()),
    model: typebox_1.Type.Optional(typebox_1.Type.String()),
    to: typebox_1.Type.Optional(typebox_1.Type.String()),
    replyTo: typebox_1.Type.Optional(typebox_1.Type.String()),
    sessionId: typebox_1.Type.Optional(typebox_1.Type.String()),
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    thinking: typebox_1.Type.Optional(typebox_1.Type.String()),
    deliver: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    attachments: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.Unknown())),
    channel: typebox_1.Type.Optional(typebox_1.Type.String()),
    replyChannel: typebox_1.Type.Optional(typebox_1.Type.String()),
    accountId: typebox_1.Type.Optional(typebox_1.Type.String()),
    replyAccountId: typebox_1.Type.Optional(typebox_1.Type.String()),
    threadId: typebox_1.Type.Optional(typebox_1.Type.String()),
    groupId: typebox_1.Type.Optional(typebox_1.Type.String()),
    groupChannel: typebox_1.Type.Optional(typebox_1.Type.String()),
    groupSpace: typebox_1.Type.Optional(typebox_1.Type.String()),
    timeout: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    bestEffortDeliver: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    lane: typebox_1.Type.Optional(typebox_1.Type.String()),
    extraSystemPrompt: typebox_1.Type.Optional(typebox_1.Type.String()),
    bootstrapContextMode: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("full"), typebox_1.Type.Literal("lightweight")])),
    bootstrapContextRunKind: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("default"), typebox_1.Type.Literal("heartbeat"), typebox_1.Type.Literal("cron")])),
    internalEvents: typebox_1.Type.Optional(typebox_1.Type.Array(exports.AgentInternalEventSchema)),
    inputProvenance: typebox_1.Type.Optional(primitives_js_1.InputProvenanceSchema),
    idempotencyKey: primitives_js_1.NonEmptyString,
    label: typebox_1.Type.Optional(primitives_js_1.SessionLabelString),
}, { additionalProperties: false });
exports.AgentIdentityParamsSchema = typebox_1.Type.Object({
    agentId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
exports.AgentIdentityResultSchema = typebox_1.Type.Object({
    agentId: primitives_js_1.NonEmptyString,
    name: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    avatar: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    emoji: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
exports.AgentWaitParamsSchema = typebox_1.Type.Object({
    runId: primitives_js_1.NonEmptyString,
    timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
}, { additionalProperties: false });
exports.WakeParamsSchema = typebox_1.Type.Object({
    mode: typebox_1.Type.Union([typebox_1.Type.Literal("now"), typebox_1.Type.Literal("next-heartbeat")]),
    text: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
