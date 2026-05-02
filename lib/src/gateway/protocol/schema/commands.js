"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CommandsListResultSchema = exports.CommandsListParamsSchema = exports.CommandEntrySchema = exports.CommandArgSchema = exports.CommandArgChoiceSchema = exports.CommandCategorySchema = exports.CommandScopeSchema = exports.CommandSourceSchema = exports.COMMAND_LIST_MAX_ITEMS = exports.COMMAND_CHOICE_LABEL_MAX_LENGTH = exports.COMMAND_CHOICE_VALUE_MAX_LENGTH = exports.COMMAND_ARG_CHOICES_MAX_ITEMS = exports.COMMAND_ARG_DESCRIPTION_MAX_LENGTH = exports.COMMAND_ARG_NAME_MAX_LENGTH = exports.COMMAND_ARGS_MAX_ITEMS = exports.COMMAND_ALIAS_MAX_ITEMS = exports.COMMAND_DESCRIPTION_MAX_LENGTH = exports.COMMAND_NAME_MAX_LENGTH = void 0;
const typebox_1 = require("@sinclair/typebox");
const primitives_js_1 = require("./primitives.js");
exports.COMMAND_NAME_MAX_LENGTH = 200;
exports.COMMAND_DESCRIPTION_MAX_LENGTH = 2000;
exports.COMMAND_ALIAS_MAX_ITEMS = 20;
exports.COMMAND_ARGS_MAX_ITEMS = 20;
exports.COMMAND_ARG_NAME_MAX_LENGTH = 200;
exports.COMMAND_ARG_DESCRIPTION_MAX_LENGTH = 500;
exports.COMMAND_ARG_CHOICES_MAX_ITEMS = 50;
exports.COMMAND_CHOICE_VALUE_MAX_LENGTH = 200;
exports.COMMAND_CHOICE_LABEL_MAX_LENGTH = 200;
exports.COMMAND_LIST_MAX_ITEMS = 500;
const BoundedNonEmptyString = (maxLength) => typebox_1.Type.String({ minLength: 1, maxLength });
exports.CommandSourceSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("native"),
    typebox_1.Type.Literal("skill"),
    typebox_1.Type.Literal("plugin"),
]);
exports.CommandScopeSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("text"),
    typebox_1.Type.Literal("native"),
    typebox_1.Type.Literal("both"),
]);
exports.CommandCategorySchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("session"),
    typebox_1.Type.Literal("options"),
    typebox_1.Type.Literal("status"),
    typebox_1.Type.Literal("management"),
    typebox_1.Type.Literal("media"),
    typebox_1.Type.Literal("tools"),
    typebox_1.Type.Literal("docks"),
]);
exports.CommandArgChoiceSchema = typebox_1.Type.Object({
    value: typebox_1.Type.String({ maxLength: exports.COMMAND_CHOICE_VALUE_MAX_LENGTH }),
    label: typebox_1.Type.String({ maxLength: exports.COMMAND_CHOICE_LABEL_MAX_LENGTH }),
}, { additionalProperties: false });
exports.CommandArgSchema = typebox_1.Type.Object({
    name: BoundedNonEmptyString(exports.COMMAND_ARG_NAME_MAX_LENGTH),
    description: typebox_1.Type.String({ maxLength: exports.COMMAND_ARG_DESCRIPTION_MAX_LENGTH }),
    type: typebox_1.Type.Union([typebox_1.Type.Literal("string"), typebox_1.Type.Literal("number"), typebox_1.Type.Literal("boolean")]),
    required: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    choices: typebox_1.Type.Optional(typebox_1.Type.Array(exports.CommandArgChoiceSchema, { maxItems: exports.COMMAND_ARG_CHOICES_MAX_ITEMS })),
    dynamic: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.CommandEntrySchema = typebox_1.Type.Object({
    name: BoundedNonEmptyString(exports.COMMAND_NAME_MAX_LENGTH),
    nativeName: typebox_1.Type.Optional(BoundedNonEmptyString(exports.COMMAND_NAME_MAX_LENGTH)),
    textAliases: typebox_1.Type.Optional(typebox_1.Type.Array(BoundedNonEmptyString(exports.COMMAND_NAME_MAX_LENGTH), {
        maxItems: exports.COMMAND_ALIAS_MAX_ITEMS,
    })),
    description: typebox_1.Type.String({ maxLength: exports.COMMAND_DESCRIPTION_MAX_LENGTH }),
    category: typebox_1.Type.Optional(exports.CommandCategorySchema),
    source: exports.CommandSourceSchema,
    scope: exports.CommandScopeSchema,
    acceptsArgs: typebox_1.Type.Boolean(),
    args: typebox_1.Type.Optional(typebox_1.Type.Array(exports.CommandArgSchema, { maxItems: exports.COMMAND_ARGS_MAX_ITEMS })),
}, { additionalProperties: false });
exports.CommandsListParamsSchema = typebox_1.Type.Object({
    agentId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    provider: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    scope: typebox_1.Type.Optional(exports.CommandScopeSchema),
    includeArgs: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.CommandsListResultSchema = typebox_1.Type.Object({
    commands: typebox_1.Type.Array(exports.CommandEntrySchema, { maxItems: exports.COMMAND_LIST_MAX_ITEMS }),
}, { additionalProperties: false });
