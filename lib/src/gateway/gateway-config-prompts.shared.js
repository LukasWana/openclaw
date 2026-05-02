"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TAILSCALE_DOCS_LINES = exports.TAILSCALE_MISSING_BIN_NOTE_LINES = exports.TAILSCALE_EXPOSURE_OPTIONS = void 0;
exports.buildTailnetHttpsOrigin = buildTailnetHttpsOrigin;
exports.appendAllowedOrigin = appendAllowedOrigin;
exports.maybeAddTailnetOriginToControlUiAllowedOrigins = maybeAddTailnetOriginToControlUiAllowedOrigins;
const tailscale_js_1 = require("../infra/tailscale.js");
const ip_js_1 = require("../shared/net/ip.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.TAILSCALE_EXPOSURE_OPTIONS = [
    { value: "off", label: "Off", hint: "No Tailscale exposure" },
    {
        value: "serve",
        label: "Serve",
        hint: "Private HTTPS for your tailnet (devices on Tailscale)",
    },
    {
        value: "funnel",
        label: "Funnel",
        hint: "Public HTTPS via Tailscale Funnel (internet)",
    },
];
exports.TAILSCALE_MISSING_BIN_NOTE_LINES = [
    "Tailscale binary not found in PATH or /Applications.",
    "Ensure Tailscale is installed from:",
    "  https://tailscale.com/download/mac",
    "",
    "You can continue setup, but serve/funnel will fail at runtime.",
];
exports.TAILSCALE_DOCS_LINES = [
    "Docs:",
    "https://docs.openclaw.ai/gateway/tailscale",
    "https://docs.openclaw.ai/web",
];
function normalizeTailnetHostForUrl(rawHost) {
    const trimmed = rawHost.trim().replace(/\.$/, "");
    if (!trimmed) {
        return null;
    }
    const parsed = (0, ip_js_1.parseCanonicalIpAddress)(trimmed);
    if (parsed && (0, ip_js_1.isIpv6Address)(parsed)) {
        return `[${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(parsed.toString())}]`;
    }
    return trimmed;
}
function buildTailnetHttpsOrigin(rawHost) {
    const normalizedHost = normalizeTailnetHostForUrl(rawHost);
    if (!normalizedHost) {
        return null;
    }
    try {
        return new URL(`https://${normalizedHost}`).origin;
    }
    catch {
        return null;
    }
}
function appendAllowedOrigin(existing, origin) {
    const current = existing ?? [];
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(origin);
    if (current.some((entry) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry) === normalized)) {
        return current;
    }
    return [...current, origin];
}
async function maybeAddTailnetOriginToControlUiAllowedOrigins(params) {
    if (params.tailscaleMode !== "serve" && params.tailscaleMode !== "funnel") {
        return params.config;
    }
    const tsOrigin = await (0, tailscale_js_1.getTailnetHostname)(undefined, params.tailscaleBin ?? undefined)
        .then((host) => buildTailnetHttpsOrigin(host))
        .catch(() => null);
    if (!tsOrigin) {
        return params.config;
    }
    const existing = params.config.gateway?.controlUi?.allowedOrigins ?? [];
    const updatedOrigins = appendAllowedOrigin(existing, tsOrigin);
    return {
        ...params.config,
        gateway: {
            ...params.config.gateway,
            controlUi: {
                ...params.config.gateway?.controlUi,
                allowedOrigins: updatedOrigins,
            },
        },
    };
}
