"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.coerceAuthProfileState = coerceAuthProfileState;
exports.mergeAuthProfileState = mergeAuthProfileState;
exports.loadPersistedAuthProfileState = loadPersistedAuthProfileState;
exports.buildPersistedAuthProfileState = buildPersistedAuthProfileState;
exports.savePersistedAuthProfileState = savePersistedAuthProfileState;
const node_fs_1 = __importDefault(require("node:fs"));
const json_file_js_1 = require("../../infra/json-file.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const constants_js_1 = require("./constants.js");
const paths_js_1 = require("./paths.js");
function normalizeAuthProfileOrder(raw) {
    if (!raw || typeof raw !== "object") {
        return undefined;
    }
    const normalized = Object.entries(raw).reduce((acc, [provider, value]) => {
        if (!Array.isArray(value)) {
            return acc;
        }
        const list = value.map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry) ?? "").filter(Boolean);
        if (list.length > 0) {
            acc[provider] = list;
        }
        return acc;
    }, {});
    return Object.keys(normalized).length > 0 ? normalized : undefined;
}
function coerceAuthProfileState(raw) {
    if (!raw || typeof raw !== "object") {
        return {};
    }
    const record = raw;
    return {
        order: normalizeAuthProfileOrder(record.order),
        lastGood: record.lastGood && typeof record.lastGood === "object"
            ? record.lastGood
            : undefined,
        usageStats: record.usageStats && typeof record.usageStats === "object"
            ? record.usageStats
            : undefined,
    };
}
function mergeAuthProfileState(base, override) {
    const mergeRecord = (left, right) => {
        if (!left && !right) {
            return undefined;
        }
        if (!left) {
            return { ...right };
        }
        if (!right) {
            return { ...left };
        }
        return { ...left, ...right };
    };
    return {
        order: mergeRecord(base.order, override.order),
        lastGood: mergeRecord(base.lastGood, override.lastGood),
        usageStats: mergeRecord(base.usageStats, override.usageStats),
    };
}
function loadPersistedAuthProfileState(agentDir) {
    return coerceAuthProfileState((0, json_file_js_1.loadJsonFile)((0, paths_js_1.resolveAuthStatePath)(agentDir)));
}
function buildPersistedAuthProfileState(store) {
    const state = coerceAuthProfileState(store);
    if (!state.order && !state.lastGood && !state.usageStats) {
        return null;
    }
    return {
        version: constants_js_1.AUTH_STORE_VERSION,
        ...(state.order ? { order: state.order } : {}),
        ...(state.lastGood ? { lastGood: state.lastGood } : {}),
        ...(state.usageStats ? { usageStats: state.usageStats } : {}),
    };
}
function savePersistedAuthProfileState(store, agentDir) {
    const payload = buildPersistedAuthProfileState(store);
    const statePath = (0, paths_js_1.resolveAuthStatePath)(agentDir);
    if (!payload) {
        try {
            node_fs_1.default.unlinkSync(statePath);
        }
        catch (error) {
            if (error?.code !== "ENOENT") {
                throw error;
            }
        }
        return null;
    }
    (0, json_file_js_1.saveJsonFile)(statePath, payload);
    return payload;
}
