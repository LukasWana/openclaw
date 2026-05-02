"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ToolsEffectiveResultSchema = exports.ToolsEffectiveGroupSchema = exports.ToolsEffectiveEntrySchema = exports.ToolsCatalogResultSchema = exports.ToolCatalogGroupSchema = exports.ToolCatalogEntrySchema = exports.ToolCatalogProfileSchema = exports.ToolsEffectiveParamsSchema = exports.ToolsCatalogParamsSchema = exports.SkillsDetailResultSchema = exports.SkillsDetailParamsSchema = exports.SkillsSearchResultSchema = exports.SkillsSearchParamsSchema = exports.SkillsUpdateParamsSchema = exports.SkillsInstallParamsSchema = exports.SkillsBinsResultSchema = exports.SkillsBinsParamsSchema = exports.SkillsStatusParamsSchema = exports.ModelsListResultSchema = exports.ModelsListParamsSchema = exports.AgentsFilesSetResultSchema = exports.AgentsFilesSetParamsSchema = exports.AgentsFilesGetResultSchema = exports.AgentsFilesGetParamsSchema = exports.AgentsFilesListResultSchema = exports.AgentsFilesListParamsSchema = exports.AgentsFileEntrySchema = exports.AgentsDeleteResultSchema = exports.AgentsDeleteParamsSchema = exports.AgentsUpdateResultSchema = exports.AgentsUpdateParamsSchema = exports.AgentsCreateResultSchema = exports.AgentsCreateParamsSchema = exports.AgentsListResultSchema = exports.AgentsListParamsSchema = exports.AgentSummarySchema = exports.ModelChoiceSchema = void 0;
const typebox_1 = require("@sinclair/typebox");
const primitives_js_1 = require("./primitives.js");
exports.ModelChoiceSchema = typebox_1.Type.Object({
    id: primitives_js_1.NonEmptyString,
    name: primitives_js_1.NonEmptyString,
    provider: primitives_js_1.NonEmptyString,
    alias: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    contextWindow: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1 })),
    reasoning: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.AgentSummarySchema = typebox_1.Type.Object({
    id: primitives_js_1.NonEmptyString,
    name: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    identity: typebox_1.Type.Optional(typebox_1.Type.Object({
        name: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
        theme: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
        emoji: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
        avatar: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
        avatarUrl: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    }, { additionalProperties: false })),
    workspace: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    model: typebox_1.Type.Optional(typebox_1.Type.Object({
        primary: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
        fallbacks: typebox_1.Type.Optional(typebox_1.Type.Array(primitives_js_1.NonEmptyString)),
    }, { additionalProperties: false })),
}, { additionalProperties: false });
exports.AgentsListParamsSchema = typebox_1.Type.Object({}, { additionalProperties: false });
exports.AgentsListResultSchema = typebox_1.Type.Object({
    defaultId: primitives_js_1.NonEmptyString,
    mainKey: primitives_js_1.NonEmptyString,
    scope: typebox_1.Type.Union([typebox_1.Type.Literal("per-sender"), typebox_1.Type.Literal("global")]),
    agents: typebox_1.Type.Array(exports.AgentSummarySchema),
}, { additionalProperties: false });
exports.AgentsCreateParamsSchema = typebox_1.Type.Object({
    name: primitives_js_1.NonEmptyString,
    workspace: primitives_js_1.NonEmptyString,
    model: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    emoji: typebox_1.Type.Optional(typebox_1.Type.String()),
    avatar: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
exports.AgentsCreateResultSchema = typebox_1.Type.Object({
    ok: typebox_1.Type.Literal(true),
    agentId: primitives_js_1.NonEmptyString,
    name: primitives_js_1.NonEmptyString,
    workspace: primitives_js_1.NonEmptyString,
    model: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
exports.AgentsUpdateParamsSchema = typebox_1.Type.Object({
    agentId: primitives_js_1.NonEmptyString,
    name: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    workspace: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    model: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    emoji: typebox_1.Type.Optional(typebox_1.Type.String()),
    avatar: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
exports.AgentsUpdateResultSchema = typebox_1.Type.Object({
    ok: typebox_1.Type.Literal(true),
    agentId: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.AgentsDeleteParamsSchema = typebox_1.Type.Object({
    agentId: primitives_js_1.NonEmptyString,
    deleteFiles: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.AgentsDeleteResultSchema = typebox_1.Type.Object({
    ok: typebox_1.Type.Literal(true),
    agentId: primitives_js_1.NonEmptyString,
    removedBindings: typebox_1.Type.Integer({ minimum: 0 }),
}, { additionalProperties: false });
exports.AgentsFileEntrySchema = typebox_1.Type.Object({
    name: primitives_js_1.NonEmptyString,
    path: primitives_js_1.NonEmptyString,
    missing: typebox_1.Type.Boolean(),
    size: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    updatedAtMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 0 })),
    content: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
exports.AgentsFilesListParamsSchema = typebox_1.Type.Object({
    agentId: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.AgentsFilesListResultSchema = typebox_1.Type.Object({
    agentId: primitives_js_1.NonEmptyString,
    workspace: primitives_js_1.NonEmptyString,
    files: typebox_1.Type.Array(exports.AgentsFileEntrySchema),
}, { additionalProperties: false });
exports.AgentsFilesGetParamsSchema = typebox_1.Type.Object({
    agentId: primitives_js_1.NonEmptyString,
    name: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.AgentsFilesGetResultSchema = typebox_1.Type.Object({
    agentId: primitives_js_1.NonEmptyString,
    workspace: primitives_js_1.NonEmptyString,
    file: exports.AgentsFileEntrySchema,
}, { additionalProperties: false });
exports.AgentsFilesSetParamsSchema = typebox_1.Type.Object({
    agentId: primitives_js_1.NonEmptyString,
    name: primitives_js_1.NonEmptyString,
    content: typebox_1.Type.String(),
}, { additionalProperties: false });
exports.AgentsFilesSetResultSchema = typebox_1.Type.Object({
    ok: typebox_1.Type.Literal(true),
    agentId: primitives_js_1.NonEmptyString,
    workspace: primitives_js_1.NonEmptyString,
    file: exports.AgentsFileEntrySchema,
}, { additionalProperties: false });
exports.ModelsListParamsSchema = typebox_1.Type.Object({}, { additionalProperties: false });
exports.ModelsListResultSchema = typebox_1.Type.Object({
    models: typebox_1.Type.Array(exports.ModelChoiceSchema),
}, { additionalProperties: false });
exports.SkillsStatusParamsSchema = typebox_1.Type.Object({
    agentId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
exports.SkillsBinsParamsSchema = typebox_1.Type.Object({}, { additionalProperties: false });
exports.SkillsBinsResultSchema = typebox_1.Type.Object({
    bins: typebox_1.Type.Array(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
exports.SkillsInstallParamsSchema = typebox_1.Type.Union([
    typebox_1.Type.Object({
        name: primitives_js_1.NonEmptyString,
        installId: primitives_js_1.NonEmptyString,
        dangerouslyForceUnsafeInstall: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1000 })),
    }, { additionalProperties: false }),
    typebox_1.Type.Object({
        source: typebox_1.Type.Literal("clawhub"),
        slug: primitives_js_1.NonEmptyString,
        version: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
        force: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1000 })),
    }, { additionalProperties: false }),
]);
exports.SkillsUpdateParamsSchema = typebox_1.Type.Union([
    typebox_1.Type.Object({
        skillKey: primitives_js_1.NonEmptyString,
        enabled: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        apiKey: typebox_1.Type.Optional(typebox_1.Type.String()),
        env: typebox_1.Type.Optional(typebox_1.Type.Record(primitives_js_1.NonEmptyString, typebox_1.Type.String())),
    }, { additionalProperties: false }),
    typebox_1.Type.Object({
        source: typebox_1.Type.Literal("clawhub"),
        slug: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
        all: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    }, { additionalProperties: false }),
]);
exports.SkillsSearchParamsSchema = typebox_1.Type.Object({
    query: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    limit: typebox_1.Type.Optional(typebox_1.Type.Integer({ minimum: 1, maximum: 100 })),
}, { additionalProperties: false });
exports.SkillsSearchResultSchema = typebox_1.Type.Object({
    results: typebox_1.Type.Array(typebox_1.Type.Object({
        score: typebox_1.Type.Number(),
        slug: primitives_js_1.NonEmptyString,
        displayName: primitives_js_1.NonEmptyString,
        summary: typebox_1.Type.Optional(typebox_1.Type.String()),
        version: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
        updatedAt: typebox_1.Type.Optional(typebox_1.Type.Integer()),
    }, { additionalProperties: false })),
}, { additionalProperties: false });
exports.SkillsDetailParamsSchema = typebox_1.Type.Object({
    slug: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.SkillsDetailResultSchema = typebox_1.Type.Object({
    skill: typebox_1.Type.Union([
        typebox_1.Type.Object({
            slug: primitives_js_1.NonEmptyString,
            displayName: primitives_js_1.NonEmptyString,
            summary: typebox_1.Type.Optional(typebox_1.Type.String()),
            tags: typebox_1.Type.Optional(typebox_1.Type.Record(primitives_js_1.NonEmptyString, typebox_1.Type.String())),
            createdAt: typebox_1.Type.Integer(),
            updatedAt: typebox_1.Type.Integer(),
        }, { additionalProperties: false }),
        typebox_1.Type.Null(),
    ]),
    latestVersion: typebox_1.Type.Optional(typebox_1.Type.Union([
        typebox_1.Type.Object({
            version: primitives_js_1.NonEmptyString,
            createdAt: typebox_1.Type.Integer(),
            changelog: typebox_1.Type.Optional(typebox_1.Type.String()),
        }, { additionalProperties: false }),
        typebox_1.Type.Null(),
    ])),
    metadata: typebox_1.Type.Optional(typebox_1.Type.Union([
        typebox_1.Type.Object({
            os: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Array(typebox_1.Type.String()), typebox_1.Type.Null()])),
            systems: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.Array(typebox_1.Type.String()), typebox_1.Type.Null()])),
        }, { additionalProperties: false }),
        typebox_1.Type.Null(),
    ])),
    owner: typebox_1.Type.Optional(typebox_1.Type.Union([
        typebox_1.Type.Object({
            handle: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
            displayName: typebox_1.Type.Optional(typebox_1.Type.Union([primitives_js_1.NonEmptyString, typebox_1.Type.Null()])),
            image: typebox_1.Type.Optional(typebox_1.Type.Union([typebox_1.Type.String(), typebox_1.Type.Null()])),
        }, { additionalProperties: false }),
        typebox_1.Type.Null(),
    ])),
}, { additionalProperties: false });
exports.ToolsCatalogParamsSchema = typebox_1.Type.Object({
    agentId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    includePlugins: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
}, { additionalProperties: false });
exports.ToolsEffectiveParamsSchema = typebox_1.Type.Object({
    agentId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    sessionKey: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.ToolCatalogProfileSchema = typebox_1.Type.Object({
    id: typebox_1.Type.Union([
        typebox_1.Type.Literal("minimal"),
        typebox_1.Type.Literal("coding"),
        typebox_1.Type.Literal("messaging"),
        typebox_1.Type.Literal("full"),
    ]),
    label: primitives_js_1.NonEmptyString,
}, { additionalProperties: false });
exports.ToolCatalogEntrySchema = typebox_1.Type.Object({
    id: primitives_js_1.NonEmptyString,
    label: primitives_js_1.NonEmptyString,
    description: typebox_1.Type.String(),
    source: typebox_1.Type.Union([typebox_1.Type.Literal("core"), typebox_1.Type.Literal("plugin")]),
    pluginId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    optional: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    defaultProfiles: typebox_1.Type.Array(typebox_1.Type.Union([
        typebox_1.Type.Literal("minimal"),
        typebox_1.Type.Literal("coding"),
        typebox_1.Type.Literal("messaging"),
        typebox_1.Type.Literal("full"),
    ])),
}, { additionalProperties: false });
exports.ToolCatalogGroupSchema = typebox_1.Type.Object({
    id: primitives_js_1.NonEmptyString,
    label: primitives_js_1.NonEmptyString,
    source: typebox_1.Type.Union([typebox_1.Type.Literal("core"), typebox_1.Type.Literal("plugin")]),
    pluginId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    tools: typebox_1.Type.Array(exports.ToolCatalogEntrySchema),
}, { additionalProperties: false });
exports.ToolsCatalogResultSchema = typebox_1.Type.Object({
    agentId: primitives_js_1.NonEmptyString,
    profiles: typebox_1.Type.Array(exports.ToolCatalogProfileSchema),
    groups: typebox_1.Type.Array(exports.ToolCatalogGroupSchema),
}, { additionalProperties: false });
exports.ToolsEffectiveEntrySchema = typebox_1.Type.Object({
    id: primitives_js_1.NonEmptyString,
    label: primitives_js_1.NonEmptyString,
    description: typebox_1.Type.String(),
    rawDescription: typebox_1.Type.String(),
    source: typebox_1.Type.Union([typebox_1.Type.Literal("core"), typebox_1.Type.Literal("plugin"), typebox_1.Type.Literal("channel")]),
    pluginId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
    channelId: typebox_1.Type.Optional(primitives_js_1.NonEmptyString),
}, { additionalProperties: false });
exports.ToolsEffectiveGroupSchema = typebox_1.Type.Object({
    id: typebox_1.Type.Union([typebox_1.Type.Literal("core"), typebox_1.Type.Literal("plugin"), typebox_1.Type.Literal("channel")]),
    label: primitives_js_1.NonEmptyString,
    source: typebox_1.Type.Union([typebox_1.Type.Literal("core"), typebox_1.Type.Literal("plugin"), typebox_1.Type.Literal("channel")]),
    tools: typebox_1.Type.Array(exports.ToolsEffectiveEntrySchema),
}, { additionalProperties: false });
exports.ToolsEffectiveResultSchema = typebox_1.Type.Object({
    agentId: primitives_js_1.NonEmptyString,
    profile: primitives_js_1.NonEmptyString,
    groups: typebox_1.Type.Array(exports.ToolsEffectiveGroupSchema),
}, { additionalProperties: false });
