"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NODE_READ_ACTION_COMMANDS = exports.BLOCKED_INVOKE_COMMANDS = void 0;
exports.executeNodeCommandAction = executeNodeCommandAction;
exports.invokeNodeCommandPayload = invokeNodeCommandPayload;
const node_crypto_1 = __importDefault(require("node:crypto"));
const parse_timeout_js_1 = require("../../cli/parse-timeout.js");
const errors_js_1 = require("../../infra/errors.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const common_js_1 = require("./common.js");
const gateway_js_1 = require("./gateway.js");
const nodes_utils_js_1 = require("./nodes-utils.js");
exports.BLOCKED_INVOKE_COMMANDS = new Set(["system.run", "system.run.prepare"]);
exports.NODE_READ_ACTION_COMMANDS = {
    camera_list: "camera.list",
    notifications_list: "notifications.list",
    device_status: "device.status",
    device_info: "device.info",
    device_permissions: "device.permissions",
    device_health: "device.health",
};
async function executeNodeCommandAction(params) {
    switch (params.action) {
        case "camera_list":
        case "notifications_list":
        case "device_status":
        case "device_info":
        case "device_permissions":
        case "device_health": {
            const node = (0, common_js_1.readStringParam)(params.input, "node", { required: true });
            const payloadRaw = await invokeNodeCommandPayload({
                gatewayOpts: params.gatewayOpts,
                node,
                command: exports.NODE_READ_ACTION_COMMANDS[params.action],
            });
            const payload = payloadRaw && typeof payloadRaw === "object" && payloadRaw !== null ? payloadRaw : {};
            return (0, common_js_1.jsonResult)(payload);
        }
        case "notifications_action": {
            const node = (0, common_js_1.readStringParam)(params.input, "node", { required: true });
            const notificationKey = (0, common_js_1.readStringParam)(params.input, "notificationKey", { required: true });
            const notificationAction = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.input.notificationAction);
            if (notificationAction !== "open" &&
                notificationAction !== "dismiss" &&
                notificationAction !== "reply") {
                throw new Error("notificationAction must be open|dismiss|reply");
            }
            const notificationReplyText = typeof params.input.notificationReplyText === "string"
                ? params.input.notificationReplyText.trim()
                : undefined;
            if (notificationAction === "reply" && !notificationReplyText) {
                throw new Error("notificationReplyText required when notificationAction=reply");
            }
            const payloadRaw = await invokeNodeCommandPayload({
                gatewayOpts: params.gatewayOpts,
                node,
                command: "notifications.actions",
                commandParams: {
                    key: notificationKey,
                    action: notificationAction,
                    replyText: notificationReplyText,
                },
            });
            const payload = payloadRaw && typeof payloadRaw === "object" && payloadRaw !== null ? payloadRaw : {};
            return (0, common_js_1.jsonResult)(payload);
        }
        case "location_get": {
            const node = (0, common_js_1.readStringParam)(params.input, "node", { required: true });
            const maxAgeMs = typeof params.input.maxAgeMs === "number" && Number.isFinite(params.input.maxAgeMs)
                ? params.input.maxAgeMs
                : undefined;
            const desiredAccuracy = params.input.desiredAccuracy === "coarse" ||
                params.input.desiredAccuracy === "balanced" ||
                params.input.desiredAccuracy === "precise"
                ? params.input.desiredAccuracy
                : undefined;
            const locationTimeoutMs = typeof params.input.locationTimeoutMs === "number" &&
                Number.isFinite(params.input.locationTimeoutMs)
                ? params.input.locationTimeoutMs
                : undefined;
            const payload = await invokeNodeCommandPayload({
                gatewayOpts: params.gatewayOpts,
                node,
                command: "location.get",
                commandParams: {
                    maxAgeMs,
                    desiredAccuracy,
                    timeoutMs: locationTimeoutMs,
                },
            });
            return (0, common_js_1.jsonResult)(payload);
        }
        case "invoke": {
            const node = (0, common_js_1.readStringParam)(params.input, "node", { required: true });
            const nodeId = await (0, nodes_utils_js_1.resolveNodeId)(params.gatewayOpts, node);
            const invokeCommand = (0, common_js_1.readStringParam)(params.input, "invokeCommand", { required: true });
            const invokeCommandNormalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(invokeCommand);
            if (exports.BLOCKED_INVOKE_COMMANDS.has(invokeCommandNormalized)) {
                throw new Error(`invokeCommand "${invokeCommand}" is reserved for shell execution; use exec with host=node instead`);
            }
            const dedicatedAction = params.mediaInvokeActions[invokeCommandNormalized];
            if (dedicatedAction && !params.allowMediaInvokeCommands) {
                throw new Error(`invokeCommand "${invokeCommand}" returns media payloads and is blocked to prevent base64 context bloat; use action="${dedicatedAction}"`);
            }
            const invokeParamsJson = typeof params.input.invokeParamsJson === "string"
                ? params.input.invokeParamsJson.trim()
                : "";
            let invokeParams = {};
            if (invokeParamsJson) {
                try {
                    invokeParams = JSON.parse(invokeParamsJson);
                }
                catch (err) {
                    const message = (0, errors_js_1.formatErrorMessage)(err);
                    throw new Error(`invokeParamsJson must be valid JSON: ${message}`, {
                        cause: err,
                    });
                }
            }
            const invokeTimeoutMs = (0, parse_timeout_js_1.parseTimeoutMs)(params.input.invokeTimeoutMs);
            const raw = await (0, gateway_js_1.callGatewayTool)("node.invoke", params.gatewayOpts, {
                nodeId,
                command: invokeCommand,
                params: invokeParams,
                timeoutMs: invokeTimeoutMs,
                idempotencyKey: node_crypto_1.default.randomUUID(),
            });
            return (0, common_js_1.jsonResult)(raw ?? {});
        }
    }
    throw new Error("Unsupported node command action");
}
async function invokeNodeCommandPayload(params) {
    const nodeId = await (0, nodes_utils_js_1.resolveNodeId)(params.gatewayOpts, params.node);
    const raw = await (0, gateway_js_1.callGatewayTool)("node.invoke", params.gatewayOpts, {
        nodeId,
        command: params.command,
        params: params.commandParams ?? {},
        idempotencyKey: node_crypto_1.default.randomUUID(),
    });
    return raw?.payload ?? {};
}
