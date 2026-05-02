"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGatewayNodeSessionRuntime = createGatewayNodeSessionRuntime;
const node_registry_js_1 = require("./node-registry.js");
const server_chat_js_1 = require("./server-chat.js");
const nodes_helpers_js_1 = require("./server-methods/nodes.helpers.js");
const server_mobile_nodes_js_1 = require("./server-mobile-nodes.js");
const server_node_subscriptions_js_1 = require("./server-node-subscriptions.js");
function createGatewayNodeSessionRuntime(params) {
    const nodeRegistry = new node_registry_js_1.NodeRegistry();
    const nodePresenceTimers = new Map();
    const nodeSubscriptions = (0, server_node_subscriptions_js_1.createNodeSubscriptionManager)();
    const sessionEventSubscribers = (0, server_chat_js_1.createSessionEventSubscriberRegistry)();
    const sessionMessageSubscribers = (0, server_chat_js_1.createSessionMessageSubscriberRegistry)();
    const nodeSendEvent = (opts) => {
        const payload = (0, nodes_helpers_js_1.safeParseJson)(opts.payloadJSON ?? null);
        nodeRegistry.sendEvent(opts.nodeId, opts.event, payload);
    };
    const nodeSendToSession = (sessionKey, event, payload) => nodeSubscriptions.sendToSession(sessionKey, event, payload, nodeSendEvent);
    const nodeSendToAllSubscribed = (event, payload) => nodeSubscriptions.sendToAllSubscribed(event, payload, nodeSendEvent);
    const broadcastVoiceWakeChanged = (triggers) => {
        params.broadcast("voicewake.changed", { triggers }, { dropIfSlow: true });
    };
    const hasMobileNodeConnected = () => (0, server_mobile_nodes_js_1.hasConnectedMobileNode)(nodeRegistry);
    return {
        nodeRegistry,
        nodePresenceTimers,
        sessionEventSubscribers,
        sessionMessageSubscribers,
        nodeSendToSession,
        nodeSendToAllSubscribed,
        nodeSubscribe: nodeSubscriptions.subscribe,
        nodeUnsubscribe: nodeSubscriptions.unsubscribe,
        nodeUnsubscribeAll: nodeSubscriptions.unsubscribeAll,
        broadcastVoiceWakeChanged,
        hasMobileNodeConnected,
    };
}
