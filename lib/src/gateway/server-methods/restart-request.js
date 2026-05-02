"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseRestartRequestParams = parseRestartRequestParams;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function parseRestartDeliveryContext(params) {
    const raw = params.deliveryContext;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return { deliveryContext: undefined, threadId: undefined };
    }
    const context = raw;
    const deliveryContext = {
        channel: (0, string_coerce_js_1.normalizeOptionalString)(context.channel),
        to: (0, string_coerce_js_1.normalizeOptionalString)(context.to),
        accountId: (0, string_coerce_js_1.normalizeOptionalString)(context.accountId),
    };
    const normalizedContext = deliveryContext.channel || deliveryContext.to || deliveryContext.accountId
        ? deliveryContext
        : undefined;
    const threadId = typeof context.threadId === "number" && Number.isFinite(context.threadId)
        ? String(Math.trunc(context.threadId))
        : (0, string_coerce_js_1.normalizeOptionalString)(context.threadId);
    return { deliveryContext: normalizedContext, threadId };
}
function parseRestartRequestParams(params) {
    const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey);
    const { deliveryContext, threadId } = parseRestartDeliveryContext(params);
    const note = (0, string_coerce_js_1.normalizeOptionalString)(params.note);
    const restartDelayMsRaw = params.restartDelayMs;
    const restartDelayMs = typeof restartDelayMsRaw === "number" && Number.isFinite(restartDelayMsRaw)
        ? Math.max(0, Math.floor(restartDelayMsRaw))
        : undefined;
    return { sessionKey, deliveryContext, threadId, note, restartDelayMs };
}
