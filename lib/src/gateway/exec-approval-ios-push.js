"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createExecApprovalIosPushDelivery = createExecApprovalIosPushDelivery;
const config_js_1 = require("../config/config.js");
const device_pairing_js_1 = require("../infra/device-pairing.js");
const errors_js_1 = require("../infra/errors.js");
const push_apns_js_1 = require("../infra/push-apns.js");
const operator_scope_compat_js_1 = require("../shared/operator-scope-compat.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const APPROVALS_SCOPE = "operator.approvals";
const OPERATOR_ROLE = "operator";
function isIosPlatform(platform) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(platform) ?? "";
    return normalized.startsWith("ios") || normalized.startsWith("ipados");
}
function resolveActiveOperatorToken(device) {
    const operatorToken = device.tokens?.[OPERATOR_ROLE];
    if (!operatorToken || operatorToken.revokedAtMs) {
        return null;
    }
    return operatorToken;
}
function canApproveExecRequests(device) {
    const operatorToken = resolveActiveOperatorToken(device);
    if (!operatorToken) {
        return false;
    }
    return (0, operator_scope_compat_js_1.roleScopesAllow)({
        role: OPERATOR_ROLE,
        requestedScopes: [APPROVALS_SCOPE],
        allowedScopes: operatorToken.scopes,
    });
}
function shouldTargetDevice(params) {
    if (!isIosPlatform(params.device.platform)) {
        return false;
    }
    if (!(0, device_pairing_js_1.hasEffectivePairedDeviceRole)(params.device, OPERATOR_ROLE)) {
        return false;
    }
    if (!params.requireApprovalScope) {
        return true;
    }
    return canApproveExecRequests(params.device);
}
async function loadRegisteredTargets(params) {
    const targets = await Promise.all(params.deviceIds.map(async (nodeId) => {
        const registration = await (0, push_apns_js_1.loadApnsRegistration)(nodeId);
        return registration ? { nodeId, registration } : null;
    }));
    return targets.filter((target) => target !== null);
}
async function resolvePairedTargets(params) {
    const pairing = await (0, device_pairing_js_1.listDevicePairing)();
    const deviceIds = pairing.paired
        .filter((device) => shouldTargetDevice({ device, requireApprovalScope: params.requireApprovalScope }))
        .map((device) => device.deviceId);
    return await loadRegisteredTargets({ deviceIds });
}
async function resolveDeliveryPlan(params) {
    const targets = params.explicitNodeIds?.length
        ? await loadRegisteredTargets({ deviceIds: params.explicitNodeIds })
        : await resolvePairedTargets({ requireApprovalScope: params.requireApprovalScope });
    if (targets.length === 0) {
        return { targets: [] };
    }
    const needsDirect = targets.some((target) => target.registration.transport === "direct");
    const needsRelay = targets.some((target) => target.registration.transport === "relay");
    let directAuth;
    if (needsDirect) {
        const auth = await (0, push_apns_js_1.resolveApnsAuthConfigFromEnv)(process.env);
        if (auth.ok) {
            directAuth = auth.value;
        }
        else {
            params.log.warn?.(`exec approvals: iOS direct APNs auth unavailable: ${auth.error}`);
        }
    }
    let relayConfig;
    if (needsRelay) {
        const relay = (0, push_apns_js_1.resolveApnsRelayConfigFromEnv)(process.env, (0, config_js_1.loadConfig)().gateway);
        if (relay.ok) {
            relayConfig = relay.value;
        }
        else {
            params.log.warn?.(`exec approvals: iOS relay APNs config unavailable: ${relay.error}`);
        }
    }
    return {
        targets: targets.filter((target) => target.registration.transport === "direct" ? Boolean(directAuth) : Boolean(relayConfig)),
        directAuth,
        relayConfig,
    };
}
async function clearStaleApnsRegistrationIfNeeded(params) {
    if ((0, push_apns_js_1.shouldClearStoredApnsRegistration)({
        registration: params.registration,
        result: params.result,
    })) {
        await (0, push_apns_js_1.clearApnsRegistrationIfCurrent)({
            nodeId: params.nodeId,
            registration: params.registration,
        });
    }
}
async function sendRequestedPushes(params) {
    const results = await Promise.allSettled(params.plan.targets.map(async (target) => {
        const result = target.registration.transport === "direct"
            ? await (0, push_apns_js_1.sendApnsExecApprovalAlert)({
                registration: target.registration,
                nodeId: target.nodeId,
                approvalId: params.request.id,
                auth: params.plan.directAuth,
            })
            : await (0, push_apns_js_1.sendApnsExecApprovalAlert)({
                registration: target.registration,
                nodeId: target.nodeId,
                approvalId: params.request.id,
                relayConfig: params.plan.relayConfig,
            });
        await clearStaleApnsRegistrationIfNeeded({
            nodeId: target.nodeId,
            registration: target.registration,
            result,
        });
        if (!result.ok) {
            params.log.warn?.(`exec approvals: iOS request push failed node=${target.nodeId} status=${result.status} reason=${result.reason ?? "unknown"}`);
        }
        return { nodeId: target.nodeId, ok: result.ok };
    }));
    for (const result of results) {
        if (result.status === "rejected") {
            const message = (0, errors_js_1.formatErrorMessage)(result.reason);
            params.log.warn?.(`exec approvals: iOS request push threw error: ${message}`);
        }
    }
    return {
        attempted: params.plan.targets.length,
        delivered: results.filter((result) => result.status === "fulfilled" && result.value.ok).length,
    };
}
async function sendResolvedPushes(params) {
    await Promise.allSettled(params.plan.targets.map(async (target) => {
        const result = target.registration.transport === "direct"
            ? await (0, push_apns_js_1.sendApnsExecApprovalResolvedWake)({
                registration: target.registration,
                nodeId: target.nodeId,
                approvalId: params.approvalId,
                auth: params.plan.directAuth,
            })
            : await (0, push_apns_js_1.sendApnsExecApprovalResolvedWake)({
                registration: target.registration,
                nodeId: target.nodeId,
                approvalId: params.approvalId,
                relayConfig: params.plan.relayConfig,
            });
        await clearStaleApnsRegistrationIfNeeded({
            nodeId: target.nodeId,
            registration: target.registration,
            result,
        });
        if (!result.ok) {
            params.log.warn?.(`exec approvals: iOS cleanup push failed node=${target.nodeId} status=${result.status} reason=${result.reason ?? "unknown"}`);
        }
    }));
}
function createExecApprovalIosPushDelivery(params) {
    const approvalDeliveriesById = new Map();
    const pendingDeliveryStateById = new Map();
    return {
        async handleRequested(request) {
            const deliveryStatePromise = (async () => {
                const plan = await resolveDeliveryPlan({
                    requireApprovalScope: true,
                    log: params.log,
                });
                if (plan.targets.length === 0) {
                    approvalDeliveriesById.delete(request.id);
                    return null;
                }
                const deliveryState = {
                    nodeIds: plan.targets.map((target) => target.nodeId),
                    requestPushPromise: sendRequestedPushes({ request, plan, log: params.log }).catch((err) => {
                        const message = (0, errors_js_1.formatErrorMessage)(err);
                        params.log.error?.(`exec approvals: iOS request push failed: ${message}`);
                        return { attempted: plan.targets.length, delivered: 0 };
                    }),
                };
                approvalDeliveriesById.set(request.id, deliveryState);
                return deliveryState;
            })();
            pendingDeliveryStateById.set(request.id, deliveryStatePromise);
            const deliveryState = await deliveryStatePromise;
            if (pendingDeliveryStateById.get(request.id) === deliveryStatePromise) {
                pendingDeliveryStateById.delete(request.id);
            }
            if (!deliveryState) {
                return false;
            }
            const { attempted, delivered } = await deliveryState.requestPushPromise;
            if (attempted > 0 && delivered === 0) {
                params.log.warn?.(`exec approvals: iOS request push reached no devices approvalId=${request.id} attempted=${attempted}`);
                if (approvalDeliveriesById.get(request.id)?.requestPushPromise ===
                    deliveryState.requestPushPromise) {
                    approvalDeliveriesById.delete(request.id);
                }
                return false;
            }
            return true;
        },
        async handleResolved(resolved) {
            const deliveryState = approvalDeliveriesById.get(resolved.id) ??
                (await pendingDeliveryStateById.get(resolved.id));
            approvalDeliveriesById.delete(resolved.id);
            pendingDeliveryStateById.delete(resolved.id);
            if (!deliveryState?.nodeIds.length) {
                params.log.debug?.(`exec approvals: iOS cleanup push skipped approvalId=${resolved.id} reason=missing-targets`);
                return;
            }
            await deliveryState.requestPushPromise;
            const plan = await resolveDeliveryPlan({
                requireApprovalScope: false,
                explicitNodeIds: deliveryState.nodeIds,
                log: params.log,
            });
            if (plan.targets.length === 0) {
                return;
            }
            await sendResolvedPushes({
                approvalId: resolved.id,
                plan,
                log: params.log,
            });
        },
        async handleExpired(request) {
            const deliveryState = approvalDeliveriesById.get(request.id) ?? (await pendingDeliveryStateById.get(request.id));
            approvalDeliveriesById.delete(request.id);
            pendingDeliveryStateById.delete(request.id);
            if (!deliveryState?.nodeIds.length) {
                params.log.debug?.(`exec approvals: iOS cleanup push skipped approvalId=${request.id} reason=missing-targets`);
                return;
            }
            await deliveryState.requestPushPromise;
            const plan = await resolveDeliveryPlan({
                requireApprovalScope: false,
                explicitNodeIds: deliveryState.nodeIds,
                log: params.log,
            });
            if (plan.targets.length === 0) {
                return;
            }
            await sendResolvedPushes({
                approvalId: request.id,
                plan,
                log: params.log,
            });
        },
    };
}
