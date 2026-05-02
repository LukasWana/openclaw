"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecretInputSchema = exports.SecretRefSchema = exports.SecretRefSourceSchema = exports.GatewayClientModeSchema = exports.GatewayClientIdSchema = exports.InputProvenanceSchema = exports.SessionLabelString = exports.ChatSendSessionKeyString = exports.CHAT_SEND_SESSION_KEY_MAX_LENGTH = exports.NonEmptyString = void 0;
const typebox_1 = require("@sinclair/typebox");
const types_secrets_js_1 = require("../../../config/types.secrets.js");
const ref_contract_js_1 = require("../../../secrets/ref-contract.js");
const input_provenance_js_1 = require("../../../sessions/input-provenance.js");
const session_label_js_1 = require("../../../sessions/session-label.js");
const client_info_js_1 = require("../client-info.js");
exports.NonEmptyString = typebox_1.Type.String({ minLength: 1 });
exports.CHAT_SEND_SESSION_KEY_MAX_LENGTH = 512;
exports.ChatSendSessionKeyString = typebox_1.Type.String({
    minLength: 1,
    maxLength: exports.CHAT_SEND_SESSION_KEY_MAX_LENGTH,
});
exports.SessionLabelString = typebox_1.Type.String({
    minLength: 1,
    maxLength: session_label_js_1.SESSION_LABEL_MAX_LENGTH,
});
exports.InputProvenanceSchema = typebox_1.Type.Object({
    kind: typebox_1.Type.String({ enum: [...input_provenance_js_1.INPUT_PROVENANCE_KIND_VALUES] }),
    originSessionId: typebox_1.Type.Optional(typebox_1.Type.String()),
    sourceSessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    sourceChannel: typebox_1.Type.Optional(typebox_1.Type.String()),
    sourceTool: typebox_1.Type.Optional(typebox_1.Type.String()),
}, { additionalProperties: false });
exports.GatewayClientIdSchema = typebox_1.Type.Union(Object.values(client_info_js_1.GATEWAY_CLIENT_IDS).map((value) => typebox_1.Type.Literal(value)));
exports.GatewayClientModeSchema = typebox_1.Type.Union(Object.values(client_info_js_1.GATEWAY_CLIENT_MODES).map((value) => typebox_1.Type.Literal(value)));
exports.SecretRefSourceSchema = typebox_1.Type.Union([
    typebox_1.Type.Literal("env"),
    typebox_1.Type.Literal("file"),
    typebox_1.Type.Literal("exec"),
]);
const SecretProviderAliasString = typebox_1.Type.String({
    pattern: ref_contract_js_1.SECRET_PROVIDER_ALIAS_PATTERN.source,
});
const EnvSecretRefSchema = typebox_1.Type.Object({
    source: typebox_1.Type.Literal("env"),
    provider: SecretProviderAliasString,
    id: typebox_1.Type.String({ pattern: types_secrets_js_1.ENV_SECRET_REF_ID_RE.source }),
}, { additionalProperties: false });
const FileSecretRefSchema = typebox_1.Type.Object({
    source: typebox_1.Type.Literal("file"),
    provider: SecretProviderAliasString,
    id: typebox_1.Type.String({ pattern: ref_contract_js_1.FILE_SECRET_REF_ID_PATTERN.source }),
}, { additionalProperties: false });
const ExecSecretRefSchema = typebox_1.Type.Object({
    source: typebox_1.Type.Literal("exec"),
    provider: SecretProviderAliasString,
    id: typebox_1.Type.String({ pattern: ref_contract_js_1.EXEC_SECRET_REF_ID_JSON_SCHEMA_PATTERN }),
}, { additionalProperties: false });
exports.SecretRefSchema = typebox_1.Type.Union([
    EnvSecretRefSchema,
    FileSecretRefSchema,
    ExecSecretRefSchema,
]);
exports.SecretInputSchema = typebox_1.Type.Union([typebox_1.Type.String(), exports.SecretRefSchema]);
