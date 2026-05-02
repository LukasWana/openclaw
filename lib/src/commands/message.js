"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.messageCommand = messageCommand;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const message_action_names_js_1 = require("../channels/plugins/message-action-names.js");
const command_config_resolution_js_1 = require("../cli/command-config-resolution.js");
const command_secret_targets_js_1 = require("../cli/command-secret-targets.js");
const message_secret_scope_js_1 = require("../cli/message-secret-scope.js");
const outbound_send_deps_js_1 = require("../cli/outbound-send-deps.js");
const progress_js_1 = require("../cli/progress.js");
const config_js_1 = require("../config/config.js");
const client_info_js_1 = require("../gateway/protocol/client-info.js");
const message_action_runner_js_1 = require("../infra/outbound/message-action-runner.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function buildMessageCliJson(result) {
    return {
        action: result.action,
        channel: result.channel,
        dryRun: result.dryRun,
        handledBy: result.handledBy,
        payload: result.payload,
    };
}
async function messageCommand(opts, deps, runtime) {
    const loadedRaw = (0, config_js_1.loadConfig)();
    const scope = (0, message_secret_scope_js_1.resolveMessageSecretScope)({
        channel: opts.channel,
        target: opts.target,
        targets: opts.targets,
        accountId: opts.accountId,
    });
    const scopedTargets = (0, command_secret_targets_js_1.getScopedChannelsCommandSecretTargets)({
        config: loadedRaw,
        channel: scope.channel,
        accountId: scope.accountId,
    });
    const { effectiveConfig: cfg } = await (0, command_config_resolution_js_1.resolveCommandConfigWithSecrets)({
        config: loadedRaw,
        commandName: "message",
        targetIds: scopedTargets.targetIds,
        ...(scopedTargets.allowedPaths ? { allowedPaths: scopedTargets.allowedPaths } : {}),
        runtime,
        autoEnable: true,
    });
    const rawAction = (0, string_coerce_js_1.normalizeOptionalString)(opts.action) ?? "";
    const actionInput = rawAction || "send";
    const normalizedActionInput = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(actionInput);
    const actionMatch = message_action_names_js_1.CHANNEL_MESSAGE_ACTION_NAMES.find((name) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(name) === normalizedActionInput);
    if (!actionMatch) {
        throw new Error(`Unknown message action: ${actionInput}`);
    }
    const action = actionMatch;
    const outboundDeps = (0, outbound_send_deps_js_1.createOutboundSendDeps)(deps);
    const senderIsOwner = typeof opts.senderIsOwner === "boolean" ? opts.senderIsOwner : true;
    const run = async () => await (0, message_action_runner_js_1.runMessageAction)({
        cfg,
        action,
        params: opts,
        deps: outboundDeps,
        agentId: (0, agent_scope_js_1.resolveDefaultAgentId)(cfg),
        senderIsOwner,
        gateway: {
            clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.CLI,
            mode: client_info_js_1.GATEWAY_CLIENT_MODES.CLI,
        },
    });
    const json = opts.json === true;
    const dryRun = opts.dryRun === true;
    const needsSpinner = !json && !dryRun && (action === "send" || action === "poll");
    const result = needsSpinner
        ? await (0, progress_js_1.withProgress)({
            label: action === "poll" ? "Sending poll..." : "Sending...",
            indeterminate: true,
            enabled: true,
        }, run)
        : await run();
    if (json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, buildMessageCliJson(result));
        return;
    }
    const { formatMessageCliText } = await Promise.resolve().then(() => __importStar(require("./message-format.js")));
    for (const line of formatMessageCliText(result)) {
        runtime.log(line);
    }
}
