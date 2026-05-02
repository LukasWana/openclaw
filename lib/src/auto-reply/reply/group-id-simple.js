"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractSimpleExplicitGroupId = extractSimpleExplicitGroupId;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function extractSimpleExplicitGroupId(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
    if (!trimmed) {
        return undefined;
    }
    const parts = trimmed.split(":").filter(Boolean);
    if (parts.length >= 3 && (parts[1] === "group" || parts[1] === "channel")) {
        const joined = parts.slice(2).join(":");
        return joined.replace(/:topic:.*$/, "") || undefined;
    }
    if (parts.length >= 2 && (parts[0] === "group" || parts[0] === "channel")) {
        const joined = parts.slice(1).join(":");
        return joined.replace(/:topic:.*$/, "") || undefined;
    }
    if (parts.length >= 2 && parts[0] === "whatsapp") {
        const joined = parts
            .slice(1)
            .join(":")
            .replace(/:topic:.*$/, "");
        if (/@g\.us$/i.test(joined)) {
            return joined || undefined;
        }
    }
    return undefined;
}
