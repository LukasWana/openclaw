"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleToolsInvokeHttpRequest = handleToolsInvokeHttpRequest;
const pi_tools_before_tool_call_js_1 = require("../agents/pi-tools.before-tool-call.js");
const pi_tools_js_1 = require("../agents/pi-tools.js");
const tool_catalog_js_1 = require("../agents/tool-catalog.js");
const tool_policy_js_1 = require("../agents/tool-policy.js");
const common_js_1 = require("../agents/tools/common.js");
const config_js_1 = require("../config/config.js");
const sessions_js_1 = require("../config/sessions.js");
const logger_js_1 = require("../logger.js");
const config_state_js_1 = require("../plugins/config-state.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const http_common_js_1 = require("./http-common.js");
const http_utils_js_1 = require("./http-utils.js");
const method_scopes_js_1 = require("./method-scopes.js");
const tool_resolution_js_1 = require("./tool-resolution.js");
const DEFAULT_BODY_BYTES = 2 * 1024 * 1024;
const MEMORY_TOOL_NAMES = new Set(["memory_search", "memory_get"]);
function resolveSessionKeyFromBody(body) {
    if (typeof body.sessionKey === "string" && body.sessionKey.trim()) {
        return body.sessionKey.trim();
    }
    return undefined;
}
function resolveMemoryToolDisableReasons(cfg) {
    if (!process.env.VITEST) {
        return [];
    }
    const reasons = [];
    const plugins = cfg.plugins;
    const slotRaw = plugins?.slots?.memory;
    const slotDisabled = slotRaw === null || (0, string_coerce_js_1.normalizeOptionalLowercaseString)(slotRaw) === "none";
    const pluginsDisabled = plugins?.enabled === false;
    const defaultDisabled = (0, config_state_js_1.isTestDefaultMemorySlotDisabled)(cfg);
    if (pluginsDisabled) {
        reasons.push("plugins.enabled=false");
    }
    if (slotDisabled) {
        reasons.push(slotRaw === null ? "plugins.slots.memory=null" : 'plugins.slots.memory="none"');
    }
    if (!pluginsDisabled && !slotDisabled && defaultDisabled) {
        reasons.push("memory plugin disabled by test default");
    }
    return reasons;
}
function mergeActionIntoArgsIfSupported(params) {
    const { toolSchema, action, args } = params;
    if (!action) {
        return args;
    }
    if (args.action !== undefined) {
        return args;
    }
    // TypeBox schemas are plain objects; many tools define an `action` property.
    const schemaObj = toolSchema;
    const hasAction = Boolean(schemaObj &&
        typeof schemaObj === "object" &&
        schemaObj.properties &&
        "action" in schemaObj.properties);
    if (!hasAction) {
        return args;
    }
    return { ...args, action };
}
function getErrorMessage(err) {
    if (err instanceof Error) {
        return err.message || String(err);
    }
    if (typeof err === "string") {
        return err;
    }
    return String(err);
}
function resolveToolInputErrorStatus(err) {
    if (err instanceof common_js_1.ToolInputError) {
        const status = err.status;
        return typeof status === "number" ? status : 400;
    }
    if (typeof err !== "object" || err === null || !("name" in err)) {
        return null;
    }
    const name = err.name;
    if (name !== "ToolInputError" && name !== "ToolAuthorizationError") {
        return null;
    }
    const status = err.status;
    if (typeof status === "number") {
        return status;
    }
    return name === "ToolAuthorizationError" ? 403 : 400;
}
async function handleToolsInvokeHttpRequest(req, res, opts) {
    let url;
    try {
        url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    }
    catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "bad_request", message: "Invalid request URL" }));
        return true;
    }
    if (url.pathname !== "/tools/invoke") {
        return false;
    }
    if (req.method !== "POST") {
        (0, http_common_js_1.sendMethodNotAllowed)(res, "POST");
        return true;
    }
    const cfg = (0, config_js_1.loadConfig)();
    const requestAuth = await (0, http_utils_js_1.authorizeGatewayHttpRequestOrReply)({
        req,
        res,
        auth: opts.auth,
        trustedProxies: opts.trustedProxies ?? cfg.gateway?.trustedProxies,
        allowRealIpFallback: opts.allowRealIpFallback ?? cfg.gateway?.allowRealIpFallback,
        rateLimiter: opts.rateLimiter,
    });
    if (!requestAuth) {
        return true;
    }
    // /tools/invoke intentionally uses the same shared-secret HTTP trust model as
    // the OpenAI-compatible APIs: token/password bearer auth is full operator
    // access for the gateway, not a narrower per-request scope boundary.
    const requestedScopes = (0, http_utils_js_1.resolveOpenAiCompatibleHttpOperatorScopes)(req, requestAuth);
    const scopeAuth = (0, method_scopes_js_1.authorizeOperatorScopesForMethod)("agent", requestedScopes);
    if (!scopeAuth.allowed) {
        (0, http_common_js_1.sendJson)(res, 403, {
            ok: false,
            error: {
                type: "forbidden",
                message: `missing scope: ${scopeAuth.missingScope}`,
            },
        });
        return true;
    }
    const bodyUnknown = await (0, http_common_js_1.readJsonBodyOrError)(req, res, opts.maxBodyBytes ?? DEFAULT_BODY_BYTES);
    if (bodyUnknown === undefined) {
        return true;
    }
    const body = (bodyUnknown ?? {});
    const toolName = (0, string_coerce_js_1.normalizeOptionalString)(body.tool) ?? "";
    if (!toolName) {
        (0, http_common_js_1.sendInvalidRequest)(res, "tools.invoke requires body.tool");
        return true;
    }
    if (process.env.VITEST && MEMORY_TOOL_NAMES.has(toolName)) {
        const reasons = resolveMemoryToolDisableReasons(cfg);
        if (reasons.length > 0) {
            const suffix = reasons.length > 0 ? ` (${reasons.join(", ")})` : "";
            (0, http_common_js_1.sendJson)(res, 400, {
                ok: false,
                error: {
                    type: "invalid_request",
                    message: `memory tools are disabled in tests${suffix}. ` +
                        'Enable by setting plugins.slots.memory="memory-core" (and ensure plugins.enabled is not false).',
                },
            });
            return true;
        }
    }
    const action = (0, string_coerce_js_1.normalizeOptionalString)(body.action);
    const argsRaw = body.args;
    const args = argsRaw && typeof argsRaw === "object" && !Array.isArray(argsRaw)
        ? argsRaw
        : {};
    const rawSessionKey = resolveSessionKeyFromBody(body);
    const sessionKey = !rawSessionKey || rawSessionKey === "main" ? (0, sessions_js_1.resolveMainSessionKey)(cfg) : rawSessionKey;
    // Resolve message channel/account hints (optional headers) for policy inheritance.
    const messageChannel = (0, message_channel_js_1.normalizeMessageChannel)((0, http_utils_js_1.getHeader)(req, "x-openclaw-message-channel") ?? "");
    const accountId = (0, string_coerce_js_1.normalizeOptionalString)((0, http_utils_js_1.getHeader)(req, "x-openclaw-account-id"));
    const agentTo = (0, string_coerce_js_1.normalizeOptionalString)((0, http_utils_js_1.getHeader)(req, "x-openclaw-message-to"));
    const agentThreadId = (0, string_coerce_js_1.normalizeOptionalString)((0, http_utils_js_1.getHeader)(req, "x-openclaw-thread-id"));
    // Owner semantics intentionally follow the same shared-secret HTTP contract
    // on this direct tool surface; SECURITY.md documents this as designed-as-is.
    // Computed before resolveGatewayScopedTools so the message tool is created
    // with the correct owner context and channel-action gates (e.g. Matrix set-profile)
    // work correctly for both owner and non-owner callers.
    const senderIsOwner = (0, http_utils_js_1.resolveOpenAiCompatibleHttpSenderIsOwner)(req, requestAuth);
    const { agentId, tools } = (0, tool_resolution_js_1.resolveGatewayScopedTools)({
        cfg,
        sessionKey,
        messageProvider: messageChannel ?? undefined,
        accountId,
        agentTo,
        agentThreadId,
        allowGatewaySubagentBinding: true,
        allowMediaInvokeCommands: true,
        surface: "http",
        disablePluginTools: (0, tool_catalog_js_1.isKnownCoreToolId)(toolName),
        senderIsOwner,
    });
    const gatewayFiltered = (0, tool_policy_js_1.applyOwnerOnlyToolPolicy)(tools, senderIsOwner);
    const tool = gatewayFiltered.find((t) => t.name === toolName);
    if (!tool) {
        (0, http_common_js_1.sendJson)(res, 404, {
            ok: false,
            error: { type: "not_found", message: `Tool not available: ${toolName}` },
        });
        return true;
    }
    try {
        const gatewayTool = tool;
        const toolCallId = `http-${Date.now()}`;
        const toolArgs = mergeActionIntoArgsIfSupported({
            toolSchema: gatewayTool.parameters,
            action,
            args,
        });
        const hookResult = await (0, pi_tools_before_tool_call_js_1.runBeforeToolCallHook)({
            toolName,
            params: toolArgs,
            toolCallId,
            ctx: {
                agentId,
                sessionKey,
                loopDetection: (0, pi_tools_js_1.resolveToolLoopDetectionConfig)({ cfg, agentId }),
            },
        });
        if (hookResult.blocked) {
            (0, http_common_js_1.sendJson)(res, 403, {
                ok: false,
                error: { type: "tool_call_blocked", message: hookResult.reason },
            });
            return true;
        }
        const result = await gatewayTool.execute?.(toolCallId, hookResult.params);
        (0, http_common_js_1.sendJson)(res, 200, { ok: true, result });
    }
    catch (err) {
        const inputStatus = resolveToolInputErrorStatus(err);
        if (inputStatus !== null) {
            (0, http_common_js_1.sendJson)(res, inputStatus, {
                ok: false,
                error: { type: "tool_error", message: getErrorMessage(err) || "invalid tool arguments" },
            });
            return true;
        }
        (0, logger_js_1.logWarn)(`tools-invoke: tool execution failed: ${String(err)}`);
        (0, http_common_js_1.sendJson)(res, 500, {
            ok: false,
            error: { type: "tool_error", message: "tool execution failed" },
        });
    }
    return true;
}
