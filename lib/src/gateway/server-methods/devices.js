"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deviceHandlers = void 0;
const device_pairing_js_1 = require("../../infra/device-pairing.js");
const device_auth_js_1 = require("../../shared/device-auth.js");
const operator_scope_compat_js_1 = require("../../shared/operator-scope-compat.js");
const index_js_1 = require("../protocol/index.js");
const DEVICE_TOKEN_ROTATION_DENIED_MESSAGE = "device token rotation denied";
function redactPairedDevice(device) {
    const { tokens, approvedScopes: _approvedScopes, ...rest } = device;
    return {
        ...rest,
        tokens: (0, device_pairing_js_1.summarizeDeviceTokens)(tokens),
    };
}
function logDeviceTokenRotationDenied(params) {
    const suffix = params.scope ? ` scope=${params.scope}` : "";
    params.log.warn(`device token rotation denied device=${params.deviceId} role=${params.role} reason=${params.reason}${suffix}`);
}
async function loadDeviceTokenRotateTarget(params) {
    const normalizedRole = params.role.trim();
    const pairedDevice = await (0, device_pairing_js_1.getPairedDevice)(params.deviceId);
    if (!pairedDevice || !(0, device_pairing_js_1.listApprovedPairedDeviceRoles)(pairedDevice).includes(normalizedRole)) {
        logDeviceTokenRotationDenied({
            log: params.log,
            deviceId: params.deviceId,
            role: params.role,
            reason: "unknown-device-or-role",
        });
        return null;
    }
    return { pairedDevice, normalizedRole };
}
function resolveDeviceManagementAuthz(client, targetDeviceId) {
    const callerScopes = Array.isArray(client?.connect?.scopes) ? client.connect.scopes : [];
    const rawCallerDeviceId = client?.connect?.device?.id;
    const callerDeviceId = typeof rawCallerDeviceId === "string" && rawCallerDeviceId.trim()
        ? rawCallerDeviceId.trim()
        : null;
    return {
        callerDeviceId,
        callerScopes,
        isAdminCaller: callerScopes.includes("operator.admin"),
        normalizedTargetDeviceId: targetDeviceId.trim(),
    };
}
function deniesCrossDeviceManagement(authz) {
    return Boolean(authz.callerDeviceId &&
        authz.callerDeviceId !== authz.normalizedTargetDeviceId &&
        !authz.isAdminCaller);
}
exports.deviceHandlers = {
    "device.pair.list": async ({ params, respond }) => {
        if (!(0, index_js_1.validateDevicePairListParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid device.pair.list params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateDevicePairListParams.errors)}`));
            return;
        }
        const list = await (0, device_pairing_js_1.listDevicePairing)();
        respond(true, {
            pending: list.pending,
            paired: list.paired.map((device) => redactPairedDevice(device)),
        }, undefined);
    },
    "device.pair.approve": async ({ params, respond, context, client }) => {
        if (!(0, index_js_1.validateDevicePairApproveParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid device.pair.approve params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateDevicePairApproveParams.errors)}`));
            return;
        }
        const { requestId } = params;
        const callerScopes = Array.isArray(client?.connect?.scopes) ? client.connect.scopes : [];
        const approved = await (0, device_pairing_js_1.approveDevicePairing)(requestId, { callerScopes });
        if (!approved) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown requestId"));
            return;
        }
        if (approved.status === "forbidden") {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, (0, device_pairing_js_1.formatDevicePairingForbiddenMessage)(approved)));
            return;
        }
        context.logGateway.info(`device pairing approved device=${approved.device.deviceId} role=${approved.device.role ?? "unknown"}`);
        context.broadcast("device.pair.resolved", {
            requestId,
            deviceId: approved.device.deviceId,
            decision: "approved",
            ts: Date.now(),
        }, { dropIfSlow: true });
        respond(true, { requestId, device: redactPairedDevice(approved.device) }, undefined);
    },
    "device.pair.reject": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateDevicePairRejectParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid device.pair.reject params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateDevicePairRejectParams.errors)}`));
            return;
        }
        const { requestId } = params;
        const rejected = await (0, device_pairing_js_1.rejectDevicePairing)(requestId);
        if (!rejected) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown requestId"));
            return;
        }
        context.broadcast("device.pair.resolved", {
            requestId,
            deviceId: rejected.deviceId,
            decision: "rejected",
            ts: Date.now(),
        }, { dropIfSlow: true });
        respond(true, rejected, undefined);
    },
    "device.pair.remove": async ({ params, respond, context, client }) => {
        if (!(0, index_js_1.validateDevicePairRemoveParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid device.pair.remove params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateDevicePairRemoveParams.errors)}`));
            return;
        }
        const { deviceId } = params;
        const authz = resolveDeviceManagementAuthz(client, deviceId);
        if (deniesCrossDeviceManagement(authz)) {
            context.logGateway.warn(`device pairing removal denied device=${deviceId} reason=device-ownership-mismatch`);
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "device pairing removal denied"));
            return;
        }
        const removed = await (0, device_pairing_js_1.removePairedDevice)(deviceId);
        if (!removed) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown deviceId"));
            return;
        }
        context.logGateway.info(`device pairing removed device=${removed.deviceId}`);
        respond(true, removed, undefined);
        queueMicrotask(() => {
            context.disconnectClientsForDevice?.(removed.deviceId);
        });
    },
    "device.token.rotate": async ({ params, respond, context, client }) => {
        if (!(0, index_js_1.validateDeviceTokenRotateParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid device.token.rotate params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateDeviceTokenRotateParams.errors)}`));
            return;
        }
        const { deviceId, role, scopes } = params;
        const authz = resolveDeviceManagementAuthz(client, deviceId);
        if (deniesCrossDeviceManagement(authz)) {
            logDeviceTokenRotationDenied({
                log: context.logGateway,
                deviceId,
                role,
                reason: "device-ownership-mismatch",
            });
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, DEVICE_TOKEN_ROTATION_DENIED_MESSAGE));
            return;
        }
        const rotateTarget = await loadDeviceTokenRotateTarget({
            deviceId,
            role,
            log: context.logGateway,
        });
        if (!rotateTarget) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, DEVICE_TOKEN_ROTATION_DENIED_MESSAGE));
            return;
        }
        const { pairedDevice, normalizedRole } = rotateTarget;
        const requestedScopes = (0, device_auth_js_1.normalizeDeviceAuthScopes)(scopes ?? pairedDevice.tokens?.[normalizedRole]?.scopes ?? pairedDevice.scopes);
        const missingScope = (0, operator_scope_compat_js_1.resolveMissingRequestedScope)({
            role,
            requestedScopes,
            allowedScopes: authz.callerScopes,
        });
        if (missingScope) {
            logDeviceTokenRotationDenied({
                log: context.logGateway,
                deviceId,
                role,
                reason: "caller-missing-scope",
                scope: missingScope,
            });
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, DEVICE_TOKEN_ROTATION_DENIED_MESSAGE));
            return;
        }
        const rotated = await (0, device_pairing_js_1.rotateDeviceToken)({ deviceId, role, scopes });
        if (!rotated.ok) {
            logDeviceTokenRotationDenied({
                log: context.logGateway,
                deviceId,
                role,
                reason: rotated.reason,
            });
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, DEVICE_TOKEN_ROTATION_DENIED_MESSAGE));
            return;
        }
        const entry = rotated.entry;
        context.logGateway.info(`device token rotated device=${deviceId} role=${entry.role} scopes=${entry.scopes.join(",")}`);
        respond(true, {
            deviceId,
            role: entry.role,
            token: entry.token,
            scopes: entry.scopes,
            rotatedAtMs: entry.rotatedAtMs ?? entry.createdAtMs,
        }, undefined);
        queueMicrotask(() => {
            context.disconnectClientsForDevice?.(deviceId.trim(), { role: entry.role });
        });
    },
    "device.token.revoke": async ({ params, respond, context, client }) => {
        if (!(0, index_js_1.validateDeviceTokenRevokeParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid device.token.revoke params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateDeviceTokenRevokeParams.errors)}`));
            return;
        }
        const { deviceId, role } = params;
        const authz = resolveDeviceManagementAuthz(client, deviceId);
        if (deniesCrossDeviceManagement(authz)) {
            context.logGateway.warn(`device token revocation denied device=${deviceId} role=${role} reason=device-ownership-mismatch`);
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "device token revocation denied"));
            return;
        }
        const entry = await (0, device_pairing_js_1.revokeDeviceToken)({ deviceId, role });
        if (!entry) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown deviceId/role"));
            return;
        }
        const normalizedDeviceId = deviceId.trim();
        context.logGateway.info(`device token revoked device=${normalizedDeviceId} role=${entry.role}`);
        respond(true, {
            deviceId: normalizedDeviceId,
            role: entry.role,
            revokedAtMs: entry.revokedAtMs ?? Date.now(),
        }, undefined);
        queueMicrotask(() => {
            context.disconnectClientsForDevice?.(normalizedDeviceId, { role: entry.role });
        });
    },
};
