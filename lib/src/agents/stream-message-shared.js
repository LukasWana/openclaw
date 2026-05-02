"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildZeroUsage = buildZeroUsage;
exports.buildUsageWithNoCost = buildUsageWithNoCost;
exports.buildAssistantMessage = buildAssistantMessage;
exports.buildAssistantMessageWithZeroUsage = buildAssistantMessageWithZeroUsage;
exports.buildStreamErrorAssistantMessage = buildStreamErrorAssistantMessage;
function buildZeroUsage() {
    return {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 0,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    };
}
function buildUsageWithNoCost(params) {
    const input = params.input ?? 0;
    const output = params.output ?? 0;
    const cacheRead = params.cacheRead ?? 0;
    const cacheWrite = params.cacheWrite ?? 0;
    return {
        input,
        output,
        cacheRead,
        cacheWrite,
        totalTokens: params.totalTokens ?? input + output,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    };
}
function buildAssistantMessage(params) {
    return {
        role: "assistant",
        content: params.content,
        stopReason: params.stopReason,
        api: params.model.api,
        provider: params.model.provider,
        model: params.model.id,
        usage: params.usage,
        timestamp: params.timestamp ?? Date.now(),
    };
}
function buildAssistantMessageWithZeroUsage(params) {
    return buildAssistantMessage({
        model: params.model,
        content: params.content,
        stopReason: params.stopReason,
        usage: buildZeroUsage(),
        timestamp: params.timestamp,
    });
}
function buildStreamErrorAssistantMessage(params) {
    return {
        ...buildAssistantMessageWithZeroUsage({
            model: params.model,
            content: [],
            stopReason: "error",
            timestamp: params.timestamp,
        }),
        stopReason: "error",
        errorMessage: params.errorMessage,
    };
}
