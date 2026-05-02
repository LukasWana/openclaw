"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLI_DEFAULT_OPERATOR_SCOPES = exports.WRITE_SCOPE = exports.TALK_SECRETS_SCOPE = exports.READ_SCOPE = exports.PAIRING_SCOPE = exports.APPROVALS_SCOPE = exports.ADMIN_SCOPE = void 0;
exports.isApprovalMethod = isApprovalMethod;
exports.isPairingMethod = isPairingMethod;
exports.isReadMethod = isReadMethod;
exports.isWriteMethod = isWriteMethod;
exports.isNodeRoleMethod = isNodeRoleMethod;
exports.isAdminOnlyMethod = isAdminOnlyMethod;
exports.resolveRequiredOperatorScopeForMethod = resolveRequiredOperatorScopeForMethod;
exports.resolveLeastPrivilegeOperatorScopesForMethod = resolveLeastPrivilegeOperatorScopesForMethod;
exports.authorizeOperatorScopesForMethod = authorizeOperatorScopesForMethod;
exports.isGatewayMethodClassified = isGatewayMethodClassified;
const runtime_state_js_1 = require("../plugins/runtime-state.js");
const gateway_method_policy_js_1 = require("../shared/gateway-method-policy.js");
const operator_scopes_js_1 = require("./operator-scopes.js");
Object.defineProperty(exports, "ADMIN_SCOPE", { enumerable: true, get: function () { return operator_scopes_js_1.ADMIN_SCOPE; } });
Object.defineProperty(exports, "APPROVALS_SCOPE", { enumerable: true, get: function () { return operator_scopes_js_1.APPROVALS_SCOPE; } });
Object.defineProperty(exports, "PAIRING_SCOPE", { enumerable: true, get: function () { return operator_scopes_js_1.PAIRING_SCOPE; } });
Object.defineProperty(exports, "READ_SCOPE", { enumerable: true, get: function () { return operator_scopes_js_1.READ_SCOPE; } });
Object.defineProperty(exports, "TALK_SECRETS_SCOPE", { enumerable: true, get: function () { return operator_scopes_js_1.TALK_SECRETS_SCOPE; } });
Object.defineProperty(exports, "WRITE_SCOPE", { enumerable: true, get: function () { return operator_scopes_js_1.WRITE_SCOPE; } });
exports.CLI_DEFAULT_OPERATOR_SCOPES = [
    operator_scopes_js_1.ADMIN_SCOPE,
    operator_scopes_js_1.READ_SCOPE,
    operator_scopes_js_1.WRITE_SCOPE,
    operator_scopes_js_1.APPROVALS_SCOPE,
    operator_scopes_js_1.PAIRING_SCOPE,
    operator_scopes_js_1.TALK_SECRETS_SCOPE,
];
const NODE_ROLE_METHODS = new Set([
    "node.invoke.result",
    "node.event",
    "node.pending.drain",
    "node.canvas.capability.refresh",
    "node.pending.pull",
    "node.pending.ack",
    "skills.bins",
]);
const METHOD_SCOPE_GROUPS = {
    [operator_scopes_js_1.APPROVALS_SCOPE]: [
        "exec.approval.get",
        "exec.approval.list",
        "exec.approval.request",
        "exec.approval.waitDecision",
        "exec.approval.resolve",
        "plugin.approval.list",
        "plugin.approval.request",
        "plugin.approval.waitDecision",
        "plugin.approval.resolve",
    ],
    [operator_scopes_js_1.PAIRING_SCOPE]: [
        "node.pair.request",
        "node.pair.list",
        "node.pair.reject",
        "node.pair.verify",
        "node.pair.approve",
        "device.pair.list",
        "device.pair.approve",
        "device.pair.reject",
        "device.pair.remove",
        "device.token.rotate",
        "device.token.revoke",
        "node.rename",
    ],
    [operator_scopes_js_1.READ_SCOPE]: [
        "assistant.media.get",
        "health",
        "doctor.memory.status",
        "doctor.memory.dreamDiary",
        "logs.tail",
        "channels.status",
        "status",
        "usage.status",
        "usage.cost",
        "tts.status",
        "tts.providers",
        "commands.list",
        "models.list",
        "models.authStatus",
        "tools.catalog",
        "tools.effective",
        "agents.list",
        "agent.identity.get",
        "skills.status",
        "skills.search",
        "skills.detail",
        "voicewake.get",
        "sessions.list",
        "sessions.get",
        "sessions.preview",
        "sessions.resolve",
        "sessions.compaction.list",
        "sessions.compaction.get",
        "sessions.subscribe",
        "sessions.unsubscribe",
        "sessions.messages.subscribe",
        "sessions.messages.unsubscribe",
        "sessions.usage",
        "sessions.usage.timeseries",
        "sessions.usage.logs",
        "cron.list",
        "cron.status",
        "cron.runs",
        "gateway.identity.get",
        "system-presence",
        "last-heartbeat",
        "node.list",
        "node.describe",
        "chat.history",
        "config.get",
        "config.schema.lookup",
        "talk.config",
        "agents.files.list",
        "agents.files.get",
    ],
    [operator_scopes_js_1.WRITE_SCOPE]: [
        "message.action",
        "send",
        "poll",
        "agent",
        "agent.wait",
        "wake",
        "talk.mode",
        "talk.speak",
        "tts.enable",
        "tts.disable",
        "tts.convert",
        "tts.setProvider",
        "voicewake.set",
        "node.invoke",
        "chat.send",
        "chat.abort",
        "sessions.create",
        "sessions.send",
        "sessions.steer",
        "sessions.abort",
        "sessions.compaction.branch",
        "doctor.memory.backfillDreamDiary",
        "doctor.memory.resetDreamDiary",
        "doctor.memory.resetGroundedShortTerm",
        "doctor.memory.repairDreamingArtifacts",
        "doctor.memory.dedupeDreamDiary",
        "push.test",
        "node.pending.enqueue",
    ],
    [operator_scopes_js_1.ADMIN_SCOPE]: [
        "channels.logout",
        "agents.create",
        "agents.update",
        "agents.delete",
        "skills.install",
        "skills.update",
        "secrets.reload",
        "secrets.resolve",
        "cron.add",
        "cron.update",
        "cron.remove",
        "cron.run",
        "sessions.patch",
        "sessions.reset",
        "sessions.delete",
        "sessions.compact",
        "sessions.compaction.restore",
        "connect",
        "chat.inject",
        "web.login.start",
        "web.login.wait",
        "set-heartbeats",
        "system-event",
        "agents.files.set",
    ],
    [operator_scopes_js_1.TALK_SECRETS_SCOPE]: [],
};
const METHOD_SCOPE_BY_NAME = new Map(Object.entries(METHOD_SCOPE_GROUPS).flatMap(([scope, methods]) => methods.map((method) => [method, scope])));
function resolveScopedMethod(method) {
    const explicitScope = METHOD_SCOPE_BY_NAME.get(method);
    if (explicitScope) {
        return explicitScope;
    }
    const reservedScope = (0, gateway_method_policy_js_1.resolveReservedGatewayMethodScope)(method);
    if (reservedScope) {
        return reservedScope;
    }
    const pluginScope = (0, runtime_state_js_1.getPluginRegistryState)()?.activeRegistry?.gatewayMethodScopes?.[method];
    if (pluginScope) {
        return pluginScope;
    }
    return undefined;
}
function isApprovalMethod(method) {
    return resolveScopedMethod(method) === operator_scopes_js_1.APPROVALS_SCOPE;
}
function isPairingMethod(method) {
    return resolveScopedMethod(method) === operator_scopes_js_1.PAIRING_SCOPE;
}
function isReadMethod(method) {
    return resolveScopedMethod(method) === operator_scopes_js_1.READ_SCOPE;
}
function isWriteMethod(method) {
    return resolveScopedMethod(method) === operator_scopes_js_1.WRITE_SCOPE;
}
function isNodeRoleMethod(method) {
    return NODE_ROLE_METHODS.has(method);
}
function isAdminOnlyMethod(method) {
    return resolveScopedMethod(method) === operator_scopes_js_1.ADMIN_SCOPE;
}
function resolveRequiredOperatorScopeForMethod(method) {
    return resolveScopedMethod(method);
}
function resolveLeastPrivilegeOperatorScopesForMethod(method) {
    const requiredScope = resolveRequiredOperatorScopeForMethod(method);
    if (requiredScope) {
        return [requiredScope];
    }
    // Default-deny for unclassified methods.
    return [];
}
function authorizeOperatorScopesForMethod(method, scopes) {
    if (scopes.includes(operator_scopes_js_1.ADMIN_SCOPE)) {
        return { allowed: true };
    }
    const requiredScope = resolveRequiredOperatorScopeForMethod(method) ?? operator_scopes_js_1.ADMIN_SCOPE;
    if (requiredScope === operator_scopes_js_1.READ_SCOPE) {
        if (scopes.includes(operator_scopes_js_1.READ_SCOPE) || scopes.includes(operator_scopes_js_1.WRITE_SCOPE)) {
            return { allowed: true };
        }
        return { allowed: false, missingScope: operator_scopes_js_1.READ_SCOPE };
    }
    if (scopes.includes(requiredScope)) {
        return { allowed: true };
    }
    return { allowed: false, missingScope: requiredScope };
}
function isGatewayMethodClassified(method) {
    if (isNodeRoleMethod(method)) {
        return true;
    }
    return resolveRequiredOperatorScopeForMethod(method) !== undefined;
}
