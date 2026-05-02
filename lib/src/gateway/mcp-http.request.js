"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateMcpLoopbackRequest = validateMcpLoopbackRequest;
exports.readMcpHttpBody = readMcpHttpBody;
exports.resolveMcpRequestContext = resolveMcpRequestContext;
const sessions_js_1 = require("../config/sessions.js");
const secret_equal_js_1 = require("../security/secret-equal.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const http_utils_js_1 = require("./http-utils.js");
const net_js_1 = require("./net.js");
const origin_check_js_1 = require("./origin-check.js");
const MAX_MCP_BODY_BYTES = 1048576;
function resolveScopedSessionKey(cfg, rawSessionKey) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(rawSessionKey);
    return !trimmed || trimmed === "main" ? (0, sessions_js_1.resolveMainSessionKey)(cfg) : trimmed;
}
function rejectsBrowserLoopbackRequest(req) {
    const origin = (0, http_utils_js_1.getHeader)(req, "origin");
    if (!origin) {
        // No Origin header → not a browser request. Native MCP clients
        // (curl, codex CLI, scripted MCP clients) never set Origin; let
        // them through to the bearer check.
        return false;
    }
    // Defer to checkBrowserOrigin. It already treats loopback peers
    // talking to a loopback Origin as `local-loopback`, which covers
    // the legitimate `localhost`↔`127.0.0.1` mismatch that browsers
    // flag as `Sec-Fetch-Site: cross-site` even though both ends are
    // local. A blanket cross-site early-return here would block that
    // flow even with a valid bearer; the helper's isLocalClient +
    // isLoopbackHost gating is the authoritative check.
    return !(0, origin_check_js_1.checkBrowserOrigin)({
        requestHost: (0, http_utils_js_1.getHeader)(req, "host"),
        origin,
        isLocalClient: (0, net_js_1.isLoopbackAddress)(req.socket?.remoteAddress),
    }).ok;
}
function validateMcpLoopbackRequest(params) {
    let url;
    try {
        url = new URL(params.req.url ?? "/", `http://${params.req.headers.host ?? "localhost"}`);
    }
    catch {
        params.res.writeHead(400, { "Content-Type": "application/json" });
        params.res.end(JSON.stringify({ error: "bad_request" }));
        return false;
    }
    if (params.req.method === "GET" && url.pathname.startsWith("/.well-known/")) {
        params.res.writeHead(404);
        params.res.end();
        return false;
    }
    if (url.pathname !== "/mcp") {
        params.res.writeHead(404, { "Content-Type": "application/json" });
        params.res.end(JSON.stringify({ error: "not_found" }));
        return false;
    }
    if (params.req.method !== "POST") {
        params.res.writeHead(405, { Allow: "POST" });
        params.res.end();
        return false;
    }
    if (rejectsBrowserLoopbackRequest(params.req)) {
        params.res.writeHead(403, { "Content-Type": "application/json" });
        params.res.end(JSON.stringify({ error: "forbidden" }));
        return false;
    }
    const authHeader = (0, http_utils_js_1.getHeader)(params.req, "authorization") ?? "";
    if (!(0, secret_equal_js_1.safeEqualSecret)(authHeader, `Bearer ${params.token}`)) {
        params.res.writeHead(401, { "Content-Type": "application/json" });
        params.res.end(JSON.stringify({ error: "unauthorized" }));
        return false;
    }
    const contentType = (0, http_utils_js_1.getHeader)(params.req, "content-type") ?? "";
    if (!contentType.startsWith("application/json")) {
        params.res.writeHead(415, { "Content-Type": "application/json" });
        params.res.end(JSON.stringify({ error: "unsupported_media_type" }));
        return false;
    }
    return true;
}
async function readMcpHttpBody(req) {
    return await new Promise((resolve, reject) => {
        const chunks = [];
        let received = 0;
        req.on("data", (chunk) => {
            received += chunk.length;
            if (received > MAX_MCP_BODY_BYTES) {
                req.destroy();
                reject(new Error(`Request body exceeds ${MAX_MCP_BODY_BYTES} bytes`));
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
        req.on("error", reject);
    });
}
function resolveMcpRequestContext(req, cfg) {
    const senderIsOwnerRaw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)((0, http_utils_js_1.getHeader)(req, "x-openclaw-sender-is-owner"));
    return {
        sessionKey: resolveScopedSessionKey(cfg, (0, http_utils_js_1.getHeader)(req, "x-session-key")),
        messageProvider: (0, message_channel_js_1.normalizeMessageChannel)((0, http_utils_js_1.getHeader)(req, "x-openclaw-message-channel")) ?? undefined,
        accountId: (0, string_coerce_js_1.normalizeOptionalString)((0, http_utils_js_1.getHeader)(req, "x-openclaw-account-id")),
        senderIsOwner: senderIsOwnerRaw === "true" ? true : senderIsOwnerRaw === "false" ? false : undefined,
    };
}
