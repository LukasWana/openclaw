"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cliCommandCatalog = void 0;
exports.cliCommandCatalog = [
    { commandPath: ["agent"], policy: { loadPlugins: "always" } },
    { commandPath: ["message"], policy: { loadPlugins: "always" } },
    { commandPath: ["channels"], policy: { loadPlugins: "always" } },
    { commandPath: ["directory"], policy: { loadPlugins: "always" } },
    { commandPath: ["agents"], policy: { loadPlugins: "always" } },
    { commandPath: ["configure"], policy: { loadPlugins: "always" } },
    {
        commandPath: ["status"],
        policy: {
            loadPlugins: "text-only",
            routeConfigGuard: "when-suppressed",
            ensureCliPath: false,
        },
        route: { id: "status", preloadPlugins: true },
    },
    {
        commandPath: ["health"],
        policy: { loadPlugins: "text-only", ensureCliPath: false },
        route: { id: "health", preloadPlugins: true },
    },
    {
        commandPath: ["gateway", "status"],
        exact: true,
        policy: { routeConfigGuard: "always" },
        route: { id: "gateway-status" },
    },
    {
        commandPath: ["sessions"],
        exact: true,
        policy: { ensureCliPath: false },
        route: { id: "sessions" },
    },
    {
        commandPath: ["agents", "list"],
        route: { id: "agents-list" },
    },
    {
        commandPath: ["config", "get"],
        exact: true,
        policy: { ensureCliPath: false },
        route: { id: "config-get" },
    },
    {
        commandPath: ["config", "unset"],
        exact: true,
        policy: { ensureCliPath: false },
        route: { id: "config-unset" },
    },
    {
        commandPath: ["models", "list"],
        exact: true,
        policy: { ensureCliPath: false },
        route: { id: "models-list" },
    },
    {
        commandPath: ["models", "status"],
        exact: true,
        policy: { ensureCliPath: false },
        route: { id: "models-status" },
    },
    { commandPath: ["backup"], policy: { bypassConfigGuard: true } },
    { commandPath: ["doctor"], policy: { bypassConfigGuard: true } },
    {
        commandPath: ["completion"],
        policy: {
            bypassConfigGuard: true,
            hideBanner: true,
        },
    },
    { commandPath: ["secrets"], policy: { bypassConfigGuard: true } },
    { commandPath: ["update"], policy: { hideBanner: true } },
    {
        commandPath: ["config", "validate"],
        exact: true,
        policy: { bypassConfigGuard: true },
    },
    {
        commandPath: ["config", "schema"],
        exact: true,
        policy: { bypassConfigGuard: true },
    },
    {
        commandPath: ["plugins", "update"],
        exact: true,
        policy: { hideBanner: true },
    },
    {
        commandPath: ["onboard"],
        exact: true,
        policy: { loadPlugins: "never" },
    },
    {
        commandPath: ["channels", "add"],
        exact: true,
        policy: { loadPlugins: "never" },
    },
];
