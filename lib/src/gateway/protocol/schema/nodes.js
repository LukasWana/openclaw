"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NodeInvokeRequestEventSchema = exports.NodePendingEnqueueResultSchema = exports.NodePendingEnqueueParamsSchema = exports.NodePendingDrainResultSchema = exports.NodePendingDrainItemSchema = exports.NodePendingDrainParamsSchema = exports.NodeEventParamsSchema = exports.NodeInvokeResultParamsSchema = exports.NodeInvokeParamsSchema = exports.NodeDescribeParamsSchema = exports.NodePendingAckParamsSchema = exports.NodeListParamsSchema = exports.NodeRenameParamsSchema = exports.NodePairVerifyParamsSchema = exports.NodePairRejectParamsSchema = exports.NodePairApproveParamsSchema = exports.NodePairListParamsSchema = exports.NodePairRequestParamsSchema = void 0;
const typebox_1 = require("@sinclair/typebox");
const primitives_js_1 = require("./primitives.js");
const NodePendingWorkTypeSchema = typebox_1.Type.String({
    enum: ["status.request", "location.request"],
});
const NodePendingWorkPrioritySchema = typebox_1.Type.String({
    enum: ["normal", "high"],
});
exports.NodePairRequestParamsSchema = typebox_1.Type.Object({
    nodeId: primitives_js_1.NonEmptyString,
    displayName: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    platform: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    version: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    coreVersion: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    uiVersion: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    deviceFamily: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    modelIdentifier: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    caps: typebox_1.Type.Optional(typebox_1.Type.Array(primitives_js_1.NonEmptyString)),
    commands: typebox_1.Type.Optional(typebox_1.Type.Array(primitives_js_1.NonEmptyString)),
    remoteIp: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    silent: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.NodePairListParamsSchema = typebox_1.Type.Object({}, { additionalProperties: false });
exports.NodePairApproveParamsSchema = typebox_1.Type.Object({ requestId: primitives_js_1.NonEmptyString }, { additionalProperties: false });
exports.NodePairRejectParamsSchema = typebox_1.Type.Object({ requestId: primitives_js_1.NonEmptyString }, { additionalProperties: false });
exports.NodePairVerifyParamsSchema = typebox_1.Type.Object({ nodeId: primitives_js_1.NonEmptyString, token: primitives_js_1.NonEmptyString }, { additionalProperties: false });
exports.NodeRenameParamsSchema = typebox_1.Type.Object({ nodeId: primitives_js_1.NonEmptyString, displayName: primitives_js_1.NonEmptyString }, { additionalProperties: false });
exports.NodeListParamsSchema = typebox_1.Type.Object({}, { additionalProperties: false });
exports.NodePendingAckParamsSchema = typebox_1.Type.Object({
    ids: typebox_1.Type.Array(primitives_js_1.NonEmptyString, { minItems: 1 }),
}, { additionalProperties: false });
exports.NodeDescribeParamsSchema = typebox_1.Type.Object({ nodeId: primitives_js_1.NonEmptyString }, { additionalProperties: false });
exports.NodeInvokeParamsSchema = typebox_1.Type.Object({
    nodeId: primitives_js_1.NonEmptyString,
    command: primitives_js_1.NonEmptyString,
    params: typebox_1.Type.Optional(typebox_1.Type.Unknown()),
    timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    idempotencyKey: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.NodeInvokeResultParamsSchema = typebox_1.Type.Object({
    id: primitives_js_1.NonEmptyString,
    nodeId: primitives_js_1.NonEmptyString,
    ok: typebox_1.Type.Boolean(),
    payload: typebox_1.Type.Optional(typebox_1.Type.Unknown()),
    payloadJSON: typebox_1.Type.Optional(typebox_1.Type.String()),
    error: typebox_1.Type.Optional(typebox_1.Type.Object({
        code: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
        message: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    }, { additionalProperties: false })),
}, { additionalProperties: false });
exports.NodeEventParamsSchema = typebox_1.Type.Object({
    event: primitives_js_1.NonEmptyString,
    payload: typebox_1.Type.Optional(typebox_1.Type.Unknown()),
    payloadJSON: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
exports.NodePendingDrainParamsSchema = typebox_1.Type.Object({
    maxItems: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1, maximum: 10 })),
}, { additionalProperties: false });
exports.NodePendingDrainItemSchema = typebox_1.Type.Object({
    id: primitives_js_1.NonEmptyString,
    type: NodePendingWorkTypeSchema,
    priority: typebox_1.Type.String({ enum: ["default", "normal", "high"] }),
    createdAtMs: typebox_1.Type.Integer({ minimum: 0 }),
    expiresAtMs: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Integer({ minimum: 0 }), typebox_1.Type.Null()])),
    payload: typebox_1.Type.Optional(typebox_1.Type.Record(typebox_1.Type.String(), typebox_1.Type.Unknown())),
}, { additionalProperties: false });
exports.NodePendingDrainResultSchema = typebox_1.Type.Object({
    nodeId: primitives_js_1.NonEmptyString,
    revision: typebox_1.Type.Integer({ minimum: 0 }),
    items: typebox_1.Type.Array(exports.NodePendingDrainItemSchema),
    hasMore: typebox_1.Type.Boolean(),
}, { additionalProperties: false });
exports.NodePendingEnqueueParamsSchema = typebox_1.Type.Object({
    nodeId: primitives_js_1.NonEmptyString,
    type: NodePendingWorkTypeSchema,
    priority: typebox_1.Type.Optional(NodePendingWorkPrioritySchema),
    expiresInMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1000, maximum: 86400000 })),
    wake: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.NodePendingEnqueueResultSchema = typebox_1.Type.Object({
    nodeId: primitives_js_1.NonEmptyString,
    revision: typebox_1.Type.Integer({ minimum: 0 }),
    queued: exports.NodePendingDrainItemSchema,
    wakeTriggered: typebox_1.Type.Boolean(),
}, { additionalProperties: false });
exports.NodeInvokeRequestEventSchema = typebox_1.Type.Object({
    id: primitives_js_1.NonEmptyString,
    nodeId: primitives_js_1.NonEmptyString,
    command: primitives_js_1.NonEmptyString,
    paramsJSON: typebox_1.Type.Optional(typebox_1.Type.String()),
    timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    idempotencyKey: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
