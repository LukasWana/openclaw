"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCanvasHostUrl = resolveCanvasHostUrl;
const net_js_1 = require("../gateway/net.js");
const normalizeHost = (value, rejectLoopback) => {
    if (!value) {
        return "";
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return "";
    }
    if (rejectLoopback && (0, net_js_1.isLoopbackHost)(trimmed)) {
        return "";
    }
    return trimmed;
};
const parseHostHeader = (value) => {
    if (!value) {
        return { host: "" };
    }
    try {
        const parsed = new URL(`http://${value.trim()}`);
        const portRaw = parsed.port.trim();
        const port = portRaw ? Number.parseInt(portRaw, 10) : undefined;
        return {
            host: parsed.hostname,
            port: Number.isFinite(port) ? port : undefined,
        };
    }
    catch {
        return { host: "" };
    }
};
const parseForwardedProto = (value) => {
    if (Array.isArray(value)) {
        return value[0];
    }
    return value;
};
function resolveCanvasHostUrl(params) {
    const port = params.canvasPort;
    if (!port) {
        return undefined;
    }
    const scheme = params.scheme ??
        (parseForwardedProto(params.forwardedProto)?.trim() === "https" ? "https" : "http");
    const override = normalizeHost(params.hostOverride, true);
    const parsedRequestHost = parseHostHeader(params.requestHost);
    const requestHost = normalizeHost(parsedRequestHost.host, !!override);
    const localAddress = normalizeHost(params.localAddress, Boolean(override || requestHost));
    const host = override || requestHost || localAddress;
    if (!host) {
        return undefined;
    }
    // When the websocket is proxied over HTTPS (for example Tailscale Serve), the gateway's
    // internal listener still runs on 18789. In that case, expose the public port instead of
    // advertising the internal one back to clients.
    let exposedPort = port;
    if (!override && requestHost && port === 18789) {
        if (parsedRequestHost.port && parsedRequestHost.port > 0) {
            exposedPort = parsedRequestHost.port;
        }
        else if (scheme === "https") {
            exposedPort = 443;
        }
        else if (scheme === "http") {
            exposedPort = 80;
        }
    }
    const formatted = host.includes(":") ? `[${host}]` : host;
    return `${scheme}://${formatted}:${exposedPort}`;
}
