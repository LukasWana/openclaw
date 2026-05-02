"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildEmbeddedAttemptToolRunContext = buildEmbeddedAttemptToolRunContext;
function buildEmbeddedAttemptToolRunContext(params) {
    return {
        trigger: params.trigger,
        memoryFlushWritePath: params.memoryFlushWritePath,
    };
}
