"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecretsResolveResultSchema = exports.SecretsResolveAssignmentSchema = exports.SecretsResolveParamsSchema = exports.SecretsReloadParamsSchema = void 0;
const typebox_1 = require("@sinclair/typebox");
const primitives_js_1 = require("./primitives.js");
exports.SecretsReloadParamsSchema = typebox_1.Type.Object({}, { additionalProperties: false });
exports.SecretsResolveParamsSchema = typebox_1.Type.Object({
    commandName: primitives_js_1.NonEmptyString,
    targetIds: typebox_1.Type.Array(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
exports.SecretsResolveAssignmentSchema = typebox_1.Type.Object({
    path: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    pathSegments: typebox_1.Type.Array(primitives_js_1.NonEmptyString),
    value: typebox_1.Type.Unknown(),
}, { additionalProperties: false });
exports.SecretsResolveResultSchema = typebox_1.Type.Object({
    ok: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    assignments: typebox_1.Type.Optional(typebox_1.Type.Array(exports.SecretsResolveAssignmentSchema)),
    diagnostics: typebox_1.Type.Optional(typebox_1.Type.Array(primitives_js_1.NonEmptyString)),
    inactiveRefPaths: typebox_1.Type.Optional(typebox_1.Type.Array(primitives_js_1.NonEmptyString)),
}, { additionalProperties: false });
