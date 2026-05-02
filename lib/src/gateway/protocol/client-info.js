"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GATEWAY_CLIENT_CAPS = exports.GATEWAY_CLIENT_MODES = exports.GATEWAY_CLIENT_NAMES = exports.GATEWAY_CLIENT_IDS = void 0;
exports.normalizeGatewayClientId = normalizeGatewayClientId;
exports.normalizeGatewayClientName = normalizeGatewayClientName;
exports.normalizeGatewayClientMode = normalizeGatewayClientMode;
exports.hasGatewayClientCap = hasGatewayClientCap;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
exports.GATEWAY_CLIENT_IDS = {
    WEBCHAT_UI: "webchat-ui",
    CONTROL_UI: "openclaw-control-ui",
    TUI: "openclaw-tui",
    WEBCHAT: "webchat",
    CLI: "cli",
    GATEWAY_CLIENT: "gateway-client",
    MACOS_APP: "openclaw-macos",
    IOS_APP: "openclaw-ios",
    ANDROID_APP: "openclaw-android",
    NODE_HOST: "node-host",
    TEST: "test",
    FINGERPRINT: "fingerprint",
    PROBE: "openclaw-probe",
};
// Back-compat naming (internal): these values are IDs, not display names.
exports.GATEWAY_CLIENT_NAMES = exports.GATEWAY_CLIENT_IDS;
exports.GATEWAY_CLIENT_MODES = {
    WEBCHAT: "webchat",
    CLI: "cli",
    UI: "ui",
    BACKEND: "backend",
    NODE: "node",
    PROBE: "probe",
    TEST: "test",
};
exports.GATEWAY_CLIENT_CAPS = {
    TOOL_EVENTS: "tool-events",
};
const GATEWAY_CLIENT_ID_SET = new Set(Object.values(exports.GATEWAY_CLIENT_IDS));
const GATEWAY_CLIENT_MODE_SET = new Set(Object.values(exports.GATEWAY_CLIENT_MODES));
function normalizeGatewayClientId(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!normalized) {
        return undefined;
    }
    return GATEWAY_CLIENT_ID_SET.has(normalized)
        ? normalized
        : undefined;
}
function normalizeGatewayClientName(raw) {
    return normalizeGatewayClientId(raw);
}
function normalizeGatewayClientMode(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!normalized) {
        return undefined;
    }
    return GATEWAY_CLIENT_MODE_SET.has(normalized)
        ? normalized
        : undefined;
}
function hasGatewayClientCap(caps, cap) {
    if (!Array.isArray(caps)) {
        return false;
    }
    return caps.includes(cap);
}
