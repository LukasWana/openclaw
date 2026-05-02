"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.attachGatewayWsConnectionHandler = attachGatewayWsConnectionHandler;
const node_crypto_1 = require("node:crypto");
const canvas_host_url_js_1 = require("../../infra/canvas-host-url.js");
const skills_remote_js_1 = require("../../infra/skills-remote.js");
const system_presence_js_1 = require("../../infra/system-presence.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const handshake_timeouts_js_1 = require("../handshake-timeouts.js");
const net_js_1 = require("../net.js");
const nodes_js_1 = require("../server-methods/nodes.js");
const server_utils_js_1 = require("../server-utils.js");
const ws_log_js_1 = require("../ws-log.js");
const health_state_js_1 = require("./health-state.js");
const presence_events_js_1 = require("./presence-events.js");
const message_handler_js_1 = require("./ws-connection/message-handler.js");
const ws_shared_generation_js_1 = require("./ws-shared-generation.js");
const LOG_HEADER_MAX_LEN = 300;
const LOG_HEADER_FORMAT_REGEX = /\p{Cf}/gu;
function replaceControlChars(value) {
    let cleaned = "";
    for (const char of value) {
        const codePoint = char.codePointAt(0);
        if (codePoint !== undefined &&
            (codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f))) {
            cleaned += " ";
            continue;
        }
        cleaned += char;
    }
    return cleaned;
}
const sanitizeLogValue = (value) => {
    if (!value) {
        return undefined;
    }
    const cleaned = replaceControlChars(value)
        .replace(LOG_HEADER_FORMAT_REGEX, " ")
        .replace(/\s+/g, " ")
        .trim();
    if (!cleaned) {
        return undefined;
    }
    if (cleaned.length <= LOG_HEADER_MAX_LEN) {
        return cleaned;
    }
    return (0, utils_js_1.truncateUtf16Safe)(cleaned, LOG_HEADER_MAX_LEN);
};
function formatSocketEndpoint(address, port) {
    if (!address) {
        return undefined;
    }
    if (port === undefined) {
        return address;
    }
    return address.includes(":") ? `[${address}]:${port}` : `${address}:${port}`;
}
function resolveSocketAddress(socket) {
    const rawSocket = socket._socket;
    const remoteAddr = rawSocket?.remoteAddress;
    const remotePort = rawSocket?.remotePort;
    const localAddr = rawSocket?.localAddress;
    const localPort = rawSocket?.localPort;
    const remoteEndpoint = formatSocketEndpoint(remoteAddr, remotePort);
    const localEndpoint = formatSocketEndpoint(localAddr, localPort);
    return {
        remoteAddr,
        remotePort,
        localAddr,
        localPort,
        endpoint: remoteEndpoint && localEndpoint
            ? `${remoteEndpoint}->${localEndpoint}`
            : (remoteEndpoint ?? localEndpoint),
    };
}
function attachGatewayWsConnectionHandler(params) {
    const { wss, clients, preauthConnectionBudget, port, gatewayHost, canvasHostEnabled, canvasHostServerPort, resolvedAuth, getResolvedAuth = () => resolvedAuth, getRequiredSharedGatewaySessionGeneration = () => (0, ws_shared_generation_js_1.resolveSharedGatewaySessionGeneration)(getResolvedAuth()), rateLimiter, browserRateLimiter, gatewayMethods, events, logGateway, logHealth, logWsControl, extraHandlers, broadcast, buildRequestContext, } = params;
    const originCheckMetrics = { hostHeaderFallbackAccepted: 0 };
    wss.on("connection", (socket, upgradeReq) => {
        let client = null;
        let closed = false;
        const openedAt = Date.now();
        const connId = (0, node_crypto_1.randomUUID)();
        const { remoteAddr, remotePort, localAddr, localPort, endpoint } = resolveSocketAddress(socket);
        const preauthBudgetKey = socket.__openclawPreauthBudgetKey;
        socket.__openclawPreauthBudgetClaimed = true;
        const headerValue = (value) => Array.isArray(value) ? value[0] : value;
        const requestHost = headerValue(upgradeReq.headers.host);
        const requestOrigin = headerValue(upgradeReq.headers.origin);
        const requestUserAgent = headerValue(upgradeReq.headers["user-agent"]);
        const forwardedFor = headerValue(upgradeReq.headers["x-forwarded-for"]);
        const realIp = headerValue(upgradeReq.headers["x-real-ip"]);
        const canvasHostPortForWs = canvasHostServerPort ?? (canvasHostEnabled ? port : undefined);
        const canvasHostOverride = gatewayHost && gatewayHost !== "0.0.0.0" && gatewayHost !== "::" ? gatewayHost : undefined;
        const canvasHostUrl = (0, canvas_host_url_js_1.resolveCanvasHostUrl)({
            canvasPort: canvasHostPortForWs,
            hostOverride: canvasHostServerPort ? canvasHostOverride : undefined,
            requestHost: upgradeReq.headers.host,
            forwardedProto: upgradeReq.headers["x-forwarded-proto"],
            localAddress: upgradeReq.socket?.localAddress,
        });
        (0, ws_log_js_1.logWs)("in", "open", { connId, remoteAddr, remotePort, localAddr, localPort, endpoint });
        let handshakeState = "pending";
        let holdsPreauthBudget = true;
        let closeCause;
        let closeMeta = {};
        let lastFrameType;
        let lastFrameMethod;
        let lastFrameId;
        const setCloseCause = (cause, meta) => {
            if (!closeCause) {
                closeCause = cause;
            }
            if (meta && Object.keys(meta).length > 0) {
                closeMeta = { ...closeMeta, ...meta };
            }
        };
        const releasePreauthBudget = () => {
            if (!holdsPreauthBudget) {
                return;
            }
            holdsPreauthBudget = false;
            preauthConnectionBudget.release(preauthBudgetKey);
        };
        const setLastFrameMeta = (meta) => {
            if (meta.type || meta.method || meta.id) {
                lastFrameType = meta.type ?? lastFrameType;
                lastFrameMethod = meta.method ?? lastFrameMethod;
                lastFrameId = meta.id ?? lastFrameId;
            }
        };
        const send = (obj) => {
            try {
                socket.send(JSON.stringify(obj));
            }
            catch {
                /* ignore */
            }
        };
        const connectNonce = (0, node_crypto_1.randomUUID)();
        send({
            type: "event",
            event: "connect.challenge",
            payload: { nonce: connectNonce, ts: Date.now() },
        });
        const close = (code = 1000, reason) => {
            if (closed) {
                return;
            }
            closed = true;
            clearTimeout(handshakeTimer);
            releasePreauthBudget();
            if (client) {
                clients.delete(client);
            }
            try {
                socket.close(code, reason);
            }
            catch {
                /* ignore */
            }
        };
        socket.once("error", (err) => {
            logWsControl.warn(`error conn=${connId} remote=${remoteAddr ?? "?"}: ${(0, server_utils_js_1.formatError)(err)}`);
            close();
        });
        const isNoisySwiftPmHelperClose = (userAgent, remote) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(userAgent).includes("swiftpm-testing-helper") &&
            (0, net_js_1.isLoopbackAddress)(remote);
        socket.once("close", (code, reason) => {
            const durationMs = Date.now() - openedAt;
            const logForwardedFor = sanitizeLogValue(forwardedFor);
            const logOrigin = sanitizeLogValue(requestOrigin);
            const logHost = sanitizeLogValue(requestHost);
            const logUserAgent = sanitizeLogValue(requestUserAgent);
            const logReason = sanitizeLogValue(reason?.toString());
            const closeContext = {
                cause: closeCause,
                handshake: handshakeState,
                durationMs,
                lastFrameType,
                lastFrameMethod,
                lastFrameId,
                host: logHost,
                origin: logOrigin,
                userAgent: logUserAgent,
                forwardedFor: logForwardedFor,
                remoteAddr,
                remotePort,
                localAddr,
                localPort,
                endpoint,
                ...closeMeta,
            };
            if (!client) {
                const logFn = isNoisySwiftPmHelperClose(requestUserAgent, remoteAddr)
                    ? logWsControl.debug
                    : logWsControl.warn;
                logFn(`closed before connect conn=${connId} peer=${endpoint ?? "n/a"} remote=${remoteAddr ?? "?"} fwd=${logForwardedFor || "n/a"} origin=${logOrigin || "n/a"} host=${logHost || "n/a"} ua=${logUserAgent || "n/a"} code=${code ?? "n/a"} reason=${logReason || "n/a"}`, closeContext);
            }
            if (client && (0, message_channel_js_1.isWebchatClient)(client.connect.client)) {
                logWsControl.info(`webchat disconnected code=${code} reason=${logReason || "n/a"} conn=${connId}`);
            }
            if (client?.presenceKey) {
                (0, system_presence_js_1.upsertPresence)(client.presenceKey, { reason: "disconnect" });
                (0, presence_events_js_1.broadcastPresenceSnapshot)({ broadcast, incrementPresenceVersion: health_state_js_1.incrementPresenceVersion, getHealthVersion: health_state_js_1.getHealthVersion });
            }
            const context = buildRequestContext();
            context.unsubscribeAllSessionEvents(connId);
            if (client?.connect?.role === "node") {
                const nodeId = context.nodeRegistry.unregister(connId);
                if (nodeId) {
                    (0, skills_remote_js_1.removeRemoteNodeInfo)(nodeId);
                    context.nodeUnsubscribeAll(nodeId);
                    (0, nodes_js_1.clearNodeWakeState)(nodeId);
                }
            }
            (0, ws_log_js_1.logWs)("out", "close", {
                connId,
                code,
                reason: logReason,
                durationMs,
                cause: closeCause,
                handshake: handshakeState,
                lastFrameType,
                lastFrameMethod,
                lastFrameId,
                endpoint,
            });
            close();
        });
        const handshakeTimeoutMs = (0, handshake_timeouts_js_1.getPreauthHandshakeTimeoutMsFromEnv)();
        const handshakeTimer = setTimeout(() => {
            if (!client) {
                handshakeState = "failed";
                setCloseCause("handshake-timeout", {
                    handshakeMs: Date.now() - openedAt,
                    endpoint,
                });
                logWsControl.warn(`handshake timeout conn=${connId} peer=${endpoint ?? "n/a"} remote=${remoteAddr ?? "?"}`);
                close();
            }
        }, handshakeTimeoutMs);
        (0, message_handler_js_1.attachGatewayWsMessageHandler)({
            socket,
            upgradeReq,
            connId,
            remoteAddr,
            remotePort,
            localAddr,
            localPort,
            endpoint,
            forwardedFor,
            realIp,
            requestHost,
            requestOrigin,
            requestUserAgent,
            canvasHostUrl,
            connectNonce,
            getResolvedAuth,
            getRequiredSharedGatewaySessionGeneration,
            rateLimiter,
            browserRateLimiter,
            gatewayMethods,
            events,
            extraHandlers,
            buildRequestContext,
            send,
            close,
            isClosed: () => closed,
            clearHandshakeTimer: () => clearTimeout(handshakeTimer),
            getClient: () => client,
            setClient: (next) => {
                releasePreauthBudget();
                client = next;
                clients.add(next);
            },
            setHandshakeState: (next) => {
                handshakeState = next;
            },
            setCloseCause,
            setLastFrameMeta,
            originCheckMetrics,
            logGateway,
            logHealth,
            logWsControl,
        });
    });
}
