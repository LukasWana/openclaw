"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionsUsageParamsSchema = exports.SessionsCompactionRestoreResultSchema = exports.SessionsCompactionBranchResultSchema = exports.SessionsCompactionGetResultSchema = exports.SessionsCompactionListResultSchema = exports.SessionsCompactionRestoreParamsSchema = exports.SessionsCompactionBranchParamsSchema = exports.SessionsCompactionGetParamsSchema = exports.SessionsCompactionListParamsSchema = exports.SessionsCompactParamsSchema = exports.SessionsDeleteParamsSchema = exports.SessionsResetParamsSchema = exports.SessionsPatchParamsSchema = exports.SessionsAbortParamsSchema = exports.SessionsMessagesUnsubscribeParamsSchema = exports.SessionsMessagesSubscribeParamsSchema = exports.SessionsSendParamsSchema = exports.SessionsCreateParamsSchema = exports.SessionsResolveParamsSchema = exports.SessionsPreviewParamsSchema = exports.SessionsListParamsSchema = exports.SessionCompactionCheckpointSchema = exports.SessionCompactionTranscriptReferenceSchema = exports.SessionCompactionCheckpointReasonSchema = void 0;
const typebox_1 = require("@sinclair/typebox");
const primitives_js_1 = require("./primitives.js");
exports.SessionCompactionCheckpointReasonSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("manual"),
    typebox_1.Type.Literal("auto-threshold"),
    typebox_1.Type.Literal("overflow-retry"),
    typebox_1.Type.Literal("timeout-retry"),
]);
exports.SessionCompactionTranscriptReferenceSchema = typebox_1.Type.Object({
    sessionId: primitives_js_1.NonEmptyString,
    sessionFile: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    leafId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    entryId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
exports.SessionCompactionCheckpointSchema = typebox_1.Type.Object({
    checkpointId: primitives_js_1.NonEmptyString,
    sessionKey: primitives_js_1.NonEmptyString,
    sessionId: primitives_js_1.NonEmptyString,
    createdAt: typebox_1.Type.Integer({ minimum: 0 }),
    reason: exports.SessionCompactionCheckpointReasonSchema,
    tokensBefore: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    tokensAfter: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    summary: typebox_1.Type.Optional(typebox_1.Type.String()),
    firstKeptEntryId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    preCompaction: exports.SessionCompactionTranscriptReferenceSchema,
    postCompaction: exports.SessionCompactionTranscriptReferenceSchema,
}, { additionalProperties: false });
exports.SessionsListParamsSchema = typebox_1.Type.Object({
    limit: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1 })),
    activeMinutes: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1 })),
    includeGlobal: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    includeUnknown: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    /**
     * Read first 8KB of each session transcript to derive title from first user message.
     * Performs a file read per session - use `limit` to bound result set on large stores.
     */
    includeDerivedTitles: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    /**
     * Read last 16KB of each session transcript to extract most recent message preview.
     * Performs a file read per session - use `limit` to bound result set on large stores.
     */
    includeLastMessage: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    label: typebox_1.Type.Optional(primitives_js_1.SessionLabelString),
    spawnedBy: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    agentId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    search: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
exports.SessionsPreviewParamsSchema = typebox_1.Type.Object({
    keys: typebox_1.Type.Array(primitives_js_1.NonEmptyString, { minItems: 1 }),
    limit: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1 })),
    maxChars: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 20 })),
}, { additionalProperties: false });
exports.SessionsResolveParamsSchema = typebox_1.Type.Object({
    key: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    sessionId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    label: typebox_1.Type.Optional(primitives_js_1.SessionLabelString),
    agentId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    spawnedBy: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    includeGlobal: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    includeUnknown: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.SessionsCreateParamsSchema = typebox_1.Type.Object({
    key: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    agentId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    label: typebox_1.Type.Optional(primitives_js_1.SessionLabelString),
    model: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    parentSessionKey: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    task: typebox_1.Type.Optional(typebox_1.Type.String()),
    message: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
exports.SessionsSendParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
    message: typebox_1.Type.String(),
    thinking: typebox_1.Type.Optional(typebox_1.Type.String()),
    attachments: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.Unknown())),
    timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    idempotencyKey: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
exports.SessionsMessagesSubscribeParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.SessionsMessagesUnsubscribeParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.SessionsAbortParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
    runId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
exports.SessionsPatchParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
    label: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.SessionLabelString, typebox_1.Type.Null()])),
    thinkingLevel: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    fastMode: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Boolean(), typebox_1.Type.Null()])),
    verboseLevel: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    traceLevel: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    reasoningLevel: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    responseUsage: typebox_1.Type.Optional(typebox_1.Type.Union([
        typebox_1.Type.Literal("off"),
        typebox_1.Type.Literal("tokens"),
        typebox_1.Type.Literal("full"),
        // Backward compat with older clients/stores.
        typebox_1.Type.Literal("on"),
        typebox_1.Type.Null(),
    ])),
    elevatedLevel: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    execHost: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    execSecurity: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    execAsk: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    execNode: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    model: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    spawnedBy: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    spawnedWorkspaceDir: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    spawnDepth: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Integer({ minimum: 0 }), typebox_1.Type.Null()])),
    subagentRole: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("orchestrator"), typebox_1.Type.Literal("leaf"), typebox_1.Type.Null()])),
    subagentControlScope: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("children"), typebox_1.Type.Literal("none"), typebox_1.Type.Null()])),
    sendPolicy: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("allow"), typebox_1.Type.Literal("deny"), typebox_1.Type.Null()])),
    groupActivation: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("mention"), typebox_1.Type.Literal("always"), typebox_1.Type.Null()])),
}, { additionalProperties: false });
exports.SessionsResetParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
    reason: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("new"), typebox_1.Type.Literal("reset")])),
}, { additionalProperties: false });
exports.SessionsDeleteParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
    deleteTranscript: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    // Internal control: when false, still unbind thread bindings but skip hook emission.
    emitLifecycleHooks: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.SessionsCompactParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
    maxLines: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1 })),
}, { additionalProperties: false });
exports.SessionsCompactionListParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.SessionsCompactionGetParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
    checkpointId: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.SessionsCompactionBranchParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
    checkpointId: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.SessionsCompactionRestoreParamsSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
    checkpointId: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.SessionsCompactionListResultSchema = typebox_1.Type.Object({
    ok: typebox_1.Type.Literal(true),
    key: primitives_js_1.NonEmptyString,
    checkpoints: typebox_1.Type.Array(exports.SessionCompactionCheckpointSchema),
}, { additionalProperties: false });
exports.SessionsCompactionGetResultSchema = typebox_1.Type.Object({
    ok: typebox_1.Type.Literal(true),
    key: primitives_js_1.NonEmptyString,
    checkpoint: exports.SessionCompactionCheckpointSchema,
}, { additionalProperties: false });
exports.SessionsCompactionBranchResultSchema = typebox_1.Type.Object({
    ok: typebox_1.Type.Literal(true),
    sourceKey: primitives_js_1.NonEmptyString,
    key: primitives_js_1.NonEmptyString,
    sessionId: primitives_js_1.NonEmptyString,
    checkpoint: exports.SessionCompactionCheckpointSchema,
    entry: typebox_1.Type.Object({
        sessionId: primitives_js_1.NonEmptyString,
        updatedAt: typebox_1.Type.Integer({ minimum: 0 }),
    }, { additionalProperties: true }),
}, { additionalProperties: false });
exports.SessionsCompactionRestoreResultSchema = typebox_1.Type.Object({
    ok: typebox_1.Type.Literal(true),
    key: primitives_js_1.NonEmptyString,
    sessionId: primitives_js_1.NonEmptyString,
    checkpoint: exports.SessionCompactionCheckpointSchema,
    entry: typebox_1.Type.Object({
        sessionId: primitives_js_1.NonEmptyString,
        updatedAt: typebox_1.Type.Integer({ minimum: 0 }),
    }, { additionalProperties: true }),
}, { additionalProperties: false });
exports.SessionsUsageParamsSchema = typebox_1.Type.Object({
    /** Specific session key to analyze; if omitted returns all sessions. */
    key: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    /** Start date for range filter (YYYY-MM-DD). */
    startDate: typebox_1.Type.Optional(typebox_1.Type.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" })),
    /** End date for range filter (YYYY-MM-DD). */
    endDate: typebox_1.Type.Optional(typebox_1.Type.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" })),
    /** How start/end dates should be interpreted. Defaults to UTC when omitted. */
    mode: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("utc"), typebox_1.Type.Literal("gateway"), typebox_1.Type.Literal("specific")])),
    /** UTC offset to use when mode is `specific` (for example, UTC-4 or UTC+5:30). */
    utcOffset: typebox_1.Type.Optional(typebox_1.Type.String({ pattern: "^UTC[+-]\\d{1,2}(?::[0-5]\\d)?$" })),
    /** Maximum sessions to return (default 50). */
    limit: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1 })),
    /** Include context weight breakdown (systemPromptReport). */
    includeContextWeight: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
