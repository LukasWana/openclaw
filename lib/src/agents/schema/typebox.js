"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stringEnum = stringEnum;
exports.optionalStringEnum = optionalStringEnum;
exports.channelTargetSchema = channelTargetSchema;
exports.channelTargetsSchema = channelTargetsSchema;
const typebox_1 = require("@sinclair/typebox");
const channel_target_js_1 = require("../../infra/outbound/channel-target.js");
// NOTE: Avoid Type.Union([Type.Literal(...)]) which compiles to anyOf.
// Some providers reject anyOf in tool schemas; a flat string enum is safer.
function stringEnum(values, options = {}) {
    const enumValues = Array.isArray(values)
        ? values
        : values && typeof values === "object"
            ? Object.values(values).filter((value) => typeof value === "string")
            : [];
    return typebox_1.Type.Unsafe({
        type: "string",
        ...(enumValues.length > 0 ? { enum: [...enumValues] } : {}),
        ...options,
    });
}
function optionalStringEnum(values, options = {}) {
    return typebox_1.Type.Optional(stringEnum(values, options));
}
function channelTargetSchema(options) {
    return typebox_1.Type.String({
        description: options?.description ?? channel_target_js_1.CHANNEL_TARGET_DESCRIPTION,
    });
}
function channelTargetsSchema(options) {
    return typebox_1.Type.Array(channelTargetSchema({ description: options?.description ?? channel_target_js_1.CHANNEL_TARGETS_DESCRIPTION }));
}
