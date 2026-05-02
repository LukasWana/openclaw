"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAssistantStreamDeltaText = resolveAssistantStreamDeltaText;
function resolveAssistantStreamDeltaText(evt) {
    const delta = evt.data.delta;
    const text = evt.data.text;
    return typeof delta === "string" ? delta : typeof text === "string" ? text : "";
}
