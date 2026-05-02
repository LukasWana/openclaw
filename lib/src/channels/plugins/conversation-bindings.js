"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createChannelConversationBindingManager = createChannelConversationBindingManager;
exports.setChannelConversationBindingIdleTimeoutBySessionKey = setChannelConversationBindingIdleTimeoutBySessionKey;
exports.setChannelConversationBindingMaxAgeBySessionKey = setChannelConversationBindingMaxAgeBySessionKey;
const registry_js_1 = require("./registry.js");
async function createChannelConversationBindingManager(params) {
    const createManager = (0, registry_js_1.getChannelPlugin)(params.channelId)?.conversationBindings?.createManager;
    if (!createManager) {
        return null;
    }
    return await createManager({
        cfg: params.cfg,
        accountId: params.accountId,
    });
}
function setChannelConversationBindingIdleTimeoutBySessionKey(params) {
    const setIdleTimeoutBySessionKey = (0, registry_js_1.getChannelPlugin)(params.channelId)?.conversationBindings
        ?.setIdleTimeoutBySessionKey;
    if (!setIdleTimeoutBySessionKey) {
        return [];
    }
    return setIdleTimeoutBySessionKey({
        targetSessionKey: params.targetSessionKey,
        accountId: params.accountId,
        idleTimeoutMs: params.idleTimeoutMs,
    });
}
function setChannelConversationBindingMaxAgeBySessionKey(params) {
    const setMaxAgeBySessionKey = (0, registry_js_1.getChannelPlugin)(params.channelId)?.conversationBindings
        ?.setMaxAgeBySessionKey;
    if (!setMaxAgeBySessionKey) {
        return [];
    }
    return setMaxAgeBySessionKey({
        targetSessionKey: params.targetSessionKey,
        accountId: params.accountId,
        maxAgeMs: params.maxAgeMs,
    });
}
