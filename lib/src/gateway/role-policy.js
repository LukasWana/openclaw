"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GATEWAY_ROLES = void 0;
exports.parseGatewayRole = parseGatewayRole;
exports.roleCanSkipDeviceIdentity = roleCanSkipDeviceIdentity;
exports.isRoleAuthorizedForMethod = isRoleAuthorizedForMethod;
const method_scopes_js_1 = require("./method-scopes.js");
exports.GATEWAY_ROLES = ["operator", "node"];
function parseGatewayRole(roleRaw) {
    if (roleRaw === "operator" || roleRaw === "node") {
        return roleRaw;
    }
    return null;
}
function roleCanSkipDeviceIdentity(role, sharedAuthOk) {
    return role === "operator" && sharedAuthOk;
}
function isRoleAuthorizedForMethod(role, method) {
    if ((0, method_scopes_js_1.isNodeRoleMethod)(method)) {
        return role === "node";
    }
    return role === "operator";
}
