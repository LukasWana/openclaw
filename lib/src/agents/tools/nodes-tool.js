"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createNodesTool = createNodesTool;
const node_crypto_1 = __importDefault(require("node:crypto"));
const typebox_1 = require("@sinclair/typebox");
const errors_js_1 = require("../../infra/errors.js");
const node_pairing_authz_js_1 = require("../../infra/node-pairing-authz.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const agent_scope_js_1 = require("../agent-scope.js");
const image_sanitization_js_1 = require("../image-sanitization.js");
const typebox_js_1 = require("../schema/typebox.js");
const common_js_1 = require("./common.js");
const gateway_js_1 = require("./gateway.js");
const nodes_tool_commands_js_1 = require("./nodes-tool-commands.js");
const nodes_tool_media_js_1 = require("./nodes-tool-media.js");
const nodes_utils_js_1 = require("./nodes-utils.js");
const owner_only_tools_js_1 = require("./owner-only-tools.js");
const NODES_TOOL_ACTIONS = [
    "status",
    "describe",
    "pending",
    "approve",
    "reject",
    "notify",
    "camera_snap",
    "camera_list",
    "camera_clip",
    "photos_latest",
    "screen_record",
    "location_get",
    "notifications_list",
    "notifications_action",
    "device_status",
    "device_info",
    "device_permissions",
    "device_health",
    "invoke",
];
const NOTIFY_PRIORITIES = ["passive", "active", "timeSensitive"];
const NOTIFY_DELIVERIES = ["system", "overlay", "auto"];
const NOTIFICATIONS_ACTIONS = ["open", "dismiss", "reply"];
const CAMERA_FACING = ["front", "back", "both"];
const LOCATION_ACCURACY = ["coarse", "balanced", "precise"];
function resolveApproveScopes(commands) {
    return (0, node_pairing_authz_js_1.resolveNodePairApprovalScopes)(commands);
}
async function resolveNodePairApproveScopes(gatewayOpts, requestId) {
    const pairing = await (0, gateway_js_1.callGatewayTool)("node.pair.list", gatewayOpts, {}, { scopes: ["operator.pairing"] });
    const pending = Array.isArray(pairing?.pending) ? pairing.pending : [];
    const match = pending.find((entry) => entry?.requestId === requestId);
    if (Array.isArray(match?.requiredApproveScopes)) {
        const scopes = match.requiredApproveScopes.filter((scope) => scope === "operator.pairing" || scope === "operator.write" || scope === "operator.admin");
        if (scopes.length > 0) {
            return scopes;
        }
    }
    return resolveApproveScopes(match?.commands);
}
function isPairingRequiredMessage(message) {
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(message);
    return lower.includes("pairing required") || lower.includes("not_paired");
}
function extractPairingRequestId(message) {
    const match = message.match(/\(requestId:\s*([^)]+)\)/i);
    if (!match) {
        return null;
    }
    const value = (match[1] ?? "").trim();
    return value.length > 0 ? value : null;
}
// Flattened schema: runtime validates per-action requirements.
const NodesToolSchema = typebox_1.Type.Object({
    action: (0, typebox_js_1.stringEnum)(NODES_TOOL_ACTIONS),
    gatewayUrl: typebox_1.Type.Optional(typebox_1.Type.String()),
    gatewayToken: typebox_1.Type.Optional(typebox_1.Type.String()),
    timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
    node: typebox_1.Type.Optional(typebox_1.Type.String()),
    requestId: typebox_1.Type.Optional(typebox_1.Type.String()),
    // notify
    title: typebox_1.Type.Optional(typebox_1.Type.String()),
    body: typebox_1.Type.Optional(typebox_1.Type.String()),
    sound: typebox_1.Type.Optional(typebox_1.Type.String()),
    priority: (0, typebox_js_1.optionalStringEnum)(NOTIFY_PRIORITIES),
    delivery: (0, typebox_js_1.optionalStringEnum)(NOTIFY_DELIVERIES),
    // camera_snap / camera_clip
    facing: (0, typebox_js_1.optionalStringEnum)(CAMERA_FACING, {
        description: "camera_snap: front/back/both; camera_clip: front/back only.",
    }),
    maxWidth: typebox_1.Type.Optional(typebox_1.Type.Number()),
    quality: typebox_1.Type.Optional(typebox_1.Type.Number()),
    delayMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
    deviceId: typebox_1.Type.Optional(typebox_1.Type.String()),
    limit: typebox_1.Type.Optional(typebox_1.Type.Number()),
    duration: typebox_1.Type.Optional(typebox_1.Type.String()),
    durationMs: typebox_1.Type.Optional(typebox_1.Type.Number({ maximum: 300000 })),
    includeAudio: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    // screen_record
    fps: typebox_1.Type.Optional(typebox_1.Type.Number()),
    screenIndex: typebox_1.Type.Optional(typebox_1.Type.Number()),
    outPath: typebox_1.Type.Optional(typebox_1.Type.String()),
    // location_get
    maxAgeMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
    locationTimeoutMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
    desiredAccuracy: (0, typebox_js_1.optionalStringEnum)(LOCATION_ACCURACY),
    // notifications_action
    notificationAction: (0, typebox_js_1.optionalStringEnum)(NOTIFICATIONS_ACTIONS),
    notificationKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    notificationReplyText: typebox_1.Type.Optional(typebox_1.Type.String()),
    // invoke
    invokeCommand: typebox_1.Type.Optional(typebox_1.Type.String()),
    invokeParamsJson: typebox_1.Type.Optional(typebox_1.Type.String()),
    invokeTimeoutMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
});
function createNodesTool(options) {
    const agentId = (0, agent_scope_js_1.resolveSessionAgentId)({
        sessionKey: options?.agentSessionKey,
        config: options?.config,
    });
    const imageSanitization = (0, image_sanitization_js_1.resolveImageSanitizationLimits)(options?.config);
    return {
        label: "Nodes",
        name: "nodes",
        ownerOnly: (0, owner_only_tools_js_1.isOpenClawOwnerOnlyCoreToolName)("nodes"),
        description: "Discover and control paired nodes (status/describe/pairing/notify/camera/photos/screen/location/notifications/invoke).",
        parameters: NodesToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const action = (0, common_js_1.readStringParam)(params, "action", { required: true });
            const gatewayOpts = (0, gateway_js_1.readGatewayCallOptions)(params);
            try {
                switch (action) {
                    case "status":
                        return (0, common_js_1.jsonResult)(await (0, gateway_js_1.callGatewayTool)("node.list", gatewayOpts, {}));
                    case "describe": {
                        const node = (0, common_js_1.readStringParam)(params, "node", { required: true });
                        const nodeId = await (0, nodes_utils_js_1.resolveNodeId)(gatewayOpts, node);
                        return (0, common_js_1.jsonResult)(await (0, gateway_js_1.callGatewayTool)("node.describe", gatewayOpts, { nodeId }));
                    }
                    case "pending":
                        return (0, common_js_1.jsonResult)(await (0, gateway_js_1.callGatewayTool)("node.pair.list", gatewayOpts, {}));
                    case "approve": {
                        const requestId = (0, common_js_1.readStringParam)(params, "requestId", {
                            required: true,
                        });
                        const scopes = await resolveNodePairApproveScopes(gatewayOpts, requestId);
                        return (0, common_js_1.jsonResult)(await (0, gateway_js_1.callGatewayTool)("node.pair.approve", gatewayOpts, {
                            requestId,
                        }, { scopes }));
                    }
                    case "reject": {
                        const requestId = (0, common_js_1.readStringParam)(params, "requestId", {
                            required: true,
                        });
                        return (0, common_js_1.jsonResult)(await (0, gateway_js_1.callGatewayTool)("node.pair.reject", gatewayOpts, {
                            requestId,
                        }));
                    }
                    case "notify": {
                        const node = (0, common_js_1.readStringParam)(params, "node", { required: true });
                        const title = typeof params.title === "string" ? params.title : "";
                        const body = typeof params.body === "string" ? params.body : "";
                        if (!title.trim() && !body.trim()) {
                            throw new Error("title or body required");
                        }
                        const nodeId = await (0, nodes_utils_js_1.resolveNodeId)(gatewayOpts, node);
                        await (0, gateway_js_1.callGatewayTool)("node.invoke", gatewayOpts, {
                            nodeId,
                            command: "system.notify",
                            params: {
                                title: title.trim() || undefined,
                                body: body.trim() || undefined,
                                sound: typeof params.sound === "string" ? params.sound : undefined,
                                priority: typeof params.priority === "string" ? params.priority : undefined,
                                delivery: typeof params.delivery === "string" ? params.delivery : undefined,
                            },
                            idempotencyKey: node_crypto_1.default.randomUUID(),
                        });
                        return (0, common_js_1.jsonResult)({ ok: true });
                    }
                    case "camera_snap": {
                        return await (0, nodes_tool_media_js_1.executeNodeMediaAction)({
                            action,
                            params,
                            gatewayOpts,
                            modelHasVision: options?.modelHasVision,
                            imageSanitization,
                        });
                    }
                    case "photos_latest": {
                        return await (0, nodes_tool_media_js_1.executeNodeMediaAction)({
                            action,
                            params,
                            gatewayOpts,
                            modelHasVision: options?.modelHasVision,
                            imageSanitization,
                        });
                    }
                    case "camera_list":
                    case "notifications_list":
                    case "device_status":
                    case "device_info":
                    case "device_permissions":
                    case "device_health": {
                        return await (0, nodes_tool_commands_js_1.executeNodeCommandAction)({
                            action: action,
                            input: params,
                            gatewayOpts,
                            allowMediaInvokeCommands: options?.allowMediaInvokeCommands,
                            mediaInvokeActions: nodes_tool_media_js_1.MEDIA_INVOKE_ACTIONS,
                        });
                    }
                    case "notifications_action": {
                        return await (0, nodes_tool_commands_js_1.executeNodeCommandAction)({
                            action,
                            input: params,
                            gatewayOpts,
                            allowMediaInvokeCommands: options?.allowMediaInvokeCommands,
                            mediaInvokeActions: nodes_tool_media_js_1.MEDIA_INVOKE_ACTIONS,
                        });
                    }
                    case "camera_clip": {
                        return await (0, nodes_tool_media_js_1.executeNodeMediaAction)({
                            action,
                            params,
                            gatewayOpts,
                            modelHasVision: options?.modelHasVision,
                            imageSanitization,
                        });
                    }
                    case "screen_record": {
                        return await (0, nodes_tool_media_js_1.executeNodeMediaAction)({
                            action,
                            params,
                            gatewayOpts,
                            modelHasVision: options?.modelHasVision,
                            imageSanitization,
                        });
                    }
                    case "location_get": {
                        return await (0, nodes_tool_commands_js_1.executeNodeCommandAction)({
                            action,
                            input: params,
                            gatewayOpts,
                            allowMediaInvokeCommands: options?.allowMediaInvokeCommands,
                            mediaInvokeActions: nodes_tool_media_js_1.MEDIA_INVOKE_ACTIONS,
                        });
                    }
                    case "invoke": {
                        return await (0, nodes_tool_commands_js_1.executeNodeCommandAction)({
                            action,
                            input: params,
                            gatewayOpts,
                            allowMediaInvokeCommands: options?.allowMediaInvokeCommands,
                            mediaInvokeActions: nodes_tool_media_js_1.MEDIA_INVOKE_ACTIONS,
                        });
                    }
                    default:
                        throw new Error(`Unknown action: ${action}`);
                }
            }
            catch (err) {
                const nodeLabel = typeof params.node === "string" && params.node.trim() ? params.node.trim() : "auto";
                const gatewayLabel = gatewayOpts.gatewayUrl && gatewayOpts.gatewayUrl.trim()
                    ? gatewayOpts.gatewayUrl.trim()
                    : "default";
                const agentLabel = agentId ?? "unknown";
                let message = (0, errors_js_1.formatErrorMessage)(err);
                if (action === "invoke" && isPairingRequiredMessage(message)) {
                    const requestId = extractPairingRequestId(message);
                    const approveHint = requestId
                        ? `Approve pairing request ${requestId} and retry.`
                        : "Approve the pending pairing request and retry.";
                    message = `pairing required before node invoke. ${approveHint}`;
                }
                throw new Error(`agent=${agentLabel} node=${nodeLabel} gateway=${gatewayLabel} action=${action}: ${message}`, { cause: err });
            }
        },
    };
}
