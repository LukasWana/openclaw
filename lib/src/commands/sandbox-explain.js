"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sandboxExplainCommand = sandboxExplainCommand;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const sandbox_js_1 = require("../agents/sandbox.js");
const tool_policy_js_1 = require("../agents/sandbox/tool-policy.js");
const registry_js_1 = require("../channels/registry.js");
const config_js_1 = require("../config/config.js");
const sessions_js_1 = require("../config/sessions.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const SANDBOX_DOCS_URL = "https://docs.openclaw.ai/sandbox";
function normalizeExplainSessionKey(params) {
    const raw = (params.session ?? "").trim();
    if (!raw) {
        return (0, sessions_js_1.resolveAgentMainSessionKey)({
            cfg: params.cfg,
            agentId: params.agentId,
        });
    }
    if (raw.includes(":")) {
        return raw;
    }
    if (raw === "global") {
        return "global";
    }
    return (0, session_key_js_1.buildAgentMainSessionKey)({
        agentId: params.agentId,
        mainKey: (0, session_key_js_1.normalizeMainKey)(raw),
    });
}
function inferProviderFromSessionKey(params) {
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(params.sessionKey);
    if (!parsed) {
        return undefined;
    }
    const rest = parsed.rest.trim();
    if (!rest) {
        return undefined;
    }
    const parts = rest.split(":").filter(Boolean);
    if (parts.length === 0) {
        return undefined;
    }
    const configuredMainKey = (0, session_key_js_1.normalizeMainKey)(params.cfg.session?.mainKey);
    if (parts[0] === configuredMainKey) {
        return undefined;
    }
    const candidate = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parts[0]);
    if (!candidate) {
        return undefined;
    }
    if (candidate === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL) {
        return message_channel_js_1.INTERNAL_MESSAGE_CHANNEL;
    }
    return (0, registry_js_1.normalizeAnyChannelId)(candidate) ?? undefined;
}
function resolveActiveChannel(params) {
    const storePath = (0, sessions_js_1.resolveStorePath)(params.cfg.session?.store, {
        agentId: params.agentId,
    });
    const store = (0, sessions_js_1.loadSessionStore)(storePath);
    const entry = store[params.sessionKey];
    const candidate = (entry?.lastChannel ??
        entry?.channel ??
        entry?.lastProvider ??
        entry?.provider ??
        "").trim();
    const normalizedCandidate = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(candidate);
    if (!normalizedCandidate) {
        return inferProviderFromSessionKey({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
        });
    }
    if (normalizedCandidate === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL) {
        return message_channel_js_1.INTERNAL_MESSAGE_CHANNEL;
    }
    const normalized = (0, registry_js_1.normalizeAnyChannelId)(normalizedCandidate);
    if (normalized) {
        return normalized;
    }
    return inferProviderFromSessionKey({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
    });
}
async function sandboxExplainCommand(opts, runtime) {
    const cfg = (0, config_js_1.loadConfig)();
    const defaultAgentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)((0, sessions_js_1.resolveMainSessionKey)(cfg));
    const resolvedAgentId = (0, session_key_js_1.normalizeAgentId)(opts.agent?.trim()
        ? opts.agent
        : opts.session?.trim()
            ? (0, session_key_js_1.resolveAgentIdFromSessionKey)(opts.session)
            : defaultAgentId);
    const sessionKey = normalizeExplainSessionKey({
        cfg,
        agentId: resolvedAgentId,
        session: opts.session,
    });
    const sandboxCfg = (0, sandbox_js_1.resolveSandboxConfigForAgent)(cfg, resolvedAgentId);
    const toolPolicy = (0, tool_policy_js_1.resolveSandboxToolPolicyForAgent)(cfg, resolvedAgentId);
    const mainSessionKey = (0, sessions_js_1.resolveAgentMainSessionKey)({
        cfg,
        agentId: resolvedAgentId,
    });
    const sessionIsSandboxed = sandboxCfg.mode === "all"
        ? true
        : sandboxCfg.mode === "off"
            ? false
            : sessionKey.trim() !== mainSessionKey.trim();
    const channel = resolveActiveChannel({
        cfg,
        agentId: resolvedAgentId,
        sessionKey,
    });
    const agentConfig = (0, agent_scope_js_1.resolveAgentConfig)(cfg, resolvedAgentId);
    const elevatedGlobal = cfg.tools?.elevated;
    const elevatedAgent = agentConfig?.tools?.elevated;
    const elevatedGlobalEnabled = elevatedGlobal?.enabled !== false;
    const elevatedAgentEnabled = elevatedAgent?.enabled !== false;
    const elevatedEnabled = elevatedGlobalEnabled && elevatedAgentEnabled;
    const globalAllow = channel ? elevatedGlobal?.allowFrom?.[channel] : undefined;
    const agentAllow = channel ? elevatedAgent?.allowFrom?.[channel] : undefined;
    const allowTokens = (values) => (values ?? []).map((v) => (0, string_coerce_js_1.normalizeStringifiedOptionalString)(v) ?? "").filter(Boolean);
    const globalAllowTokens = allowTokens(globalAllow);
    const agentAllowTokens = allowTokens(agentAllow);
    const elevatedAllowedByConfig = elevatedEnabled &&
        Boolean(channel) &&
        globalAllowTokens.length > 0 &&
        (elevatedAgent?.allowFrom ? agentAllowTokens.length > 0 : true);
    const elevatedAlwaysAllowedByConfig = elevatedAllowedByConfig &&
        globalAllowTokens.includes("*") &&
        (elevatedAgent?.allowFrom ? agentAllowTokens.includes("*") : true);
    const elevatedFailures = [];
    if (!elevatedGlobalEnabled) {
        elevatedFailures.push({ gate: "enabled", key: "tools.elevated.enabled" });
    }
    if (!elevatedAgentEnabled) {
        elevatedFailures.push({
            gate: "enabled",
            key: "agents.list[].tools.elevated.enabled",
        });
    }
    if (channel && globalAllowTokens.length === 0) {
        elevatedFailures.push({
            gate: "allowFrom",
            key: `tools.elevated.allowFrom.${channel}`,
        });
    }
    if (channel && elevatedAgent?.allowFrom && agentAllowTokens.length === 0) {
        elevatedFailures.push({
            gate: "allowFrom",
            key: `agents.list[].tools.elevated.allowFrom.${channel}`,
        });
    }
    const fixIt = [];
    if (sandboxCfg.mode !== "off") {
        fixIt.push("agents.defaults.sandbox.mode=off");
        fixIt.push("agents.list[].sandbox.mode=off");
    }
    fixIt.push("tools.sandbox.tools.allow");
    fixIt.push("tools.sandbox.tools.alsoAllow");
    fixIt.push("tools.sandbox.tools.deny");
    fixIt.push("agents.list[].tools.sandbox.tools.allow");
    fixIt.push("agents.list[].tools.sandbox.tools.alsoAllow");
    fixIt.push("agents.list[].tools.sandbox.tools.deny");
    fixIt.push("tools.elevated.enabled");
    if (channel) {
        fixIt.push(`tools.elevated.allowFrom.${channel}`);
    }
    const payload = {
        docsUrl: SANDBOX_DOCS_URL,
        agentId: resolvedAgentId,
        sessionKey,
        mainSessionKey,
        sandbox: {
            mode: sandboxCfg.mode,
            scope: sandboxCfg.scope,
            workspaceAccess: sandboxCfg.workspaceAccess,
            workspaceRoot: sandboxCfg.workspaceRoot,
            sessionIsSandboxed,
            tools: {
                allow: toolPolicy.allow,
                deny: toolPolicy.deny,
                sources: toolPolicy.sources,
            },
        },
        elevated: {
            enabled: elevatedEnabled,
            channel,
            allowedByConfig: elevatedAllowedByConfig,
            alwaysAllowedByConfig: elevatedAlwaysAllowedByConfig,
            allowFrom: {
                global: channel ? globalAllowTokens : undefined,
                agent: elevatedAgent?.allowFrom && channel ? agentAllowTokens : undefined,
            },
            failures: elevatedFailures,
        },
        fixIt,
    };
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, payload);
        return;
    }
    const rich = (0, theme_js_1.isRich)();
    const heading = (value) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, value);
    const key = (value) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, value);
    const value = (val) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.info, val);
    const ok = (val) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.success, val);
    const warn = (val) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.warn, val);
    const err = (val) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.error, val);
    const bool = (flag) => (flag ? ok("true") : err("false"));
    const lines = [];
    lines.push(heading("Effective sandbox:"));
    lines.push(`  ${key("agentId:")} ${value(payload.agentId)}`);
    lines.push(`  ${key("sessionKey:")} ${value(payload.sessionKey)}`);
    lines.push(`  ${key("mainSessionKey:")} ${value(payload.mainSessionKey)}`);
    lines.push(`  ${key("runtime:")} ${payload.sandbox.sessionIsSandboxed ? warn("sandboxed") : ok("direct")}`);
    lines.push(`  ${key("mode:")} ${value(payload.sandbox.mode)} ${key("scope:")} ${value(payload.sandbox.scope)}`);
    lines.push(`  ${key("workspaceAccess:")} ${value(payload.sandbox.workspaceAccess)} ${key("workspaceRoot:")} ${value(payload.sandbox.workspaceRoot)}`);
    lines.push("");
    lines.push(heading("Sandbox tool policy:"));
    lines.push(`  ${key(`allow (${payload.sandbox.tools.sources.allow.source}):`)} ${value(payload.sandbox.tools.allow.join(", ") || "(empty)")}`);
    lines.push(`  ${key(`deny  (${payload.sandbox.tools.sources.deny.source}):`)} ${value(payload.sandbox.tools.deny.join(", ") || "(empty)")}`);
    lines.push("");
    lines.push(heading("Elevated:"));
    lines.push(`  ${key("enabled:")} ${bool(payload.elevated.enabled)}`);
    lines.push(`  ${key("channel:")} ${value(payload.elevated.channel ?? "(unknown)")}`);
    lines.push(`  ${key("allowedByConfig:")} ${bool(payload.elevated.allowedByConfig)}`);
    if (payload.elevated.failures.length > 0) {
        lines.push(`  ${key("failing gates:")} ${warn(payload.elevated.failures.map((f) => `${f.gate} (${f.key})`).join(", "))}`);
    }
    if (payload.sandbox.mode === "non-main" && payload.sandbox.sessionIsSandboxed) {
        lines.push("");
        lines.push(`${warn("Hint:")} sandbox mode is non-main; use main session key to run direct: ${value(payload.mainSessionKey)}`);
    }
    lines.push("");
    lines.push(heading("Fix-it:"));
    for (const key of payload.fixIt) {
        lines.push(`  - ${key}`);
    }
    lines.push("");
    lines.push(`${key("Docs:")} ${(0, links_js_1.formatDocsLink)("/sandbox", "docs.openclaw.ai/sandbox")}`);
    runtime.log(`${lines.join("\n")}\n`);
}
