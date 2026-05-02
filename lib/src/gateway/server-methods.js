"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.coreGatewayHandlers = void 0;
exports.handleGatewayRequest = handleGatewayRequest;
const gateway_request_scope_js_1 = require("../plugins/runtime/gateway-request-scope.js");
const control_plane_audit_js_1 = require("./control-plane-audit.js");
const control_plane_rate_limit_js_1 = require("./control-plane-rate-limit.js");
const method_scopes_js_1 = require("./method-scopes.js");
const index_js_1 = require("./protocol/index.js");
const role_policy_js_1 = require("./role-policy.js");
const agent_js_1 = require("./server-methods/agent.js");
const agents_js_1 = require("./server-methods/agents.js");
const channels_js_1 = require("./server-methods/channels.js");
const chat_js_1 = require("./server-methods/chat.js");
const commands_js_1 = require("./server-methods/commands.js");
const config_js_1 = require("./server-methods/config.js");
const connect_js_1 = require("./server-methods/connect.js");
const cron_js_1 = require("./server-methods/cron.js");
const devices_js_1 = require("./server-methods/devices.js");
const doctor_js_1 = require("./server-methods/doctor.js");
const exec_approvals_js_1 = require("./server-methods/exec-approvals.js");
const health_js_1 = require("./server-methods/health.js");
const logs_js_1 = require("./server-methods/logs.js");
const models_auth_status_js_1 = require("./server-methods/models-auth-status.js");
const models_js_1 = require("./server-methods/models.js");
const nodes_pending_js_1 = require("./server-methods/nodes-pending.js");
const nodes_js_1 = require("./server-methods/nodes.js");
const push_js_1 = require("./server-methods/push.js");
const send_js_1 = require("./server-methods/send.js");
const sessions_js_1 = require("./server-methods/sessions.js");
const skills_js_1 = require("./server-methods/skills.js");
const system_js_1 = require("./server-methods/system.js");
const talk_js_1 = require("./server-methods/talk.js");
const tools_catalog_js_1 = require("./server-methods/tools-catalog.js");
const tools_effective_js_1 = require("./server-methods/tools-effective.js");
const tts_js_1 = require("./server-methods/tts.js");
const update_js_1 = require("./server-methods/update.js");
const usage_js_1 = require("./server-methods/usage.js");
const voicewake_js_1 = require("./server-methods/voicewake.js");
const web_js_1 = require("./server-methods/web.js");
const wizard_js_1 = require("./server-methods/wizard.js");
const CONTROL_PLANE_WRITE_METHODS = new Set(["config.apply", "config.patch", "update.run"]);
function authorizeGatewayMethod(method, client) {
    if (!client?.connect) {
        return null;
    }
    if (method === "health") {
        return null;
    }
    const roleRaw = client.connect.role ?? "operator";
    const role = (0, role_policy_js_1.parseGatewayRole)(roleRaw);
    if (!role) {
        return (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `unauthorized role: ${roleRaw}`);
    }
    const scopes = client.connect.scopes ?? [];
    if (!(0, role_policy_js_1.isRoleAuthorizedForMethod)(role, method)) {
        return (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `unauthorized role: ${role}`);
    }
    if (role === "node") {
        return null;
    }
    if (scopes.includes(method_scopes_js_1.ADMIN_SCOPE)) {
        return null;
    }
    const scopeAuth = (0, method_scopes_js_1.authorizeOperatorScopesForMethod)(method, scopes);
    if (!scopeAuth.allowed) {
        return (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `missing scope: ${scopeAuth.missingScope}`);
    }
    return null;
}
exports.coreGatewayHandlers = {
    ...connect_js_1.connectHandlers,
    ...logs_js_1.logsHandlers,
    ...voicewake_js_1.voicewakeHandlers,
    ...health_js_1.healthHandlers,
    ...channels_js_1.channelsHandlers,
    ...chat_js_1.chatHandlers,
    ...commands_js_1.commandsHandlers,
    ...cron_js_1.cronHandlers,
    ...devices_js_1.deviceHandlers,
    ...doctor_js_1.doctorHandlers,
    ...exec_approvals_js_1.execApprovalsHandlers,
    ...web_js_1.webHandlers,
    ...models_js_1.modelsHandlers,
    ...models_auth_status_js_1.modelsAuthStatusHandlers,
    ...config_js_1.configHandlers,
    ...wizard_js_1.wizardHandlers,
    ...talk_js_1.talkHandlers,
    ...tools_catalog_js_1.toolsCatalogHandlers,
    ...tools_effective_js_1.toolsEffectiveHandlers,
    ...tts_js_1.ttsHandlers,
    ...skills_js_1.skillsHandlers,
    ...sessions_js_1.sessionsHandlers,
    ...system_js_1.systemHandlers,
    ...update_js_1.updateHandlers,
    ...nodes_js_1.nodeHandlers,
    ...nodes_pending_js_1.nodePendingHandlers,
    ...push_js_1.pushHandlers,
    ...send_js_1.sendHandlers,
    ...usage_js_1.usageHandlers,
    ...agent_js_1.agentHandlers,
    ...agents_js_1.agentsHandlers,
};
async function handleGatewayRequest(opts) {
    const { req, respond, client, isWebchatConnect, context } = opts;
    const authError = authorizeGatewayMethod(req.method, client);
    if (authError) {
        respond(false, undefined, authError);
        return;
    }
    if (context.unavailableGatewayMethods?.has(req.method)) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, `${req.method} unavailable during gateway startup`, {
            retryable: true,
            retryAfterMs: 500,
            details: { method: req.method },
        }));
        return;
    }
    if (CONTROL_PLANE_WRITE_METHODS.has(req.method)) {
        const budget = (0, control_plane_rate_limit_js_1.consumeControlPlaneWriteBudget)({ client });
        if (!budget.allowed) {
            const actor = (0, control_plane_audit_js_1.resolveControlPlaneActor)(client);
            context.logGateway.warn(`control-plane write rate-limited method=${req.method} ${(0, control_plane_audit_js_1.formatControlPlaneActor)(actor)} retryAfterMs=${budget.retryAfterMs} key=${budget.key}`);
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, `rate limit exceeded for ${req.method}; retry after ${Math.ceil(budget.retryAfterMs / 1000)}s`, {
                retryable: true,
                retryAfterMs: budget.retryAfterMs,
                details: {
                    method: req.method,
                    limit: "3 per 60s",
                },
            }));
            return;
        }
    }
    const handler = opts.extraHandlers?.[req.method] ?? exports.coreGatewayHandlers[req.method];
    if (!handler) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `unknown method: ${req.method}`));
        return;
    }
    const invokeHandler = () => handler({
        req,
        params: (req.params ?? {}),
        client,
        isWebchatConnect,
        respond,
        context,
    });
    // All handlers run inside a request scope so that plugin runtime
    // subagent methods (e.g. context engine tools spawning sub-agents
    // during tool execution) can dispatch back into the gateway.
    await (0, gateway_request_scope_js_1.withPluginRuntimeGatewayRequestScope)({ context, client, isWebchatConnect }, invokeHandler);
}
