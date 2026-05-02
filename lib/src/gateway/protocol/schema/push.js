"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PushTestResultSchema = exports.PushTestParamsSchema = void 0;
const typebox_1 = require("@sinclair/typebox");
const primitives_js_1 = require("./primitives.js");
const ApnsEnvironmentSchema = typebox_1.Type.String({ enum: ["sandbox", "production"] });
exports.PushTestParamsSchema = typebox_1.Type.Object({
    nodeId: primitives_js_1.NonEmptyString,
    title: typebox_1.Type.Optional(typebox_1.Type.String()),
    body: typebox_1.Type.Optional(typebox_1.Type.String()),
    environment: typebox_1.Type.Optional(ApnsEnvironmentSchema),
}, { additionalProperties: false });
exports.PushTestResultSchema = typebox_1.Type.Object({
    ok: typebox_1.Type.Boolean(),
    status: typebox_1.Type.Integer(),
    apnsId: typebox_1.Type.Optional(typebox_1.Type.String()),
    reason: typebox_1.Type.Optional(typebox_1.Type.String()),
    tokenSuffix: typebox_1.Type.String(),
    topic: typebox_1.Type.String(),
    environment: ApnsEnvironmentSchema,
    transport: typebox_1.Type.String({ enum: ["direct", "relay"] }),
}, { additionalProperties: false });
