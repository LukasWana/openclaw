"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAssistantOutputItem = createAssistantOutputItem;
exports.createFunctionCallOutputItem = createFunctionCallOutputItem;
function createAssistantOutputItem(params) {
    return {
        type: "message",
        id: params.id,
        role: "assistant",
        content: [{ type: "output_text", text: params.text }],
        ...(params.phase ? { phase: params.phase } : {}),
        status: params.status,
    };
}
function createFunctionCallOutputItem(params) {
    return {
        type: "function_call",
        id: params.id,
        call_id: params.callId,
        name: params.name,
        arguments: params.arguments,
        status: params.status,
    };
}
