"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleAutoCompactionStart = handleAutoCompactionStart;
exports.handleAutoCompactionEnd = handleAutoCompactionEnd;
exports.reconcileSessionStoreCompactionCountAfterSuccess = reconcileSessionStoreCompactionCountAfterSuccess;
const agent_events_js_1 = require("../infra/agent-events.js");
const hook_runner_global_js_1 = require("../plugins/hook-runner-global.js");
const usage_js_1 = require("./usage.js");
function handleAutoCompactionStart(ctx) {
    ctx.state.compactionInFlight = true;
    ctx.state.livenessState = "paused";
    ctx.ensureCompactionPromise();
    ctx.log.debug(`embedded run compaction start: runId=${ctx.params.runId}`);
    (0, agent_events_js_1.emitAgentEvent)({
        runId: ctx.params.runId,
        stream: "compaction",
        data: { phase: "start" },
    });
    void ctx.params.onAgentEvent?.({
        stream: "compaction",
        data: { phase: "start" },
    });
    // Run before_compaction plugin hook (fire-and-forget)
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    if (hookRunner?.hasHooks("before_compaction")) {
        void hookRunner
            .runBeforeCompaction({
            messageCount: ctx.params.session.messages?.length ?? 0,
            messages: ctx.params.session.messages,
            sessionFile: ctx.params.session.sessionFile,
        }, {
            sessionKey: ctx.params.sessionKey,
        })
            .catch((err) => {
            ctx.log.warn(`before_compaction hook failed: ${String(err)}`);
        });
    }
}
function handleAutoCompactionEnd(ctx, evt) {
    ctx.state.compactionInFlight = false;
    const willRetry = Boolean(evt.willRetry);
    // Increment counter whenever compaction actually produced a result,
    // regardless of willRetry.  Overflow-triggered compaction sets willRetry=true
    // (the framework retries the LLM request), but the compaction itself succeeded
    // and context was trimmed — the counter must reflect that.  (#38905)
    const hasResult = evt.result != null;
    const wasAborted = Boolean(evt.aborted);
    if (hasResult && !wasAborted) {
        ctx.incrementCompactionCount();
        const observedCompactionCount = ctx.getCompactionCount();
        void reconcileSessionStoreCompactionCountAfterSuccess({
            sessionKey: ctx.params.sessionKey,
            agentId: ctx.params.agentId,
            configStore: ctx.params.config?.session?.store,
            observedCompactionCount,
        }).catch((err) => {
            ctx.log.warn(`late compaction count reconcile failed: ${String(err)}`);
        });
    }
    if (willRetry) {
        ctx.noteCompactionRetry();
        ctx.resetForCompactionRetry();
        ctx.log.debug(`embedded run compaction retry: runId=${ctx.params.runId}`);
    }
    else {
        if (!wasAborted) {
            ctx.state.livenessState = "working";
        }
        ctx.maybeResolveCompactionWait();
        clearStaleAssistantUsageOnSessionMessages(ctx);
    }
    (0, agent_events_js_1.emitAgentEvent)({
        runId: ctx.params.runId,
        stream: "compaction",
        data: { phase: "end", willRetry, completed: hasResult && !wasAborted },
    });
    void ctx.params.onAgentEvent?.({
        stream: "compaction",
        data: { phase: "end", willRetry, completed: hasResult && !wasAborted },
    });
    // Run after_compaction plugin hook (fire-and-forget)
    if (!willRetry) {
        const hookRunnerEnd = (0, hook_runner_global_js_1.getGlobalHookRunner)();
        if (hookRunnerEnd?.hasHooks("after_compaction")) {
            void hookRunnerEnd
                .runAfterCompaction({
                messageCount: ctx.params.session.messages?.length ?? 0,
                compactedCount: ctx.getCompactionCount(),
                sessionFile: ctx.params.session.sessionFile,
            }, { sessionKey: ctx.params.sessionKey })
                .catch((err) => {
                ctx.log.warn(`after_compaction hook failed: ${String(err)}`);
            });
        }
    }
}
async function reconcileSessionStoreCompactionCountAfterSuccess(params) {
    const { reconcileSessionStoreCompactionCountAfterSuccess: reconcile } = await Promise.resolve().then(() => __importStar(require("./pi-embedded-subscribe.handlers.compaction.runtime.js")));
    return reconcile(params);
}
function clearStaleAssistantUsageOnSessionMessages(ctx) {
    const messages = ctx.params.session.messages;
    if (!Array.isArray(messages)) {
        return;
    }
    for (const message of messages) {
        if (!message || typeof message !== "object") {
            continue;
        }
        const candidate = message;
        if (candidate.role !== "assistant") {
            continue;
        }
        // pi-coding-agent expects assistant usage to exist when computing context usage.
        // Reset stale snapshots to zeros instead of deleting the field.
        candidate.usage = (0, usage_js_1.makeZeroUsageSnapshot)();
    }
}
