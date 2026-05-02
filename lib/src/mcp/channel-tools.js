"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getChannelMcpCapabilities = getChannelMcpCapabilities;
exports.registerChannelMcpTools = registerChannelMcpTools;
const zod_1 = require("zod");
const channel_shared_js_1 = require("./channel-shared.js");
function getChannelMcpCapabilities(claudeChannelMode) {
    if (claudeChannelMode === "off") {
        return undefined;
    }
    return {
        experimental: {
            "claude/channel": {},
            "claude/channel/permission": {},
        },
    };
}
function registerChannelMcpTools(server, bridge) {
    server.tool("conversations_list", "List OpenClaw channel-backed conversations available through session routes.", {
        limit: zod_1.z.number().int().min(1).max(500).optional(),
        search: zod_1.z.string().optional(),
        channel: zod_1.z.string().optional(),
        includeDerivedTitles: zod_1.z.boolean().optional(),
        includeLastMessage: zod_1.z.boolean().optional(),
    }, async (args) => {
        const conversations = await bridge.listConversations(args);
        return {
            ...(0, channel_shared_js_1.summarizeResult)("conversations", conversations.length),
            structuredContent: { conversations },
        };
    });
    server.tool("conversation_get", "Get one OpenClaw conversation by session key.", { session_key: zod_1.z.string().min(1) }, async ({ session_key }) => {
        const conversation = await bridge.getConversation(session_key);
        if (!conversation) {
            return {
                content: [{ type: "text", text: `conversation not found: ${session_key}` }],
                isError: true,
            };
        }
        return {
            content: [{ type: "text", text: `conversation ${conversation.sessionKey}` }],
            structuredContent: { conversation },
        };
    });
    server.tool("messages_read", "Read recent messages for one OpenClaw conversation.", {
        session_key: zod_1.z.string().min(1),
        limit: zod_1.z.number().int().min(1).max(200).optional(),
    }, async ({ session_key, limit }) => {
        const messages = await bridge.readMessages(session_key, limit ?? 20);
        return {
            ...(0, channel_shared_js_1.summarizeResult)("messages", messages.length),
            structuredContent: { messages },
        };
    });
    server.tool("attachments_fetch", "List non-text attachments for a message in one OpenClaw conversation.", {
        session_key: zod_1.z.string().min(1),
        message_id: zod_1.z.string().min(1),
        limit: zod_1.z.number().int().min(1).max(200).optional(),
    }, async ({ session_key, message_id, limit }) => {
        const messages = await bridge.readMessages(session_key, limit ?? 100);
        const message = messages.find((entry) => (0, channel_shared_js_1.resolveMessageId)(entry) === message_id);
        if (!message) {
            return {
                content: [{ type: "text", text: `message not found: ${message_id}` }],
                isError: true,
            };
        }
        const attachments = (0, channel_shared_js_1.extractAttachmentsFromMessage)(message);
        return {
            ...(0, channel_shared_js_1.summarizeResult)("attachments", attachments.length),
            structuredContent: { attachments, message },
        };
    });
    server.tool("events_poll", "Poll queued OpenClaw conversation events since a cursor.", {
        after_cursor: zod_1.z.number().int().min(0).optional(),
        session_key: zod_1.z.string().optional(),
        limit: zod_1.z.number().int().min(1).max(200).optional(),
    }, async ({ after_cursor, session_key, limit }) => {
        const { events, nextCursor } = bridge.pollEvents({ afterCursor: after_cursor ?? 0, sessionKey: (0, channel_shared_js_1.toText)(session_key) }, limit ?? 20);
        return {
            ...(0, channel_shared_js_1.summarizeResult)("events", events.length),
            structuredContent: { events, next_cursor: nextCursor },
        };
    });
    server.tool("events_wait", "Wait for the next queued OpenClaw conversation event.", {
        after_cursor: zod_1.z.number().int().min(0).optional(),
        session_key: zod_1.z.string().optional(),
        timeout_ms: zod_1.z.number().int().min(1).max(300000).optional(),
    }, async ({ after_cursor, session_key, timeout_ms }) => {
        const event = await bridge.waitForEvent({ afterCursor: after_cursor ?? 0, sessionKey: (0, channel_shared_js_1.toText)(session_key) }, timeout_ms ?? 30000);
        return {
            content: [{ type: "text", text: event ? `event ${event.cursor}` : "timeout" }],
            structuredContent: { event },
        };
    });
    server.tool("messages_send", "Send a message back through the same OpenClaw conversation route.", {
        session_key: zod_1.z.string().min(1),
        text: zod_1.z.string().min(1),
    }, async ({ session_key, text }) => {
        const result = await bridge.sendMessage({ sessionKey: session_key, text });
        return {
            content: [{ type: "text", text: "sent" }],
            structuredContent: { result },
        };
    });
    server.tool("permissions_list_open", "List open OpenClaw exec or plugin approval requests visible through the Gateway.", {}, async () => {
        const approvals = bridge.listPendingApprovals();
        return {
            ...(0, channel_shared_js_1.summarizeResult)("approvals", approvals.length),
            structuredContent: { approvals },
        };
    });
    server.tool("permissions_respond", "Allow or deny one pending OpenClaw exec or plugin approval request.", {
        kind: zod_1.z.enum(["exec", "plugin"]),
        id: zod_1.z.string().min(1),
        decision: zod_1.z.enum(["allow-once", "allow-always", "deny"]),
    }, async ({ kind, id, decision }) => {
        const result = await bridge.respondToApproval({ kind, id, decision });
        return {
            content: [{ type: "text", text: "approval resolved" }],
            structuredContent: { result },
        };
    });
}
