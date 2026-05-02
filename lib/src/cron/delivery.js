"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveFailureDestination = exports.resolveCronDeliveryPlan = void 0;
exports.sendFailureNotificationAnnounce = sendFailureNotificationAnnounce;
const outbound_send_deps_js_1 = require("../cli/outbound-send-deps.js");
const errors_js_1 = require("../infra/errors.js");
const deliver_js_1 = require("../infra/outbound/deliver.js");
const identity_js_1 = require("../infra/outbound/identity.js");
const session_context_js_1 = require("../infra/outbound/session-context.js");
const logging_js_1 = require("../logging.js");
const delivery_plan_js_1 = require("./delivery-plan.js");
Object.defineProperty(exports, "resolveFailureDestination", { enumerable: true, get: function () { return delivery_plan_js_1.resolveFailureDestination; } });
Object.defineProperty(exports, "resolveCronDeliveryPlan", { enumerable: true, get: function () { return delivery_plan_js_1.resolveCronDeliveryPlan; } });
const delivery_target_js_1 = require("./isolated-agent/delivery-target.js");
const FAILURE_NOTIFICATION_TIMEOUT_MS = 30000;
const cronDeliveryLogger = (0, logging_js_1.getChildLogger)({ subsystem: "cron-delivery" });
async function sendFailureNotificationAnnounce(deps, cfg, agentId, jobId, target, message) {
    const resolvedTarget = await (0, delivery_target_js_1.resolveDeliveryTarget)(cfg, agentId, {
        channel: target.channel,
        to: target.to,
        accountId: target.accountId,
        sessionKey: target.sessionKey,
    });
    if (!resolvedTarget.ok) {
        cronDeliveryLogger.warn({ error: resolvedTarget.error.message }, "cron: failed to resolve failure destination target");
        return;
    }
    const identity = (0, identity_js_1.resolveAgentOutboundIdentity)(cfg, agentId);
    const session = (0, session_context_js_1.buildOutboundSessionContext)({
        cfg,
        agentId,
        sessionKey: `cron:${jobId}:failure`,
    });
    const abortController = new AbortController();
    const timeout = setTimeout(() => {
        abortController.abort();
    }, FAILURE_NOTIFICATION_TIMEOUT_MS);
    try {
        await (0, deliver_js_1.deliverOutboundPayloads)({
            cfg,
            channel: resolvedTarget.channel,
            to: resolvedTarget.to,
            accountId: resolvedTarget.accountId,
            threadId: resolvedTarget.threadId,
            payloads: [{ text: message }],
            session,
            identity,
            bestEffort: false,
            deps: (0, outbound_send_deps_js_1.createOutboundSendDeps)(deps),
            abortSignal: abortController.signal,
        });
    }
    catch (err) {
        cronDeliveryLogger.warn({
            err: (0, errors_js_1.formatErrorMessage)(err),
            channel: resolvedTarget.channel,
            to: resolvedTarget.to,
        }, "cron: failure destination announce failed");
    }
    finally {
        clearTimeout(timeout);
    }
}
