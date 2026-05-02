"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeConfiguredMcpServers = normalizeConfiguredMcpServers;
exports.listConfiguredMcpServers = listConfiguredMcpServers;
exports.setConfiguredMcpServer = setConfiguredMcpServer;
exports.unsetConfiguredMcpServer = unsetConfiguredMcpServer;
const utils_js_1 = require("../utils.js");
const io_js_1 = require("./io.js");
const mutate_js_1 = require("./mutate.js");
const validation_js_1 = require("./validation.js");
function normalizeConfiguredMcpServers(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return {};
    }
    return Object.fromEntries(Object.entries(value)
        .filter(([, server]) => (0, utils_js_1.isRecord)(server))
        .map(([name, server]) => [name, { ...server }]));
}
async function listConfiguredMcpServers() {
    const snapshot = await (0, io_js_1.readSourceConfigSnapshot)();
    if (!snapshot.valid) {
        return {
            ok: false,
            path: snapshot.path,
            error: "Config file is invalid; fix it before using MCP config commands.",
        };
    }
    const sourceConfig = snapshot.sourceConfig ?? snapshot.resolved;
    return {
        ok: true,
        path: snapshot.path,
        config: structuredClone(sourceConfig),
        mcpServers: normalizeConfiguredMcpServers(sourceConfig.mcp?.servers),
        baseHash: snapshot.hash,
    };
}
async function setConfiguredMcpServer(params) {
    const name = params.name.trim();
    if (!name) {
        return { ok: false, path: "", error: "MCP server name is required." };
    }
    if (!(0, utils_js_1.isRecord)(params.server)) {
        return { ok: false, path: "", error: "MCP server config must be a JSON object." };
    }
    const loaded = await listConfiguredMcpServers();
    if (!loaded.ok) {
        return loaded;
    }
    const next = structuredClone(loaded.config);
    const servers = normalizeConfiguredMcpServers(next.mcp?.servers);
    servers[name] = { ...params.server };
    next.mcp = {
        ...next.mcp,
        servers,
    };
    const validated = (0, validation_js_1.validateConfigObjectWithPlugins)(next);
    if (!validated.ok) {
        const issue = validated.issues[0];
        return {
            ok: false,
            path: loaded.path,
            error: `Config invalid after MCP set (${issue.path}: ${issue.message}).`,
        };
    }
    await (0, mutate_js_1.replaceConfigFile)({
        nextConfig: validated.config,
        baseHash: loaded.baseHash,
    });
    return {
        ok: true,
        path: loaded.path,
        config: validated.config,
        mcpServers: servers,
    };
}
async function unsetConfiguredMcpServer(params) {
    const name = params.name.trim();
    if (!name) {
        return { ok: false, path: "", error: "MCP server name is required." };
    }
    const loaded = await listConfiguredMcpServers();
    if (!loaded.ok) {
        return loaded;
    }
    if (!Object.hasOwn(loaded.mcpServers, name)) {
        return {
            ok: true,
            path: loaded.path,
            config: loaded.config,
            mcpServers: loaded.mcpServers,
            removed: false,
        };
    }
    const next = structuredClone(loaded.config);
    const servers = normalizeConfiguredMcpServers(next.mcp?.servers);
    delete servers[name];
    if (Object.keys(servers).length > 0) {
        next.mcp = {
            ...next.mcp,
            servers,
        };
    }
    else if (next.mcp) {
        delete next.mcp.servers;
        if (Object.keys(next.mcp).length === 0) {
            delete next.mcp;
        }
    }
    const validated = (0, validation_js_1.validateConfigObjectWithPlugins)(next);
    if (!validated.ok) {
        const issue = validated.issues[0];
        return {
            ok: false,
            path: loaded.path,
            error: `Config invalid after MCP unset (${issue.path}: ${issue.message}).`,
        };
    }
    await (0, mutate_js_1.replaceConfigFile)({
        nextConfig: validated.config,
        baseHash: loaded.baseHash,
    });
    return {
        ok: true,
        path: loaded.path,
        config: validated.config,
        mcpServers: servers,
        removed: true,
    };
}
