"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeChatType = normalizeChatType;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeChatType(raw) {
    const value = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!value) {
        return undefined;
    }
    if (value === "direct" || value === "dm") {
        return "direct";
    }
    if (value === "group") {
        return "group";
    }
    if (value === "channel") {
        return "channel";
    }
    return undefined;
}
