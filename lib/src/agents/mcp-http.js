"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveHttpMcpServerLaunchConfig = resolveHttpMcpServerLaunchConfig;
exports.describeHttpMcpServerLaunchConfig = describeHttpMcpServerLaunchConfig;
const redact_sensitive_url_js_1 = require("../shared/net/redact-sensitive-url.js");
const mcp_config_shared_js_1 = require("./mcp-config-shared.js");
function resolveHttpMcpServerLaunchConfig(raw, options) {
    if (!(0, mcp_config_shared_js_1.isMcpConfigRecord)(raw)) {
        return { ok: false, reason: "server config must be an object" };
    }
    if (typeof raw.url !== "string" || raw.url.trim().length === 0) {
        return { ok: false, reason: "its url is missing" };
    }
    const url = raw.url.trim();
    let parsed;
    try {
        parsed = new URL(url);
    }
    catch {
        return {
            ok: false,
            reason: `its url is not a valid URL: ${(0, redact_sensitive_url_js_1.redactSensitiveUrlLikeString)(url)}`,
        };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return {
            ok: false,
            reason: `only http and https URLs are supported, got ${parsed.protocol}`,
        };
    }
    let headers;
    if (raw.headers !== undefined && raw.headers !== null) {
        if (!(0, mcp_config_shared_js_1.isMcpConfigRecord)(raw.headers)) {
            options?.onMalformedHeaders?.(raw.headers);
        }
        else {
            headers = (0, mcp_config_shared_js_1.toMcpStringRecord)(raw.headers, {
                onDroppedEntry: options?.onDroppedHeader,
            });
        }
    }
    return {
        ok: true,
        config: {
            transportType: options?.transportType ?? "sse",
            url,
            headers,
        },
    };
}
function describeHttpMcpServerLaunchConfig(config) {
    return (0, redact_sensitive_url_js_1.redactSensitiveUrl)(config.url);
}
