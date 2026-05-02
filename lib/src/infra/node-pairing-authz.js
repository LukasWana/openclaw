"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPERATOR_ADMIN_SCOPE = exports.OPERATOR_WRITE_SCOPE = exports.OPERATOR_PAIRING_SCOPE = void 0;
exports.resolveNodePairApprovalScopes = resolveNodePairApprovalScopes;
const node_commands_js_1 = require("./node-commands.js");
exports.OPERATOR_PAIRING_SCOPE = "operator.pairing";
exports.OPERATOR_WRITE_SCOPE = "operator.write";
exports.OPERATOR_ADMIN_SCOPE = "operator.admin";
function resolveNodePairApprovalScopes(commands) {
    const normalized = Array.isArray(commands)
        ? commands.filter((command) => typeof command === "string")
        : [];
    if (normalized.some((command) => node_commands_js_1.NODE_SYSTEM_RUN_COMMANDS.some((allowed) => allowed === command))) {
        return [exports.OPERATOR_PAIRING_SCOPE, exports.OPERATOR_ADMIN_SCOPE];
    }
    if (normalized.length > 0) {
        return [exports.OPERATOR_PAIRING_SCOPE, exports.OPERATOR_WRITE_SCOPE];
    }
    return [exports.OPERATOR_PAIRING_SCOPE];
}
