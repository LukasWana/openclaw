"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RESERVED_ADMIN_GATEWAY_METHOD_SCOPE = exports.RESERVED_ADMIN_GATEWAY_METHOD_PREFIXES = void 0;
exports.isReservedAdminGatewayMethod = isReservedAdminGatewayMethod;
exports.resolveReservedGatewayMethodScope = resolveReservedGatewayMethodScope;
exports.normalizePluginGatewayMethodScope = normalizePluginGatewayMethodScope;
exports.RESERVED_ADMIN_GATEWAY_METHOD_PREFIXES = [
    "exec.approvals.",
    "config.",
    "wizard.",
    "update.",
];
exports.RESERVED_ADMIN_GATEWAY_METHOD_SCOPE = "operator.admin";
function isReservedAdminGatewayMethod(method) {
    return exports.RESERVED_ADMIN_GATEWAY_METHOD_PREFIXES.some((prefix) => method.startsWith(prefix));
}
function resolveReservedGatewayMethodScope(method) {
    if (!isReservedAdminGatewayMethod(method)) {
        return undefined;
    }
    return exports.RESERVED_ADMIN_GATEWAY_METHOD_SCOPE;
}
function normalizePluginGatewayMethodScope(method, scope) {
    const reservedScope = resolveReservedGatewayMethodScope(method);
    if (!reservedScope || !scope || scope === reservedScope) {
        return {
            scope,
            coercedToReservedAdmin: false,
        };
    }
    return {
        scope: reservedScope,
        coercedToReservedAdmin: true,
    };
}
