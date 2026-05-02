"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OpenClawChannelBridge = void 0;
const node_crypto_1 = require("node:crypto");
const client_bootstrap_js_1 = require("../gateway/client-bootstrap.js");
const client_js_1 = require("../gateway/client.js");
const method_scopes_js_1 = require("../gateway/method-scopes.js");
const client_info_js_1 = require("../gateway/protocol/client-info.js");
const chat_message_content_js_1 = require("../shared/chat-message-content.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const version_js_1 = require("../version.js");
const channel_shared_js_1 = require("./channel-shared.js");
const CLAUDE_PERMISSION_REPLY_RE = /^(yes|no)\s+([a-km-z]{5})$/i;
const QUEUE_LIMIT = 1000;
class OpenClawChannelBridge {
    constructor(cfg, params) {
        this.cfg = cfg;
        this.params = params;
        this.gateway = null;
        this.queue = [];
        this.pendingWaiters = new Set();
        this.pendingClaudePermissions = new Map();
        this.pendingApprovals = new Map();
        this.server = null;
        this.cursor = 0;
        this.closed = false;
        this.ready = false;
        this.started = false;
        this.readySettled = false;
        this.verbose = params.verbose;
        this.claudeChannelMode = params.claudeChannelMode;
        this.readyPromise = new Promise((resolve, reject) => {
            this.resolveReady = resolve;
            this.rejectReady = reject;
        });
    }
    setServer(server) {
        this.server = server;
    }
    async start() {
        if (this.started) {
            await this.readyPromise;
            return;
        }
        this.started = true;
        const bootstrap = await (0, client_bootstrap_js_1.resolveGatewayClientBootstrap)({
            config: this.cfg,
            gatewayUrl: this.params.gatewayUrl,
            explicitAuth: {
                token: this.params.gatewayToken,
                password: this.params.gatewayPassword,
            },
            env: process.env,
        });
        if (this.closed) {
            this.resolveReadyOnce();
            return;
        }
        this.gateway = new client_js_1.GatewayClient({
            url: bootstrap.url,
            token: bootstrap.auth.token,
            password: bootstrap.auth.password,
            clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.CLI,
            clientDisplayName: "OpenClaw MCP",
            clientVersion: version_js_1.VERSION,
            mode: client_info_js_1.GATEWAY_CLIENT_MODES.CLI,
            scopes: [method_scopes_js_1.READ_SCOPE, method_scopes_js_1.WRITE_SCOPE, method_scopes_js_1.APPROVALS_SCOPE],
            onEvent: (event) => {
                void this.handleGatewayEvent(event);
            },
            onHelloOk: () => {
                void this.handleHelloOk();
            },
            onConnectError: (error) => {
                this.rejectReadyOnce(error instanceof Error ? error : new Error(String(error)));
            },
            onClose: (code, reason) => {
                if (!this.ready && !this.closed) {
                    this.rejectReadyOnce(new Error(`gateway closed before ready (${code}): ${reason}`));
                }
            },
        });
        this.gateway.start();
        await this.readyPromise;
    }
    async waitUntilReady() {
        await this.readyPromise;
    }
    async close() {
        if (this.closed) {
            return;
        }
        this.closed = true;
        this.resolveReadyOnce();
        for (const waiter of this.pendingWaiters) {
            if (waiter.timeout) {
                clearTimeout(waiter.timeout);
            }
            waiter.resolve(null);
        }
        this.pendingWaiters.clear();
        const gateway = this.gateway;
        this.gateway = null;
        await gateway?.stopAndWait().catch(() => undefined);
    }
    async listConversations(params) {
        await this.waitUntilReady();
        const response = await this.requestGateway("sessions.list", {
            limit: params?.limit ?? 50,
            search: params?.search,
            includeDerivedTitles: params?.includeDerivedTitles ?? true,
            includeLastMessage: params?.includeLastMessage ?? true,
        });
        const requestedChannel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params?.channel);
        return (response.sessions ?? [])
            .map(channel_shared_js_1.toConversation)
            .filter((conversation) => Boolean(conversation))
            .filter((conversation) => requestedChannel
            ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(conversation.channel) === requestedChannel
            : true);
    }
    async getConversation(sessionKey) {
        const normalizedSessionKey = sessionKey.trim();
        if (!normalizedSessionKey) {
            return null;
        }
        const conversations = await this.listConversations({ limit: 500, includeLastMessage: true });
        return (conversations.find((conversation) => conversation.sessionKey === normalizedSessionKey) ?? null);
    }
    async readMessages(sessionKey, limit = 20) {
        await this.waitUntilReady();
        const response = await this.requestGateway("chat.history", {
            sessionKey,
            limit,
        });
        return response.messages ?? [];
    }
    async sendMessage(params) {
        const conversation = await this.getConversation(params.sessionKey);
        if (!conversation) {
            throw new Error(`Conversation not found for session ${params.sessionKey}`);
        }
        return await this.requestGateway("send", {
            to: conversation.to,
            channel: conversation.channel,
            accountId: conversation.accountId,
            threadId: conversation.threadId == null ? undefined : String(conversation.threadId),
            message: params.text,
            sessionKey: conversation.sessionKey,
            idempotencyKey: (0, node_crypto_1.randomUUID)(),
        });
    }
    listPendingApprovals() {
        return [...this.pendingApprovals.values()].toSorted((a, b) => {
            return (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0);
        });
    }
    async respondToApproval(params) {
        if (params.kind === "exec") {
            return await this.requestGateway("exec.approval.resolve", {
                id: params.id,
                decision: params.decision,
            });
        }
        return await this.requestGateway("plugin.approval.resolve", {
            id: params.id,
            decision: params.decision,
        });
    }
    pollEvents(filter, limit = 20) {
        const events = this.queue.filter((event) => (0, channel_shared_js_1.matchEventFilter)(event, filter)).slice(0, limit);
        const nextCursor = events.at(-1)?.cursor ?? filter.afterCursor;
        return { events, nextCursor };
    }
    async waitForEvent(filter, timeoutMs = 30000) {
        const existing = this.queue.find((event) => (0, channel_shared_js_1.matchEventFilter)(event, filter));
        if (existing) {
            return existing;
        }
        return await new Promise((resolve) => {
            const waiter = {
                filter,
                resolve: (value) => {
                    this.pendingWaiters.delete(waiter);
                    resolve(value);
                },
                timeout: null,
            };
            if (timeoutMs > 0) {
                waiter.timeout = setTimeout(() => {
                    waiter.resolve(null);
                }, timeoutMs);
            }
            this.pendingWaiters.add(waiter);
        });
    }
    async handleClaudePermissionRequest(params) {
        this.pendingClaudePermissions.set(params.requestId, {
            toolName: params.toolName,
            description: params.description,
            inputPreview: params.inputPreview,
        });
        this.enqueue({
            cursor: this.nextCursor(),
            type: "claude_permission_request",
            requestId: params.requestId,
            toolName: params.toolName,
            description: params.description,
            inputPreview: params.inputPreview,
        });
        if (this.verbose) {
            process.stderr.write(`openclaw mcp: pending Claude permission ${params.requestId}\n`);
        }
    }
    async requestGateway(method, params) {
        if (!this.gateway) {
            throw new Error("Gateway client is not ready");
        }
        return await this.gateway.request(method, params);
    }
    async sendNotification(notification) {
        if (!this.server || this.closed) {
            return;
        }
        try {
            await this.server.server.notification(notification);
        }
        catch (error) {
            if (this.verbose && !this.closed) {
                process.stderr.write(`openclaw mcp: notification ${notification.method} failed: ${String(error)}\n`);
            }
        }
    }
    async handleHelloOk() {
        try {
            await this.requestGateway("sessions.subscribe", {});
            this.ready = true;
            this.resolveReadyOnce();
        }
        catch (error) {
            this.rejectReadyOnce(error instanceof Error ? error : new Error(String(error)));
        }
    }
    resolveReadyOnce() {
        if (this.readySettled) {
            return;
        }
        this.readySettled = true;
        this.resolveReady();
    }
    rejectReadyOnce(error) {
        if (this.readySettled) {
            return;
        }
        this.readySettled = true;
        this.rejectReady(error);
    }
    nextCursor() {
        this.cursor += 1;
        return this.cursor;
    }
    enqueue(event) {
        this.queue.push(event);
        while (this.queue.length > QUEUE_LIMIT) {
            this.queue.shift();
        }
        for (const waiter of this.pendingWaiters) {
            if (!(0, channel_shared_js_1.matchEventFilter)(event, waiter.filter)) {
                continue;
            }
            if (waiter.timeout) {
                clearTimeout(waiter.timeout);
            }
            waiter.resolve(event);
        }
    }
    trackApproval(kind, payload) {
        const id = (0, channel_shared_js_1.normalizeApprovalId)(payload.id);
        if (!id) {
            return;
        }
        this.pendingApprovals.set(id, {
            kind,
            id,
            request: payload.request && typeof payload.request === "object"
                ? payload.request
                : undefined,
            createdAtMs: typeof payload.createdAtMs === "number" ? payload.createdAtMs : undefined,
            expiresAtMs: typeof payload.expiresAtMs === "number" ? payload.expiresAtMs : undefined,
        });
    }
    resolveTrackedApproval(payload) {
        const id = (0, channel_shared_js_1.normalizeApprovalId)(payload.id);
        if (id) {
            this.pendingApprovals.delete(id);
        }
    }
    async handleGatewayEvent(event) {
        switch (event.event) {
            case "session.message":
                await this.handleSessionMessageEvent(event.payload);
                return;
            case "exec.approval.requested": {
                const raw = (event.payload ?? {});
                this.trackApproval("exec", raw);
                this.enqueue({
                    cursor: this.nextCursor(),
                    type: "exec_approval_requested",
                    raw,
                });
                return;
            }
            case "exec.approval.resolved": {
                const raw = (event.payload ?? {});
                this.resolveTrackedApproval(raw);
                this.enqueue({
                    cursor: this.nextCursor(),
                    type: "exec_approval_resolved",
                    raw,
                });
                return;
            }
            case "plugin.approval.requested": {
                const raw = (event.payload ?? {});
                this.trackApproval("plugin", raw);
                this.enqueue({
                    cursor: this.nextCursor(),
                    type: "plugin_approval_requested",
                    raw,
                });
                return;
            }
            case "plugin.approval.resolved": {
                const raw = (event.payload ?? {});
                this.resolveTrackedApproval(raw);
                this.enqueue({
                    cursor: this.nextCursor(),
                    type: "plugin_approval_resolved",
                    raw,
                });
            }
        }
    }
    async handleSessionMessageEvent(payload) {
        const sessionKey = (0, channel_shared_js_1.toText)(payload.sessionKey);
        if (!sessionKey) {
            return;
        }
        const conversation = (0, channel_shared_js_1.toConversation)({
            key: sessionKey,
            lastChannel: (0, channel_shared_js_1.toText)(payload.lastChannel),
            lastTo: (0, channel_shared_js_1.toText)(payload.lastTo),
            lastAccountId: (0, channel_shared_js_1.toText)(payload.lastAccountId),
            lastThreadId: payload.lastThreadId,
        }) ?? undefined;
        const role = (0, channel_shared_js_1.toText)(payload.message?.role);
        const text = (0, chat_message_content_js_1.extractFirstTextBlock)(payload.message);
        const permissionMatch = text ? CLAUDE_PERMISSION_REPLY_RE.exec(text) : null;
        if (permissionMatch) {
            const requestId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(permissionMatch[2]);
            if (requestId && this.pendingClaudePermissions.has(requestId)) {
                this.pendingClaudePermissions.delete(requestId);
                await this.sendNotification({
                    method: "notifications/claude/channel/permission",
                    params: {
                        request_id: requestId,
                        behavior: (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(permissionMatch[1]).startsWith("y")
                            ? "allow"
                            : "deny",
                    },
                });
                return;
            }
        }
        this.enqueue({
            cursor: this.nextCursor(),
            type: "message",
            sessionKey,
            conversation,
            messageId: (0, channel_shared_js_1.toText)(payload.messageId),
            messageSeq: typeof payload.messageSeq === "number" ? payload.messageSeq : undefined,
            role,
            text,
            raw: payload,
        });
        if (!this.shouldEmitClaudeChannel(role, conversation)) {
            return;
        }
        await this.sendNotification({
            method: "notifications/claude/channel",
            params: {
                content: text ?? "[non-text message]",
                meta: {
                    session_key: sessionKey,
                    channel: conversation?.channel ?? "",
                    to: conversation?.to ?? "",
                    account_id: conversation?.accountId ?? "",
                    thread_id: conversation?.threadId == null ? "" : String(conversation.threadId),
                    message_id: (0, channel_shared_js_1.toText)(payload.messageId) ?? "",
                },
            },
        });
    }
    shouldEmitClaudeChannel(role, conversation) {
        if (this.claudeChannelMode === "off") {
            return false;
        }
        if (role !== "user") {
            return false;
        }
        return Boolean(conversation);
    }
}
exports.OpenClawChannelBridge = OpenClawChannelBridge;
