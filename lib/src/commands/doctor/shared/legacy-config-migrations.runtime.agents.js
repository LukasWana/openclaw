"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_CONFIG_MIGRATIONS_RUNTIME_AGENTS = void 0;
const legacy_shared_js_1 = require("../../../config/legacy.shared.js");
const prototype_keys_js_1 = require("../../../config/prototype-keys.js");
const AGENT_HEARTBEAT_KEYS = new Set([
    "every",
    "activeHours",
    "model",
    "session",
    "includeReasoning",
    "target",
    "directPolicy",
    "to",
    "accountId",
    "prompt",
    "ackMaxChars",
    "suppressToolErrorWarnings",
    "lightContext",
    "isolatedSession",
]);
const CHANNEL_HEARTBEAT_KEYS = new Set(["showOk", "showAlerts", "useIndicator"]);
const MEMORY_SEARCH_RULE = {
    path: ["memorySearch"],
    message: 'top-level memorySearch was moved; use agents.defaults.memorySearch instead. Run "openclaw doctor --fix".',
};
const HEARTBEAT_RULE = {
    path: ["heartbeat"],
    message: "top-level heartbeat is not a valid config path; use agents.defaults.heartbeat (cadence/target/model settings) or channels.defaults.heartbeat (showOk/showAlerts/useIndicator).",
};
const LEGACY_SANDBOX_SCOPE_RULES = [
    {
        path: ["agents", "defaults", "sandbox"],
        message: 'agents.defaults.sandbox.perSession is legacy; use agents.defaults.sandbox.scope instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacySandboxPerSession(value),
    },
    {
        path: ["agents", "list"],
        message: 'agents.list[].sandbox.perSession is legacy; use agents.list[].sandbox.scope instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyAgentListSandboxPerSession(value),
    },
];
function sandboxScopeFromPerSession(perSession) {
    return perSession ? "session" : "shared";
}
function splitLegacyHeartbeat(legacyHeartbeat) {
    const agentHeartbeat = {};
    const channelHeartbeat = {};
    for (const [key, value] of Object.entries(legacyHeartbeat)) {
        if ((0, prototype_keys_js_1.isBlockedObjectKey)(key)) {
            continue;
        }
        if (CHANNEL_HEARTBEAT_KEYS.has(key)) {
            channelHeartbeat[key] = value;
            continue;
        }
        if (AGENT_HEARTBEAT_KEYS.has(key)) {
            agentHeartbeat[key] = value;
            continue;
        }
        agentHeartbeat[key] = value;
    }
    return {
        agentHeartbeat: Object.keys(agentHeartbeat).length > 0 ? agentHeartbeat : null,
        channelHeartbeat: Object.keys(channelHeartbeat).length > 0 ? channelHeartbeat : null,
    };
}
function mergeLegacyIntoDefaults(params) {
    const root = (0, legacy_shared_js_1.ensureRecord)(params.raw, params.rootKey);
    const defaults = (0, legacy_shared_js_1.ensureRecord)(root, "defaults");
    const existing = (0, legacy_shared_js_1.getRecord)(defaults[params.fieldKey]);
    if (!existing) {
        defaults[params.fieldKey] = params.legacyValue;
        params.changes.push(params.movedMessage);
    }
    else {
        const merged = structuredClone(existing);
        (0, legacy_shared_js_1.mergeMissing)(merged, params.legacyValue);
        defaults[params.fieldKey] = merged;
        params.changes.push(params.mergedMessage);
    }
    root.defaults = defaults;
    params.raw[params.rootKey] = root;
}
function hasLegacySandboxPerSession(value) {
    const sandbox = (0, legacy_shared_js_1.getRecord)(value);
    return Boolean(sandbox && Object.prototype.hasOwnProperty.call(sandbox, "perSession"));
}
function hasLegacyAgentListSandboxPerSession(value) {
    if (!Array.isArray(value)) {
        return false;
    }
    return value.some((agent) => hasLegacySandboxPerSession((0, legacy_shared_js_1.getRecord)(agent)?.sandbox));
}
function migrateLegacySandboxPerSession(sandbox, pathLabel, changes) {
    if (!Object.prototype.hasOwnProperty.call(sandbox, "perSession")) {
        return;
    }
    const rawPerSession = sandbox.perSession;
    if (typeof rawPerSession !== "boolean") {
        return;
    }
    if (sandbox.scope === undefined) {
        sandbox.scope = sandboxScopeFromPerSession(rawPerSession);
        changes.push(`Moved ${pathLabel}.perSession → ${pathLabel}.scope (${String(sandbox.scope)}).`);
    }
    else {
        changes.push(`Removed ${pathLabel}.perSession (${pathLabel}.scope already set).`);
    }
    delete sandbox.perSession;
}
exports.LEGACY_CONFIG_MIGRATIONS_RUNTIME_AGENTS = [
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "agents.sandbox.perSession->scope",
        describe: "Move legacy agent sandbox perSession aliases to sandbox.scope",
        legacyRules: LEGACY_SANDBOX_SCOPE_RULES,
        apply: (raw, changes) => {
            const agents = (0, legacy_shared_js_1.getRecord)(raw.agents);
            const defaults = (0, legacy_shared_js_1.getRecord)(agents?.defaults);
            const defaultSandbox = (0, legacy_shared_js_1.getRecord)(defaults?.sandbox);
            if (defaultSandbox) {
                migrateLegacySandboxPerSession(defaultSandbox, "agents.defaults.sandbox", changes);
            }
            if (!Array.isArray(agents?.list)) {
                return;
            }
            for (const [index, agent] of agents.list.entries()) {
                const sandbox = (0, legacy_shared_js_1.getRecord)((0, legacy_shared_js_1.getRecord)(agent)?.sandbox);
                if (!sandbox) {
                    continue;
                }
                migrateLegacySandboxPerSession(sandbox, `agents.list.${index}.sandbox`, changes);
            }
        },
    }),
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "memorySearch->agents.defaults.memorySearch",
        describe: "Move top-level memorySearch to agents.defaults.memorySearch",
        legacyRules: [MEMORY_SEARCH_RULE],
        apply: (raw, changes) => {
            const legacyMemorySearch = (0, legacy_shared_js_1.getRecord)(raw.memorySearch);
            if (!legacyMemorySearch) {
                return;
            }
            mergeLegacyIntoDefaults({
                raw,
                rootKey: "agents",
                fieldKey: "memorySearch",
                legacyValue: legacyMemorySearch,
                changes,
                movedMessage: "Moved memorySearch → agents.defaults.memorySearch.",
                mergedMessage: "Merged memorySearch → agents.defaults.memorySearch (filled missing fields from legacy; kept explicit agents.defaults values).",
            });
            delete raw.memorySearch;
        },
    }),
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "heartbeat->agents.defaults.heartbeat",
        describe: "Move top-level heartbeat to agents.defaults.heartbeat/channels.defaults.heartbeat",
        legacyRules: [HEARTBEAT_RULE],
        apply: (raw, changes) => {
            const legacyHeartbeat = (0, legacy_shared_js_1.getRecord)(raw.heartbeat);
            if (!legacyHeartbeat) {
                return;
            }
            const { agentHeartbeat, channelHeartbeat } = splitLegacyHeartbeat(legacyHeartbeat);
            if (agentHeartbeat) {
                mergeLegacyIntoDefaults({
                    raw,
                    rootKey: "agents",
                    fieldKey: "heartbeat",
                    legacyValue: agentHeartbeat,
                    changes,
                    movedMessage: "Moved heartbeat → agents.defaults.heartbeat.",
                    mergedMessage: "Merged heartbeat → agents.defaults.heartbeat (filled missing fields from legacy; kept explicit agents.defaults values).",
                });
            }
            if (channelHeartbeat) {
                mergeLegacyIntoDefaults({
                    raw,
                    rootKey: "channels",
                    fieldKey: "heartbeat",
                    legacyValue: channelHeartbeat,
                    changes,
                    movedMessage: "Moved heartbeat visibility → channels.defaults.heartbeat.",
                    mergedMessage: "Merged heartbeat visibility → channels.defaults.heartbeat (filled missing fields from legacy; kept explicit channels.defaults values).",
                });
            }
            if (!agentHeartbeat && !channelHeartbeat) {
                changes.push("Removed empty top-level heartbeat.");
            }
            delete raw.heartbeat;
        },
    }),
];
