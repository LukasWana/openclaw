"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildChatChannelMetaById = buildChatChannelMetaById;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const bundled_channel_catalog_read_js_1 = require("./bundled-channel-catalog-read.js");
const ids_js_1 = require("./ids.js");
const exposure_js_1 = require("./plugins/exposure.js");
const CHAT_CHANNEL_ID_SET = new Set(ids_js_1.CHAT_CHANNEL_ORDER);
function toChatChannelMeta(params) {
    const label = (0, string_coerce_js_1.normalizeOptionalString)(params.channel.label);
    if (!label) {
        throw new Error(`Missing label for bundled chat channel "${params.id}"`);
    }
    const exposure = (0, exposure_js_1.resolveChannelExposure)(params.channel);
    return {
        id: params.id,
        label,
        selectionLabel: (0, string_coerce_js_1.normalizeOptionalString)(params.channel.selectionLabel) || label,
        docsPath: (0, string_coerce_js_1.normalizeOptionalString)(params.channel.docsPath) || `/channels/${params.id}`,
        docsLabel: (0, string_coerce_js_1.normalizeOptionalString)(params.channel.docsLabel),
        blurb: (0, string_coerce_js_1.normalizeOptionalString)(params.channel.blurb) || "",
        ...(params.channel.aliases?.length ? { aliases: params.channel.aliases } : {}),
        ...(params.channel.order !== undefined ? { order: params.channel.order } : {}),
        ...(params.channel.selectionDocsPrefix !== undefined
            ? { selectionDocsPrefix: params.channel.selectionDocsPrefix }
            : {}),
        ...(params.channel.selectionDocsOmitLabel !== undefined
            ? { selectionDocsOmitLabel: params.channel.selectionDocsOmitLabel }
            : {}),
        ...(params.channel.selectionExtras?.length
            ? { selectionExtras: params.channel.selectionExtras }
            : {}),
        ...((0, string_coerce_js_1.normalizeOptionalString)(params.channel.detailLabel)
            ? { detailLabel: (0, string_coerce_js_1.normalizeOptionalString)(params.channel.detailLabel) }
            : {}),
        ...((0, string_coerce_js_1.normalizeOptionalString)(params.channel.systemImage)
            ? { systemImage: (0, string_coerce_js_1.normalizeOptionalString)(params.channel.systemImage) }
            : {}),
        ...(params.channel.markdownCapable !== undefined
            ? { markdownCapable: params.channel.markdownCapable }
            : {}),
        exposure,
        ...(params.channel.quickstartAllowFrom !== undefined
            ? { quickstartAllowFrom: params.channel.quickstartAllowFrom }
            : {}),
        ...(params.channel.forceAccountBinding !== undefined
            ? { forceAccountBinding: params.channel.forceAccountBinding }
            : {}),
        ...(params.channel.preferSessionLookupForAnnounceTarget !== undefined
            ? {
                preferSessionLookupForAnnounceTarget: params.channel.preferSessionLookupForAnnounceTarget,
            }
            : {}),
        ...(params.channel.preferOver?.length ? { preferOver: params.channel.preferOver } : {}),
    };
}
function buildChatChannelMetaById() {
    const entries = new Map();
    for (const entry of (0, bundled_channel_catalog_read_js_1.listBundledChannelCatalogEntries)()) {
        const rawId = (0, string_coerce_js_1.normalizeOptionalString)(entry.id);
        if (!rawId || !CHAT_CHANNEL_ID_SET.has(rawId)) {
            continue;
        }
        const id = rawId;
        entries.set(id, toChatChannelMeta({
            id,
            channel: entry.channel,
        }));
    }
    return Object.freeze(Object.fromEntries(entries));
}
