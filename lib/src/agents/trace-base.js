"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildAgentTraceBase = buildAgentTraceBase;
function buildAgentTraceBase(params) {
    return {
        runId: params.runId,
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        provider: params.provider,
        modelId: params.modelId,
        modelApi: params.modelApi,
        workspaceDir: params.workspaceDir,
    };
}
