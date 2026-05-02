"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCronDeliveryPlan = resolveCronDeliveryPlan;
exports.resolveFailureDestination = resolveFailureDestination;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeChannel(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (!trimmed) {
        return undefined;
    }
    return trimmed;
}
function resolveCronDeliveryPlan(job) {
    const delivery = job.delivery;
    const hasDelivery = delivery && typeof delivery === "object";
    const rawMode = hasDelivery ? delivery.mode : undefined;
    const normalizedMode = typeof rawMode === "string" ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawMode) : rawMode;
    const mode = normalizedMode === "announce"
        ? "announce"
        : normalizedMode === "webhook"
            ? "webhook"
            : normalizedMode === "none"
                ? "none"
                : normalizedMode === "deliver"
                    ? "announce"
                    : undefined;
    const deliveryChannel = normalizeChannel(delivery?.channel);
    const deliveryTo = (0, string_coerce_js_1.normalizeOptionalString)(delivery?.to);
    const deliveryThreadId = (0, string_coerce_js_1.normalizeOptionalThreadValue)(delivery?.threadId);
    const channel = deliveryChannel ?? "last";
    const to = deliveryTo;
    const deliveryAccountId = (0, string_coerce_js_1.normalizeOptionalString)(delivery?.accountId);
    if (hasDelivery) {
        const resolvedMode = mode ?? "announce";
        return {
            mode: resolvedMode,
            channel: resolvedMode === "announce" ? channel : undefined,
            to,
            threadId: resolvedMode === "announce" ? deliveryThreadId : undefined,
            accountId: deliveryAccountId,
            source: "delivery",
            requested: resolvedMode === "announce",
        };
    }
    const isIsolatedAgentTurn = job.payload.kind === "agentTurn" &&
        (job.sessionTarget === "isolated" ||
            job.sessionTarget === "current" ||
            job.sessionTarget.startsWith("session:"));
    const resolvedMode = isIsolatedAgentTurn ? "announce" : "none";
    return {
        mode: resolvedMode,
        channel: resolvedMode === "announce" ? "last" : undefined,
        to: undefined,
        threadId: undefined,
        source: "delivery",
        requested: resolvedMode === "announce",
    };
}
function normalizeFailureMode(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (trimmed === "announce" || trimmed === "webhook") {
        return trimmed;
    }
    return undefined;
}
function resolveFailureDestination(job, globalConfig) {
    const delivery = job.delivery;
    const jobFailureDest = delivery?.failureDestination;
    const hasJobFailureDest = jobFailureDest && typeof jobFailureDest === "object";
    let channel;
    let to;
    let accountId;
    let mode;
    if (globalConfig) {
        channel = normalizeChannel(globalConfig.channel);
        to = (0, string_coerce_js_1.normalizeOptionalString)(globalConfig.to);
        accountId = (0, string_coerce_js_1.normalizeOptionalString)(globalConfig.accountId);
        mode = normalizeFailureMode(globalConfig.mode);
    }
    if (hasJobFailureDest) {
        const jobChannel = normalizeChannel(jobFailureDest.channel);
        const jobTo = (0, string_coerce_js_1.normalizeOptionalString)(jobFailureDest.to);
        const jobAccountId = (0, string_coerce_js_1.normalizeOptionalString)(jobFailureDest.accountId);
        const jobMode = normalizeFailureMode(jobFailureDest.mode);
        const hasJobChannelField = "channel" in jobFailureDest;
        const hasJobToField = "to" in jobFailureDest;
        const hasJobAccountIdField = "accountId" in jobFailureDest;
        const jobToExplicitValue = hasJobToField && jobTo !== undefined;
        if (hasJobChannelField) {
            channel = jobChannel;
        }
        if (hasJobToField) {
            to = jobTo;
        }
        if (hasJobAccountIdField) {
            accountId = jobAccountId;
        }
        if (jobMode !== undefined) {
            const globalMode = globalConfig?.mode ?? "announce";
            if (!jobToExplicitValue && globalMode !== jobMode) {
                to = undefined;
            }
            mode = jobMode;
        }
    }
    if (!channel && !to && !accountId && !mode) {
        return null;
    }
    const resolvedMode = mode ?? "announce";
    if (resolvedMode === "webhook" && !to) {
        return null;
    }
    const result = {
        mode: resolvedMode,
        channel: resolvedMode === "announce" ? (channel ?? "last") : undefined,
        to,
        accountId,
    };
    if (delivery && isSameDeliveryTarget(delivery, result)) {
        return null;
    }
    return result;
}
function isSameDeliveryTarget(delivery, failurePlan) {
    const primaryMode = delivery.mode ?? "announce";
    if (primaryMode === "none") {
        return false;
    }
    const primaryChannel = delivery.channel;
    const primaryTo = delivery.to;
    const primaryAccountId = delivery.accountId;
    if (failurePlan.mode === "webhook") {
        return primaryMode === "webhook" && primaryTo === failurePlan.to;
    }
    const primaryChannelNormalized = primaryChannel ?? "last";
    const failureChannelNormalized = failurePlan.channel ?? "last";
    return (failureChannelNormalized === primaryChannelNormalized &&
        failurePlan.to === primaryTo &&
        failurePlan.accountId === primaryAccountId);
}
