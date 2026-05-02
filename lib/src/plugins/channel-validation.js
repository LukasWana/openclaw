"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeRegisteredChannelPlugin = normalizeRegisteredChannelPlugin;
const chat_meta_js_1 = require("../channels/chat-meta.js");
const meta_normalization_js_1 = require("../channels/plugins/meta-normalization.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function pushChannelDiagnostic(params) {
    params.pushDiagnostic({
        level: params.level,
        pluginId: params.pluginId,
        source: params.source,
        message: params.message,
    });
}
function resolveBundledChannelMeta(id) {
    return (0, chat_meta_js_1.listChatChannels)().find((meta) => meta.id === id);
}
function collectMissingChannelMetaFields(meta) {
    const missing = [];
    if (!(0, string_coerce_js_1.normalizeOptionalString)(meta?.label)) {
        missing.push("label");
    }
    if (!(0, string_coerce_js_1.normalizeOptionalString)(meta?.selectionLabel)) {
        missing.push("selectionLabel");
    }
    if (!(0, string_coerce_js_1.normalizeOptionalString)(meta?.docsPath)) {
        missing.push("docsPath");
    }
    if (typeof meta?.blurb !== "string") {
        missing.push("blurb");
    }
    return missing;
}
function normalizeRegisteredChannelPlugin(params) {
    const id = (0, string_coerce_js_1.normalizeOptionalString)(params.plugin?.id) ??
        (0, string_coerce_js_1.normalizeStringifiedOptionalString)(params.plugin?.id) ??
        "";
    if (!id) {
        pushChannelDiagnostic({
            level: "error",
            pluginId: params.pluginId,
            source: params.source,
            message: "channel registration missing id",
            pushDiagnostic: params.pushDiagnostic,
        });
        return null;
    }
    const rawMeta = params.plugin.meta;
    const rawMetaId = (0, string_coerce_js_1.normalizeOptionalString)(rawMeta?.id);
    if (rawMetaId && rawMetaId !== id) {
        pushChannelDiagnostic({
            level: "warn",
            pluginId: params.pluginId,
            source: params.source,
            message: `channel "${id}" meta.id mismatch ("${rawMetaId}"); using registered channel id`,
            pushDiagnostic: params.pushDiagnostic,
        });
    }
    const missingFields = collectMissingChannelMetaFields(rawMeta);
    if (missingFields.length > 0) {
        pushChannelDiagnostic({
            level: "warn",
            pluginId: params.pluginId,
            source: params.source,
            message: `channel "${id}" registered incomplete metadata; filled missing ${missingFields.join(", ")}`,
            pushDiagnostic: params.pushDiagnostic,
        });
    }
    return {
        ...params.plugin,
        id,
        meta: (0, meta_normalization_js_1.normalizeChannelMeta)({
            id,
            meta: rawMeta,
            existing: resolveBundledChannelMeta(id),
        }),
    };
}
