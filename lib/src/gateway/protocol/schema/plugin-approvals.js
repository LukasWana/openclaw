"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PluginApprovalResolveParamsSchema = exports.PluginApprovalRequestParamsSchema = void 0;
const typebox_1 = require("@sinclair/typebox");
const plugin_approvals_js_1 = require("../../../infra/plugin-approvals.js");
const primitives_js_1 = require("./primitives.js");
exports.PluginApprovalRequestParamsSchema = typebox_1.Type.Object({
    pluginId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    title: typebox_1.Type.String({ minLength: 1, maxLength: plugin_approvals_js_1.PLUGIN_APPROVAL_TITLE_MAX_LENGTH }),
    description: typebox_1.Type.String({ minLength: 1, maxLength: plugin_approvals_js_1.PLUGIN_APPROVAL_DESCRIPTION_MAX_LENGTH }),
    severity: typebox_1.Type.Optional(typebox_1.Type.String({ enum: ["info", "warning", "critical"] })),
    toolName: typebox_1.Type.Optional(typebox_1.Type.String()),
    toolCallId: typebox_1.Type.Optional(typebox_1.Type.String()),
    agentId: typebox_1.Type.Optional(typebox_1.Type.String()),
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    turnSourceChannel: typebox_1.Type.Optional(typebox_1.Type.String()),
    turnSourceTo: typebox_1.Type.Optional(typebox_1.Type.String()),
    turnSourceAccountId: typebox_1.Type.Optional(typebox_1.Type.String()),
    turnSourceThreadId: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.String(), typebox_1.Type.Number()])),
    timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1, maximum: plugin_approvals_js_1.MAX_PLUGIN_APPROVAL_TIMEOUT_MS })),
    twoPhase: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.PluginApprovalResolveParamsSchema = typebox_1.Type.Object({
    id: primitives_js_1.NonEmptyString,
    decision: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
