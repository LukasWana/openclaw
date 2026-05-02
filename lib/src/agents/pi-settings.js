"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PI_COMPACTION_RESERVE_TOKENS_FLOOR = void 0;
exports.ensurePiCompactionReserveTokens = ensurePiCompactionReserveTokens;
exports.resolveCompactionReserveTokensFloor = resolveCompactionReserveTokensFloor;
exports.applyPiCompactionSettingsFromConfig = applyPiCompactionSettingsFromConfig;
exports.shouldDisablePiAutoCompaction = shouldDisablePiAutoCompaction;
exports.applyPiAutoCompactionGuard = applyPiAutoCompactionGuard;
const pi_compaction_constants_js_1 = require("./pi-compaction-constants.js");
exports.DEFAULT_PI_COMPACTION_RESERVE_TOKENS_FLOOR = 20000;
/**
 * Ensures the compaction reserve tokens are at least the specified minimum.
 * Note: This function is not context-aware and uses an uncapped floor.
 * If called for small-context models without threading `contextTokenBudget`,
 * it may re-introduce context overflow issues.
 */
function ensurePiCompactionReserveTokens(params) {
    const minReserveTokens = params.minReserveTokens ?? exports.DEFAULT_PI_COMPACTION_RESERVE_TOKENS_FLOOR;
    const current = params.settingsManager.getCompactionReserveTokens();
    if (current >= minReserveTokens) {
        return { didOverride: false, reserveTokens: current };
    }
    params.settingsManager.applyOverrides({
        compaction: { reserveTokens: minReserveTokens },
    });
    return { didOverride: true, reserveTokens: minReserveTokens };
}
function resolveCompactionReserveTokensFloor(cfg) {
    const raw = cfg?.agents?.defaults?.compaction?.reserveTokensFloor;
    if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
        return Math.floor(raw);
    }
    return exports.DEFAULT_PI_COMPACTION_RESERVE_TOKENS_FLOOR;
}
function toNonNegativeInt(value) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        return undefined;
    }
    return Math.floor(value);
}
function toPositiveInt(value) {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
        return undefined;
    }
    return Math.floor(value);
}
function applyPiCompactionSettingsFromConfig(params) {
    const currentReserveTokens = params.settingsManager.getCompactionReserveTokens();
    const currentKeepRecentTokens = params.settingsManager.getCompactionKeepRecentTokens();
    const compactionCfg = params.cfg?.agents?.defaults?.compaction;
    const configuredReserveTokens = toNonNegativeInt(compactionCfg?.reserveTokens);
    const configuredKeepRecentTokens = toPositiveInt(compactionCfg?.keepRecentTokens);
    let reserveTokensFloor = resolveCompactionReserveTokensFloor(params.cfg);
    // Cap the floor to a safe fraction of the context window so that
    // small-context models (e.g. Ollama with 16 K tokens) are not starved of
    // prompt budget.  Without this cap the default floor of 20 000 can exceed
    // the entire context window, causing every prompt to be classified as an
    // overflow and triggering an infinite compaction loop.
    const ctxBudget = params.contextTokenBudget;
    if (typeof ctxBudget === "number" && Number.isFinite(ctxBudget) && ctxBudget > 0) {
        const minPromptBudget = Math.min(pi_compaction_constants_js_1.MIN_PROMPT_BUDGET_TOKENS, Math.max(1, Math.floor(ctxBudget * pi_compaction_constants_js_1.MIN_PROMPT_BUDGET_RATIO)));
        const maxReserve = Math.max(0, ctxBudget - minPromptBudget);
        reserveTokensFloor = Math.min(reserveTokensFloor, maxReserve);
    }
    const targetReserveTokens = Math.max(configuredReserveTokens ?? currentReserveTokens, reserveTokensFloor);
    const targetKeepRecentTokens = configuredKeepRecentTokens ?? currentKeepRecentTokens;
    const overrides = {};
    if (targetReserveTokens !== currentReserveTokens) {
        overrides.reserveTokens = targetReserveTokens;
    }
    if (targetKeepRecentTokens !== currentKeepRecentTokens) {
        overrides.keepRecentTokens = targetKeepRecentTokens;
    }
    const didOverride = Object.keys(overrides).length > 0;
    if (didOverride) {
        params.settingsManager.applyOverrides({ compaction: overrides });
    }
    return {
        didOverride,
        compaction: {
            reserveTokens: targetReserveTokens,
            keepRecentTokens: targetKeepRecentTokens,
        },
    };
}
/** Decide whether Pi's internal auto-compaction should be disabled for this run. */
function shouldDisablePiAutoCompaction(params) {
    return params.contextEngineInfo?.ownsCompaction === true;
}
/** Disable Pi auto-compaction via settings when a context engine owns compaction. */
function applyPiAutoCompactionGuard(params) {
    const disable = shouldDisablePiAutoCompaction({
        contextEngineInfo: params.contextEngineInfo,
    });
    const hasMethod = typeof params.settingsManager.setCompactionEnabled === "function";
    if (!disable || !hasMethod) {
        return { supported: hasMethod, disabled: false };
    }
    params.settingsManager.setCompactionEnabled(false);
    return { supported: true, disabled: true };
}
