"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildGatewayReloadPlan = buildGatewayReloadPlan;
const index_js_1 = require("../channels/plugins/index.js");
const runtime_js_1 = require("../plugins/runtime.js");
const BASE_RELOAD_RULES = [
    { prefix: "gateway.remote", kind: "none" },
    { prefix: "gateway.reload", kind: "none" },
    {
        prefix: "gateway.channelHealthCheckMinutes",
        kind: "hot",
        actions: ["restart-health-monitor"],
    },
    {
        prefix: "gateway.channelStaleEventThresholdMinutes",
        kind: "hot",
        actions: ["restart-health-monitor"],
    },
    {
        prefix: "gateway.channelMaxRestartsPerHour",
        kind: "hot",
        actions: ["restart-health-monitor"],
    },
    // Stuck-session warning threshold is read by the diagnostics heartbeat loop.
    { prefix: "diagnostics.stuckSessionWarnMs", kind: "none" },
    { prefix: "hooks.gmail", kind: "hot", actions: ["restart-gmail-watcher"] },
    { prefix: "hooks", kind: "hot", actions: ["reload-hooks"] },
    {
        prefix: "agents.defaults.heartbeat",
        kind: "hot",
        actions: ["restart-heartbeat"],
    },
    {
        prefix: "agents.defaults.models",
        kind: "hot",
        actions: ["restart-heartbeat"],
    },
    {
        prefix: "agents.defaults.model",
        kind: "hot",
        actions: ["restart-heartbeat"],
    },
    {
        prefix: "models",
        kind: "hot",
        actions: ["restart-heartbeat"],
    },
    {
        prefix: "agents.list",
        kind: "hot",
        actions: ["restart-heartbeat"],
    },
    { prefix: "agent.heartbeat", kind: "hot", actions: ["restart-heartbeat"] },
    { prefix: "cron", kind: "hot", actions: ["restart-cron"] },
];
const BASE_RELOAD_RULES_TAIL = [
    { prefix: "meta", kind: "none" },
    { prefix: "identity", kind: "none" },
    { prefix: "wizard", kind: "none" },
    { prefix: "logging", kind: "none" },
    { prefix: "agents", kind: "none" },
    { prefix: "tools", kind: "none" },
    { prefix: "bindings", kind: "none" },
    { prefix: "audio", kind: "none" },
    { prefix: "agent", kind: "none" },
    { prefix: "routing", kind: "none" },
    { prefix: "messages", kind: "none" },
    { prefix: "session", kind: "none" },
    { prefix: "talk", kind: "none" },
    { prefix: "skills", kind: "none" },
    { prefix: "secrets", kind: "none" },
    { prefix: "plugins", kind: "restart" },
    { prefix: "ui", kind: "none" },
    { prefix: "gateway", kind: "restart" },
    { prefix: "discovery", kind: "restart" },
    { prefix: "canvasHost", kind: "restart" },
];
let cachedReloadRules = null;
let cachedRegistry = null;
function listReloadRules() {
    const registry = (0, runtime_js_1.getActivePluginRegistry)();
    if (registry !== cachedRegistry) {
        cachedReloadRules = null;
        cachedRegistry = registry;
    }
    if (cachedReloadRules) {
        return cachedReloadRules;
    }
    // Channel docking: plugins contribute hot reload/no-op prefixes here.
    const channelReloadRules = (0, index_js_1.listChannelPlugins)().flatMap((plugin) => [
        ...(plugin.reload?.configPrefixes ?? []).map((prefix) => ({
            prefix,
            kind: "hot",
            actions: [`restart-channel:${plugin.id}`],
        })),
        ...(plugin.reload?.noopPrefixes ?? []).map((prefix) => ({
            prefix,
            kind: "none",
        })),
    ]);
    const pluginReloadRules = (registry?.reloads ?? []).flatMap((entry) => [
        ...(entry.registration.restartPrefixes ?? []).map((prefix) => ({
            prefix,
            kind: "restart",
        })),
        ...(entry.registration.hotPrefixes ?? []).map((prefix) => ({
            prefix,
            kind: "hot",
        })),
        ...(entry.registration.noopPrefixes ?? []).map((prefix) => ({
            prefix,
            kind: "none",
        })),
    ]);
    const rules = [
        ...BASE_RELOAD_RULES,
        ...pluginReloadRules,
        ...channelReloadRules,
        ...BASE_RELOAD_RULES_TAIL,
    ];
    cachedReloadRules = rules;
    return rules;
}
function matchRule(path) {
    for (const rule of listReloadRules()) {
        if (path === rule.prefix || path.startsWith(`${rule.prefix}.`)) {
            return rule;
        }
    }
    return null;
}
function buildGatewayReloadPlan(changedPaths) {
    const plan = {
        changedPaths,
        restartGateway: false,
        restartReasons: [],
        hotReasons: [],
        reloadHooks: false,
        restartGmailWatcher: false,
        restartCron: false,
        restartHeartbeat: false,
        restartHealthMonitor: false,
        restartChannels: new Set(),
        noopPaths: [],
    };
    const applyAction = (action) => {
        if (action.startsWith("restart-channel:")) {
            const channel = action.slice("restart-channel:".length);
            plan.restartChannels.add(channel);
            return;
        }
        switch (action) {
            case "reload-hooks":
                plan.reloadHooks = true;
                break;
            case "restart-gmail-watcher":
                plan.restartGmailWatcher = true;
                break;
            case "restart-cron":
                plan.restartCron = true;
                break;
            case "restart-heartbeat":
                plan.restartHeartbeat = true;
                break;
            case "restart-health-monitor":
                plan.restartHealthMonitor = true;
                break;
            default:
                break;
        }
    };
    for (const path of changedPaths) {
        const rule = matchRule(path);
        if (!rule) {
            plan.restartGateway = true;
            plan.restartReasons.push(path);
            continue;
        }
        if (rule.kind === "restart") {
            plan.restartGateway = true;
            plan.restartReasons.push(path);
            continue;
        }
        if (rule.kind === "none") {
            plan.noopPaths.push(path);
            continue;
        }
        plan.hotReasons.push(path);
        for (const action of rule.actions ?? []) {
            applyAction(action);
        }
    }
    if (plan.restartGmailWatcher) {
        plan.reloadHooks = true;
    }
    return plan;
}
