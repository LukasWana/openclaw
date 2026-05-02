"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigSchemaLookupResultSchema = exports.ConfigSchemaLookupChildSchema = exports.ConfigSchemaResponseSchema = exports.ConfigUiHintSchema = exports.UpdateRunParamsSchema = exports.ConfigSchemaLookupParamsSchema = exports.ConfigSchemaParamsSchema = exports.ConfigPatchParamsSchema = exports.ConfigApplyParamsSchema = exports.ConfigSetParamsSchema = exports.ConfigGetParamsSchema = void 0;
const typebox_1 = require("@sinclair/typebox");
const primitives_js_1 = require("./primitives.js");
const ConfigSchemaLookupPathString = typebox_1.Type.String({
    minLength: 1,
    maxLength: 1024,
    pattern: "^[A-Za-z0-9_./\\[\\]\\-*]+$",
});
exports.ConfigGetParamsSchema = typebox_1.Type.Object({}, { additionalProperties: false });
exports.ConfigSetParamsSchema = typebox_1.Type.Object({
    raw: primitives_js_1.NonEmptyString,
    baseHash: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
const ConfigApplyLikeParamsSchema = typebox_1.Type.Object({
    raw: primitives_js_1.NonEmptyString,
    baseHash: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    deliveryContext: typebox_1.Type.Optional(typebox_1.Type.Object({
        channel: typebox_1.Type.Optional(typebox_1.Type.String()),
        to: typebox_1.Type.Optional(typebox_1.Type.String()),
        accountId: typebox_1.Type.Optional(typebox_1.Type.String()),
        threadId: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.String(), typebox_1.Type.Number()])),
    }, { additionalProperties: false })),
    note: typebox_1.Type.Optional(typebox_1.Type.String()),
    restartDelayMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
}, { additionalProperties: false });
exports.ConfigApplyParamsSchema = ConfigApplyLikeParamsSchema;
exports.ConfigPatchParamsSchema = ConfigApplyLikeParamsSchema;
exports.ConfigSchemaParamsSchema = typebox_1.Type.Object({}, { additionalProperties: false });
exports.ConfigSchemaLookupParamsSchema = typebox_1.Type.Object({
    path: ConfigSchemaLookupPathString,
}, { additionalProperties: false });
exports.UpdateRunParamsSchema = typebox_1.Type.Object({
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    deliveryContext: typebox_1.Type.Optional(typebox_1.Type.Object({
        channel: typebox_1.Type.Optional(typebox_1.Type.String()),
        to: typebox_1.Type.Optional(typebox_1.Type.String()),
        accountId: typebox_1.Type.Optional(typebox_1.Type.String()),
        threadId: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.String(), typebox_1.Type.Number()])),
    }, { additionalProperties: false })),
    note: typebox_1.Type.Optional(typebox_1.Type.String()),
    restartDelayMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1 })),
}, { additionalProperties: false });
exports.ConfigUiHintSchema = typebox_1.Type.Object({
    label: typebox_1.Type.Optional(typebox_1.Type.String()),
    help: typebox_1.Type.Optional(typebox_1.Type.String()),
    tags: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String())),
    group: typebox_1.Type.Optional(typebox_1.Type.String()),
    order: typebox_1.Type.Optional(typebox_1.Type.Integer()),
    advanced: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    sensitive: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    placeholder: typebox_1.Type.Optional(typebox_1.Type.String()),
    itemTemplate: typebox_1.Type.Optional(typebox_1.Type.Unknown()),
}, { additionalProperties: false });
exports.ConfigSchemaResponseSchema = typebox_1.Type.Object({
    schema: typebox_1.Type.Unknown(),
    uiHints: typebox_1.Type.Record(typebox_1.Type.String(), exports.ConfigUiHintSchema),
    version: primitives_js_1.NonEmptyString,
    generatedAt: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.ConfigSchemaLookupChildSchema = typebox_1.Type.Object({
    key: primitives_js_1.NonEmptyString,
    path: primitives_js_1.NonEmptyString,
    type: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.String(), typebox_1.Type.Array(typebox_1.Type.String())])),
    required: typebox_1.Type.Boolean(),
    hasChildren: typebox_1.Type.Boolean(),
    hint: typebox_1.Type.Optional(exports.ConfigUiHintSchema),
    hintPath: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
exports.ConfigSchemaLookupResultSchema = typebox_1.Type.Object({
    path: primitives_js_1.NonEmptyString,
    schema: typebox_1.Type.Unknown(),
    hint: typebox_1.Type.Optional(exports.ConfigUiHintSchema),
    hintPath: typebox_1.Type.Optional(typebox_1.Type.String()),
    children: typebox_1.Type.Array(exports.ConfigSchemaLookupChildSchema),
}, { additionalProperties: false });
