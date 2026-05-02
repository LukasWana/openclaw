"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setReplyPayloadMetadata = setReplyPayloadMetadata;
exports.getReplyPayloadMetadata = getReplyPayloadMetadata;
const replyPayloadMetadata = new WeakMap();
function setReplyPayloadMetadata(payload, metadata) {
    const previous = replyPayloadMetadata.get(payload);
    replyPayloadMetadata.set(payload, { ...previous, ...metadata });
    return payload;
}
function getReplyPayloadMetadata(payload) {
    return replyPayloadMetadata.get(payload);
}
