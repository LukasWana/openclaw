"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defineLegacyConfigMigration = exports.ensureAgentEntry = exports.resolveDefaultAgentIdFromRaw = exports.getAgentsList = exports.mapLegacyAudioTranscription = exports.mergeMissing = exports.ensureRecord = exports.getRecord = exports.isRecord = void 0;
const exec_safety_js_1 = require("../infra/exec-safety.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
Object.defineProperty(exports, "isRecord", { enumerable: true, get: function () { return utils_js_1.isRecord; } });
const prototype_keys_js_1 = require("./prototype-keys.js");
const getRecord = (value) => (0, utils_js_1.isRecord)(value) ? value : null;
exports.getRecord = getRecord;
const ensureRecord = (root, key) => {
    const existing = root[key];
    if ((0, utils_js_1.isRecord)(existing)) {
        return existing;
    }
    const next = {};
    root[key] = next;
    return next;
};
exports.ensureRecord = ensureRecord;
const mergeMissing = (target, source) => {
    for (const [key, value] of Object.entries(source)) {
        if (value === undefined || (0, prototype_keys_js_1.isBlockedObjectKey)(key)) {
            continue;
        }
        const existing = target[key];
        if (existing === undefined) {
            target[key] = value;
            continue;
        }
        if ((0, utils_js_1.isRecord)(existing) && (0, utils_js_1.isRecord)(value)) {
            (0, exports.mergeMissing)(existing, value);
        }
    }
};
exports.mergeMissing = mergeMissing;
const mapLegacyAudioTranscription = (value) => {
    const transcriber = (0, exports.getRecord)(value);
    const command = Array.isArray(transcriber?.command) ? transcriber?.command : null;
    if (!command || command.length === 0) {
        return null;
    }
    if (typeof command[0] !== "string") {
        return null;
    }
    if (!command.every((part) => typeof part === "string")) {
        return null;
    }
    const rawExecutable = command[0].trim();
    if (!rawExecutable) {
        return null;
    }
    if (!(0, exec_safety_js_1.isSafeExecutableValue)(rawExecutable)) {
        return null;
    }
    const args = command.slice(1);
    const timeoutSeconds = typeof transcriber?.timeoutSeconds === "number" ? transcriber?.timeoutSeconds : undefined;
    const result = { command: rawExecutable, type: "cli" };
    if (args.length > 0) {
        result.args = args;
    }
    if (timeoutSeconds !== undefined) {
        result.timeoutSeconds = timeoutSeconds;
    }
    return result;
};
exports.mapLegacyAudioTranscription = mapLegacyAudioTranscription;
const getAgentsList = (agents) => {
    const list = agents?.list;
    return Array.isArray(list) ? list : [];
};
exports.getAgentsList = getAgentsList;
const resolveDefaultAgentIdFromRaw = (raw) => {
    const agents = (0, exports.getRecord)(raw.agents);
    const list = (0, exports.getAgentsList)(agents);
    const defaultEntry = list.find((entry) => (0, utils_js_1.isRecord)(entry) &&
        entry.default === true &&
        typeof entry.id === "string" &&
        (0, string_coerce_js_1.normalizeOptionalString)(entry.id) !== undefined);
    if (defaultEntry) {
        return (0, string_coerce_js_1.normalizeOptionalString)(defaultEntry.id) ?? "main";
    }
    const routing = (0, exports.getRecord)(raw.routing);
    const routingDefault = (0, string_coerce_js_1.normalizeOptionalString)(routing?.defaultAgentId) ?? "";
    if (routingDefault) {
        return routingDefault;
    }
    const firstEntry = list.find((entry) => (0, utils_js_1.isRecord)(entry) && (0, string_coerce_js_1.normalizeOptionalString)(entry.id) !== undefined);
    if (firstEntry) {
        return (0, string_coerce_js_1.normalizeOptionalString)(firstEntry.id) ?? "main";
    }
    return "main";
};
exports.resolveDefaultAgentIdFromRaw = resolveDefaultAgentIdFromRaw;
const ensureAgentEntry = (list, id) => {
    const normalized = id.trim();
    const existing = list.find((entry) => (0, utils_js_1.isRecord)(entry) && typeof entry.id === "string" && entry.id.trim() === normalized);
    if (existing) {
        return existing;
    }
    const created = { id: normalized };
    list.push(created);
    return created;
};
exports.ensureAgentEntry = ensureAgentEntry;
const defineLegacyConfigMigration = (migration) => migration;
exports.defineLegacyConfigMigration = defineLegacyConfigMigration;
