"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = contextPruningExtension;
const pruner_js_1 = require("./pruner.js");
const runtime_js_1 = require("./runtime.js");
function contextPruningExtension(api) {
    api.on("context", (event, ctx) => {
        const runtime = (0, runtime_js_1.getContextPruningRuntime)(ctx.sessionManager);
        if (!runtime) {
            return undefined;
        }
        if (runtime.settings.mode === "cache-ttl") {
            const ttlMs = runtime.settings.ttlMs;
            const lastTouch = runtime.lastCacheTouchAt ?? null;
            if (!lastTouch || ttlMs <= 0) {
                return undefined;
            }
            if (ttlMs > 0 && Date.now() - lastTouch < ttlMs) {
                return undefined;
            }
        }
        const next = (0, pruner_js_1.pruneContextMessages)({
            messages: event.messages,
            settings: runtime.settings,
            ctx,
            isToolPrunable: runtime.isToolPrunable,
            contextWindowTokensOverride: runtime.contextWindowTokens ?? undefined,
            dropThinkingBlocksForEstimate: runtime.dropThinkingBlocks,
        });
        if (next === event.messages) {
            return undefined;
        }
        if (runtime.settings.mode === "cache-ttl") {
            runtime.lastCacheTouchAt = Date.now();
        }
        return { messages: next };
    });
}
