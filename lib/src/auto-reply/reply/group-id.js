"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractSimpleExplicitGroupId = void 0;
exports.extractExplicitGroupId = extractExplicitGroupId;
const registry_loaded_js_1 = require("../../channels/plugins/registry-loaded.js");
const registry_js_1 = require("../../channels/registry.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const group_id_simple_js_1 = require("./group-id-simple.js");
Object.defineProperty(exports, "extractSimpleExplicitGroupId", { enumerable: true, get: function () { return group_id_simple_js_1.extractSimpleExplicitGroupId; } });
function extractExplicitGroupId(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
    if (!trimmed) {
        return undefined;
    }
    const simple = (0, group_id_simple_js_1.extractSimpleExplicitGroupId)(trimmed);
    if (simple) {
        return simple;
    }
    const firstPart = trimmed.split(":").find(Boolean);
    const channelId = (0, registry_js_1.normalizeAnyChannelId)(firstPart ?? "") ?? (0, string_coerce_js_1.normalizeOptionalLowercaseString)(firstPart);
    const messaging = channelId
        ? (0, registry_loaded_js_1.getLoadedChannelPluginById)(channelId)?.messaging
        : undefined;
    const parsed = messaging?.parseExplicitTarget?.({ raw: trimmed }) ?? null;
    if (parsed && parsed.chatType && parsed.chatType !== "direct") {
        return parsed.to.replace(/:topic:.*$/, "") || undefined;
    }
    return undefined;
}
