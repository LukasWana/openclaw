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
exports.delegateCompactionToRuntime = delegateCompactionToRuntime;
exports.buildMemorySystemPromptAddition = buildMemorySystemPromptAddition;
const prompt_cache_stability_js_1 = require("../agents/prompt-cache-stability.js");
const memory_state_js_1 = require("../plugins/memory-state.js");
let compactRuntimePromise = null;
function loadCompactRuntime() {
    // Use a literal specifier so the bundler rewrites the runtime chunk path
    // instead of resolving a source-tree path at runtime.
    compactRuntimePromise ?? (compactRuntimePromise = Promise.resolve().then(() => __importStar(require("../agents/pi-embedded-runner/compact.runtime.js"))));
    return compactRuntimePromise;
}
/**
 * Delegate a context-engine compaction request to OpenClaw's built-in runtime compaction path.
 *
 * This is the same bridge used by the legacy context engine. Third-party
 * engines can call it from their own `compact()` implementations when they do
 * not own the compaction algorithm but still need `/compact` and overflow
 * recovery to use the stock runtime behavior.
 *
 * Note: `compactionTarget` is part of the public `compact()` contract, but the
 * built-in runtime compaction path does not expose that knob. This helper
 * ignores it to preserve legacy behavior; engines that need target-specific
 * compaction should implement their own `compact()` algorithm.
 */
async function delegateCompactionToRuntime(params) {
    // Load through the dedicated runtime boundary without introducing another
    // source-level static edge into the embedded runner graph.
    const { compactEmbeddedPiSessionDirect } = await loadCompactRuntime();
    // runtimeContext carries the full CompactEmbeddedPiSessionParams fields set
    // by runtime callers. We spread them and override the fields that come from
    // the public ContextEngine compact() signature directly.
    const runtimeContext = (params.runtimeContext ?? {});
    const currentTokenCount = params.currentTokenCount ??
        (typeof runtimeContext.currentTokenCount === "number" &&
            Number.isFinite(runtimeContext.currentTokenCount) &&
            runtimeContext.currentTokenCount > 0
            ? Math.floor(runtimeContext.currentTokenCount)
            : undefined);
    const result = await compactEmbeddedPiSessionDirect({
        ...runtimeContext,
        sessionId: params.sessionId,
        sessionFile: params.sessionFile,
        tokenBudget: params.tokenBudget,
        ...(currentTokenCount !== undefined ? { currentTokenCount } : {}),
        force: params.force,
        customInstructions: params.customInstructions,
        workspaceDir: typeof runtimeContext.workspaceDir === "string" ? runtimeContext.workspaceDir : process.cwd(),
    });
    return {
        ok: result.ok,
        compacted: result.compacted,
        reason: result.reason,
        result: result.result
            ? {
                summary: result.result.summary,
                firstKeptEntryId: result.result.firstKeptEntryId,
                tokensBefore: result.result.tokensBefore,
                tokensAfter: result.result.tokensAfter,
                details: result.result.details,
            }
            : undefined,
    };
}
/**
 * Build a context-engine-ready systemPromptAddition from the active memory
 * plugin prompt path. This lets non-legacy engines explicitly opt into the
 * same memory/wiki guidance that the legacy engine gets via system prompt
 * assembly, without reimplementing memory prompt formatting.
 */
function buildMemorySystemPromptAddition(params) {
    const lines = (0, memory_state_js_1.buildMemoryPromptSection)({
        availableTools: params.availableTools,
        citationsMode: params.citationsMode,
    });
    if (lines.length === 0) {
        return undefined;
    }
    const normalized = (0, prompt_cache_stability_js_1.normalizeStructuredPromptSection)(lines.join("\n"));
    return normalized || undefined;
}
