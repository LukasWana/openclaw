"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CronRunLogEntrySchema = exports.CronRunsParamsSchema = exports.CronRunParamsSchema = exports.CronRemoveParamsSchema = exports.CronUpdateParamsSchema = exports.CronJobPatchSchema = exports.CronAddParamsSchema = exports.CronStatusParamsSchema = exports.CronListParamsSchema = exports.CronJobSchema = exports.CronJobStateSchema = exports.CronDeliveryPatchSchema = exports.CronDeliverySchema = exports.CronFailureDestinationSchema = exports.CronFailureAlertSchema = exports.CronPayloadPatchSchema = exports.CronPayloadSchema = exports.CronScheduleSchema = void 0;
const typebox_1 = require("@sinclair/typebox");
const primitives_js_1 = require("./primitives.js");
function cronAgentTurnPayloadSchema(params) {
    return typebox_1.Type.Object({
        kind: typebox_1.Type.Literal("agentTurn"),
        message: params.message,
        model: typebox_1.Type.Optional(typebox_1.Type.String()),
        fallbacks: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String())),
        thinking: typebox_1.Type.Optional(typebox_1.Type.String()),
        timeoutSeconds: typebox_1.Type.Optional(typebox_1.Type.Number({ minimum: 0 })),
        allowUnsafeExternalContent: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        lightContext: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        toolsAllow: typebox_1.Type.Optional(params.toolsAllow),
    }, { additionalProperties: false });
}
const CronSessionTargetSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("main"),
    typebox_1.Type.Literal("isolated"),
    typebox_1.Type.Literal("current"),
    typebox_1.Type.String({ pattern: "^session:.+" }),
]);
const CronWakeModeSchema = typebox_1.Type.Union([typebox_1.Type.Literal("next-heartbeat"), typebox_1.Type.Literal("now")]);
const CronRunStatusSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("ok"),
    typebox_1.Type.Literal("error"),
    typebox_1.Type.Literal("skipped"),
]);
const CronSortDirSchema = typebox_1.Type.Union([typebox_1.Type.Literal("asc"), typebox_1.Type.Literal("desc")]);
const CronJobsEnabledFilterSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("all"),
    typebox_1.Type.Literal("enabled"),
    typebox_1.Type.Literal("disabled"),
]);
const CronJobsSortBySchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("nextRunAtMs"),
    typebox_1.Type.Literal("updatedAtMs"),
    typebox_1.Type.Literal("name"),
]);
const CronRunsStatusFilterSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("all"),
    typebox_1.Type.Literal("ok"),
    typebox_1.Type.Literal("error"),
    typebox_1.Type.Literal("skipped"),
]);
const CronRunsStatusValueSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("ok"),
    typebox_1.Type.Literal("error"),
    typebox_1.Type.Literal("skipped"),
]);
const CronDeliveryStatusSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("delivered"),
    typebox_1.Type.Literal("not-delivered"),
    typebox_1.Type.Literal("unknown"),
    typebox_1.Type.Literal("not-requested"),
]);
const CronFailoverReasonSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("auth"),
    typebox_1.Type.Literal("format"),
    typebox_1.Type.Literal("rate_limit"),
    typebox_1.Type.Literal("billing"),
    typebox_1.Type.Literal("timeout"),
    typebox_1.Type.Literal("model_not_found"),
    typebox_1.Type.Literal("unknown"),
]);
const CronCommonOptionalFields = {
    agentId: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
    description: typebox_1.Type.Optional(typebox_1.Type.String()),
    enabled: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    deleteAfterRun: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
};
function cronIdOrJobIdParams(extraFields) {
    return typebox_1.Type.Union([
        typebox_1.Type.Object({
            id: primitives_js_1.NonEmptyString,
            ...extraFields,
        }, { additionalProperties: false }),
        typebox_1.Type.Object({
            jobId: primitives_js_1.NonEmptyString,
            ...extraFields,
        }, { additionalProperties: false }),
    ]);
}
const CronRunLogJobIdSchema = typebox_1.Type.String({
    minLength: 1,
    // Prevent path traversal via separators in cron.runs id/jobId.
    pattern: "^[^/\\\\]+$",
});
exports.CronScheduleSchema = typebox_1.Type.Union([
    typebox_1.Type.Object({
        kind: typebox_1.Type.Literal("at"),
        at: primitives_js_1.NonEmptyString,
    }, { additionalProperties: false }),
    typebox_1.Type.Object({
        kind: typebox_1.Type.Literal("every"),
        everyMs: typebox_1.Type.Integer({ minimum: 1 }),
        anchorMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    }, { additionalProperties: false }),
    typebox_1.Type.Object({
        kind: typebox_1.Type.Literal("cron"),
        expr: primitives_js_1.NonEmptyString,
        tz: typebox_1.Type.Optional(typebox_1.Type.String()),
        staggerMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    }, { additionalProperties: false }),
]);
exports.CronPayloadSchema = typebox_1.Type.Union([
    typebox_1.Type.Object({
        kind: typebox_1.Type.Literal("systemEvent"),
        text: primitives_js_1.NonEmptyString,
    }, { additionalProperties: false }),
    cronAgentTurnPayloadSchema({
        message: primitives_js_1.NonEmptyString,
        toolsAllow: typebox_1.Type.Array(typebox_1.Type.String()),
    }),
]);
exports.CronPayloadPatchSchema = typebox_1.Type.Union([
    typebox_1.Type.Object({
        kind: typebox_1.Type.Literal("systemEvent"),
        text: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    }, { additionalProperties: false }),
    cronAgentTurnPayloadSchema({
        message: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
        toolsAllow: typebox_1.Type.Union([typebox_1.Type.Array(typebox_1.Type.String()), typebox_1.Type.Null()]),
    }),
]);
exports.CronFailureAlertSchema = typebox_1.Type.Object({
    after: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1 })),
    channel: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("last"), primitives_js_1.NonEmptyString])),
    to: typebox_1.Type.Optional(typebox_1.Type.String()),
    cooldownMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    mode: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("announce"), typebox_1.Type.Literal("webhook")])),
    accountId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
exports.CronFailureDestinationSchema = typebox_1.Type.Object({
    channel: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("last"), primitives_js_1.NonEmptyString])),
    to: typebox_1.Type.Optional(typebox_1.Type.String()),
    accountId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    mode: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("announce"), typebox_1.Type.Literal("webhook")])),
}, { additionalProperties: false });
const CronDeliverySharedProperties = {
    channel: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("last"), primitives_js_1.NonEmptyString])),
    accountId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    bestEffort: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    failureDestination: typebox_1.Type.Optional(exports.CronFailureDestinationSchema),
};
const CronDeliveryNoopSchema = typebox_1.Type.Object({
    mode: typebox_1.Type.Literal("none"),
    ...CronDeliverySharedProperties,
    to: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
const CronDeliveryAnnounceSchema = typebox_1.Type.Object({
    mode: typebox_1.Type.Literal("announce"),
    ...CronDeliverySharedProperties,
    to: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
const CronDeliveryWebhookSchema = typebox_1.Type.Object({
    mode: typebox_1.Type.Literal("webhook"),
    ...CronDeliverySharedProperties,
    to: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.CronDeliverySchema = typebox_1.Type.Union([
    CronDeliveryNoopSchema,
    CronDeliveryAnnounceSchema,
    CronDeliveryWebhookSchema,
]);
exports.CronDeliveryPatchSchema = typebox_1.Type.Object({
    mode: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("none"), typebox_1.Type.Literal("announce"), typebox_1.Type.Literal("webhook")])),
    ...CronDeliverySharedProperties,
    to: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
exports.CronJobStateSchema = typebox_1.Type.Object({
    nextRunAtMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    runningAtMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    lastRunAtMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    lastRunStatus: typebox_1.Type.Optional(CronRunStatusSchema),
    lastStatus: typebox_1.Type.Optional(CronRunStatusSchema),
    lastError: typebox_1.Type.Optional(typebox_1.Type.String()),
    lastErrorReason: typebox_1.Type.Optional(CronFailoverReasonSchema),
    lastDurationMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    consecutiveErrors: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    lastDelivered: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    lastDeliveryStatus: typebox_1.Type.Optional(CronDeliveryStatusSchema),
    lastDeliveryError: typebox_1.Type.Optional(typebox_1.Type.String()),
    lastFailureAlertAtMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
}, { additionalProperties: false });
exports.CronJobSchema = typebox_1.Type.Object({
    id: primitives_js_1.NonEmptyString,
    agentId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    sessionKey: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    name: primitives_js_1.NonEmptyString,
    description: typebox_1.Type.Optional(typebox_1.Type.String()),
    enabled: typebox_1.Type.Boolean(),
    deleteAfterRun: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    createdAtMs: typebox_1.Type.Integer({ minimum: 0 }),
    updatedAtMs: typebox_1.Type.Integer({ minimum: 0 }),
    schedule: exports.CronScheduleSchema,
    sessionTarget: CronSessionTargetSchema,
    wakeMode: CronWakeModeSchema,
    payload: exports.CronPayloadSchema,
    delivery: typebox_1.Type.Optional(exports.CronDeliverySchema),
    failureAlert: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal(false), exports.CronFailureAlertSchema])),
    state: exports.CronJobStateSchema,
}, { additionalProperties: false });
exports.CronListParamsSchema = typebox_1.Type.Object({
    includeDisabled: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    limit: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1, maximum: 200 })),
    offset: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    query: typebox_1.Type.Optional(typebox_1.Type.String()),
    enabled: typebox_1.Type.Optional(CronJobsEnabledFilterSchema),
    sortBy: typebox_1.Type.Optional(CronJobsSortBySchema),
    sortDir: typebox_1.Type.Optional(CronSortDirSchema),
}, { additionalProperties: false });
exports.CronStatusParamsSchema = typebox_1.Type.Object({}, { additionalProperties: false });
exports.CronAddParamsSchema = typebox_1.Type.Object({
    name: primitives_js_1.NonEmptyString,
    ...CronCommonOptionalFields,
    schedule: exports.CronScheduleSchema,
    sessionTarget: CronSessionTargetSchema,
    wakeMode: CronWakeModeSchema,
    payload: exports.CronPayloadSchema,
    delivery: typebox_1.Type.Optional(exports.CronDeliverySchema),
    failureAlert: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal(false), exports.CronFailureAlertSchema])),
}, { additionalProperties: false });
exports.CronJobPatchSchema = typebox_1.Type.Object({
    name: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    ...CronCommonOptionalFields,
    schedule: typebox_1.Type.Optional(exports.CronScheduleSchema),
    sessionTarget: typebox_1.Type.Optional(CronSessionTargetSchema),
    wakeMode: typebox_1.Type.Optional(CronWakeModeSchema),
    payload: typebox_1.Type.Optional(exports.CronPayloadPatchSchema),
    delivery: typebox_1.Type.Optional(exports.CronDeliveryPatchSchema),
    failureAlert: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal(false), exports.CronFailureAlertSchema])),
    state: typebox_1.Type.Optional(typebox_1.Type.Partial(exports.CronJobStateSchema)),
}, { additionalProperties: false });
exports.CronUpdateParamsSchema = cronIdOrJobIdParams({
    patch: exports.CronJobPatchSchema,
});
exports.CronRemoveParamsSchema = cronIdOrJobIdParams({});
exports.CronRunParamsSchema = cronIdOrJobIdParams({
    mode: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("due"), typebox_1.Type.Literal("force")])),
});
exports.CronRunsParamsSchema = typebox_1.Type.Object({
    scope: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Literal("job"), typebox_1.Type.Literal("all")])),
    id: typebox_1.Type.Optional(CronRunLogJobIdSchema),
    jobId: typebox_1.Type.Optional(CronRunLogJobIdSchema),
    limit: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1, maximum: 200 })),
    offset: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    statuses: typebox_1.Type.Optional(typebox_1.Type.Array(CronRunsStatusValueSchema, { minItems: 1, maxItems: 3 })),
    status: typebox_1.Type.Optional(CronRunsStatusFilterSchema),
    deliveryStatuses: typebox_1.Type.Optional(typebox_1.Type.Array(CronDeliveryStatusSchema, { minItems: 1, maxItems: 4 })),
    deliveryStatus: typebox_1.Type.Optional(CronDeliveryStatusSchema),
    query: typebox_1.Type.Optional(typebox_1.Type.String()),
    sortDir: typebox_1.Type.Optional(CronSortDirSchema),
}, { additionalProperties: false });
exports.CronRunLogEntrySchema = typebox_1.Type.Object({
    ts: typebox_1.Type.Integer({ minimum: 0 }),
    jobId: primitives_js_1.NonEmptyString,
    action: typebox_1.Type.Literal("finished"),
    status: typebox_1.Type.Optional(CronRunStatusSchema),
    error: typebox_1.Type.Optional(typebox_1.Type.String()),
    summary: typebox_1.Type.Optional(typebox_1.Type.String()),
    delivered: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    deliveryStatus: typebox_1.Type.Optional(CronDeliveryStatusSchema),
    deliveryError: typebox_1.Type.Optional(typebox_1.Type.String()),
    sessionId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    sessionKey: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    runAtMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    durationMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    nextRunAtMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    model: typebox_1.Type.Optional(typebox_1.Type.String()),
    provider: typebox_1.Type.Optional(typebox_1.Type.String()),
    usage: typebox_1.Type.Optional(typebox_1.Type.Object({
        input_tokens: typebox_1.Type.Optional(typebox_1.Type.Number()),
        output_tokens: typebox_1.Type.Optional(typebox_1.Type.Number()),
        total_tokens: typebox_1.Type.Optional(typebox_1.Type.Number()),
        cache_read_tokens: typebox_1.Type.Optional(typebox_1.Type.Number()),
        cache_write_tokens: typebox_1.Type.Optional(typebox_1.Type.Number()),
    }, { additionalProperties: false })),
    jobName: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
