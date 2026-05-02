"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createConversationBindingRecord = createConversationBindingRecord;
exports.getConversationBindingCapabilities = getConversationBindingCapabilities;
exports.listSessionBindingRecords = listSessionBindingRecords;
exports.resolveConversationBindingRecord = resolveConversationBindingRecord;
exports.touchConversationBindingRecord = touchConversationBindingRecord;
exports.unbindConversationBindingRecord = unbindConversationBindingRecord;
const session_binding_service_js_1 = require("../infra/outbound/session-binding-service.js");
// Shared binding record helpers used by both configured bindings and
// runtime-created plugin conversation bindings.
async function createConversationBindingRecord(input) {
    return await (0, session_binding_service_js_1.getSessionBindingService)().bind(input);
}
function getConversationBindingCapabilities(params) {
    return (0, session_binding_service_js_1.getSessionBindingService)().getCapabilities(params);
}
function listSessionBindingRecords(targetSessionKey) {
    return (0, session_binding_service_js_1.getSessionBindingService)().listBySession(targetSessionKey);
}
function resolveConversationBindingRecord(conversation) {
    return (0, session_binding_service_js_1.getSessionBindingService)().resolveByConversation(conversation);
}
function touchConversationBindingRecord(bindingId, at) {
    const service = (0, session_binding_service_js_1.getSessionBindingService)();
    if (typeof at === "number") {
        service.touch(bindingId, at);
        return;
    }
    service.touch(bindingId);
}
async function unbindConversationBindingRecord(input) {
    return await (0, session_binding_service_js_1.getSessionBindingService)().unbind(input);
}
