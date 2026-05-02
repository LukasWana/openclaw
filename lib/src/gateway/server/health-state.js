"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildGatewaySnapshot = buildGatewaySnapshot;
exports.getHealthCache = getHealthCache;
exports.getHealthVersion = getHealthVersion;
exports.incrementPresenceVersion = incrementPresenceVersion;
exports.getPresenceVersion = getPresenceVersion;
exports.setBroadcastHealthUpdate = setBroadcastHealthUpdate;
exports.refreshGatewayHealthSnapshot = refreshGatewayHealthSnapshot;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const health_js_1 = require("../../commands/health.js");
const config_js_1 = require("../../config/config.js");
const sessions_js_1 = require("../../config/sessions.js");
const system_presence_js_1 = require("../../infra/system-presence.js");
const update_startup_js_1 = require("../../infra/update-startup.js");
const session_key_js_1 = require("../../routing/session-key.js");
const auth_js_1 = require("../auth.js");
let presenceVersion = 1;
let healthVersion = 1;
let healthCache = null;
let healthRefresh = null;
let broadcastHealthUpdate = null;
function buildGatewaySnapshot(opts) {
    const cfg = (0, config_js_1.loadConfig)();
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const mainKey = (0, session_key_js_1.normalizeMainKey)(cfg.session?.mainKey);
    const mainSessionKey = (0, sessions_js_1.resolveMainSessionKey)(cfg);
    const scope = cfg.session?.scope ?? "per-sender";
    const presence = (0, system_presence_js_1.listSystemPresence)();
    const uptimeMs = Math.round(process.uptime() * 1000);
    const updateAvailable = (0, update_startup_js_1.getUpdateAvailable)() ?? undefined;
    // Health is async; caller should await getHealthSnapshot and replace later if needed.
    const emptyHealth = {};
    const snapshot = {
        presence,
        health: emptyHealth,
        stateVersion: { presence: presenceVersion, health: healthVersion },
        uptimeMs,
        sessionDefaults: {
            defaultAgentId,
            mainKey,
            mainSessionKey,
            scope,
        },
        updateAvailable,
    };
    if (opts?.includeSensitive === true) {
        const auth = (0, auth_js_1.resolveGatewayAuth)({ authConfig: cfg.gateway?.auth, env: process.env });
        // Surface resolved paths only to admin callers that already have broader gateway access.
        snapshot.configPath = (0, config_js_1.createConfigIO)().configPath;
        snapshot.stateDir = config_js_1.STATE_DIR;
        snapshot.authMode = auth.mode;
    }
    return snapshot;
}
function getHealthCache() {
    return healthCache;
}
function getHealthVersion() {
    return healthVersion;
}
function incrementPresenceVersion() {
    presenceVersion += 1;
    return presenceVersion;
}
function getPresenceVersion() {
    return presenceVersion;
}
function setBroadcastHealthUpdate(fn) {
    broadcastHealthUpdate = fn;
}
async function refreshGatewayHealthSnapshot(opts) {
    if (!healthRefresh) {
        healthRefresh = (async () => {
            const snap = await (0, health_js_1.getHealthSnapshot)({ probe: opts?.probe });
            healthCache = snap;
            healthVersion += 1;
            if (broadcastHealthUpdate) {
                broadcastHealthUpdate(snap);
            }
            return snap;
        })().finally(() => {
            healthRefresh = null;
        });
    }
    return healthRefresh;
}
