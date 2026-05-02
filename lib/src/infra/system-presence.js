"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSystemPresence = updateSystemPresence;
exports.upsertPresence = upsertPresence;
exports.listSystemPresence = listSystemPresence;
const node_child_process_1 = require("node:child_process");
const node_os_1 = __importDefault(require("node:os"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const version_js_1 = require("../version.js");
const network_discovery_display_js_1 = require("./network-discovery-display.js");
const entries = new Map();
const TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_ENTRIES = 200;
function normalizePresenceKey(key) {
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(key);
}
function resolvePrimaryIPv4() {
    return (0, network_discovery_display_js_1.pickBestEffortPrimaryLanIPv4)() ?? node_os_1.default.hostname();
}
function initSelfPresence() {
    const host = node_os_1.default.hostname();
    const ip = resolvePrimaryIPv4() ?? undefined;
    const version = (0, version_js_1.resolveRuntimeServiceVersion)(process.env);
    const modelIdentifier = (() => {
        const p = node_os_1.default.platform();
        if (p === "darwin") {
            const res = (0, node_child_process_1.spawnSync)("sysctl", ["-n", "hw.model"], {
                encoding: "utf-8",
            });
            const out = (0, string_coerce_js_1.normalizeOptionalString)(res.stdout) ?? "";
            return out.length > 0 ? out : undefined;
        }
        return node_os_1.default.arch();
    })();
    const macOSVersion = () => {
        const res = (0, node_child_process_1.spawnSync)("sw_vers", ["-productVersion"], {
            encoding: "utf-8",
        });
        const out = (0, string_coerce_js_1.normalizeOptionalString)(res.stdout) ?? "";
        return out.length > 0 ? out : node_os_1.default.release();
    };
    const platform = (() => {
        const p = node_os_1.default.platform();
        const rel = node_os_1.default.release();
        if (p === "darwin") {
            return `macos ${macOSVersion()}`;
        }
        if (p === "win32") {
            return `windows ${rel}`;
        }
        return `${p} ${rel}`;
    })();
    const deviceFamily = (() => {
        const p = node_os_1.default.platform();
        if (p === "darwin") {
            return "Mac";
        }
        if (p === "win32") {
            return "Windows";
        }
        if (p === "linux") {
            return "Linux";
        }
        return p;
    })();
    const text = `Gateway: ${host}${ip ? ` (${ip})` : ""} · app ${version} · mode gateway · reason self`;
    const selfEntry = {
        host,
        ip,
        version,
        platform,
        deviceFamily,
        modelIdentifier,
        mode: "gateway",
        reason: "self",
        text,
        ts: Date.now(),
    };
    const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(host);
    entries.set(key, selfEntry);
}
function ensureSelfPresence() {
    // If the map was somehow cleared (e.g., hot reload or a new worker spawn that
    // skipped module evaluation), re-seed with a local entry so UIs always show
    // at least the current gateway.
    if (entries.size === 0) {
        initSelfPresence();
    }
}
function touchSelfPresence() {
    const host = node_os_1.default.hostname();
    const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(host);
    const existing = entries.get(key);
    if (existing) {
        entries.set(key, { ...existing, ts: Date.now() });
    }
    else {
        initSelfPresence();
    }
}
initSelfPresence();
function parsePresence(text) {
    const trimmed = text.trim();
    const pattern = /Node:\s*([^ (]+)\s*\(([^)]+)\)\s*·\s*app\s*([^·]+?)\s*·\s*last input\s*([0-9]+)s ago\s*·\s*mode\s*([^·]+?)\s*·\s*reason\s*(.+)$/i;
    const match = trimmed.match(pattern);
    if (!match) {
        return { text: trimmed, ts: Date.now() };
    }
    const [, host, ip, version, lastInputStr, mode, reasonRaw] = match;
    const lastInputSeconds = Number.parseInt(lastInputStr, 10);
    const reason = reasonRaw.trim();
    return {
        host: host.trim(),
        ip: ip.trim(),
        version: version.trim(),
        lastInputSeconds: Number.isFinite(lastInputSeconds) ? lastInputSeconds : undefined,
        mode: mode.trim(),
        reason,
        text: trimmed,
        ts: Date.now(),
    };
}
function mergeStringList(...values) {
    const out = new Set();
    for (const list of values) {
        if (!Array.isArray(list)) {
            continue;
        }
        for (const item of list) {
            const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(item) ?? "";
            if (trimmed) {
                out.add(trimmed);
            }
        }
    }
    return out.size > 0 ? [...out] : undefined;
}
function updateSystemPresence(payload) {
    ensureSelfPresence();
    const parsed = parsePresence(payload.text);
    const key = normalizePresenceKey(payload.deviceId) ||
        normalizePresenceKey(payload.instanceId) ||
        normalizePresenceKey(parsed.instanceId) ||
        normalizePresenceKey(parsed.host) ||
        parsed.ip ||
        parsed.text.slice(0, 64) ||
        (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_os_1.default.hostname());
    const hadExisting = entries.has(key);
    const existing = entries.get(key) ?? {};
    const merged = {
        ...existing,
        ...parsed,
        host: payload.host ?? parsed.host ?? existing.host,
        ip: payload.ip ?? parsed.ip ?? existing.ip,
        version: payload.version ?? parsed.version ?? existing.version,
        platform: payload.platform ?? existing.platform,
        deviceFamily: payload.deviceFamily ?? existing.deviceFamily,
        modelIdentifier: payload.modelIdentifier ?? existing.modelIdentifier,
        mode: payload.mode ?? parsed.mode ?? existing.mode,
        lastInputSeconds: payload.lastInputSeconds ?? parsed.lastInputSeconds ?? existing.lastInputSeconds,
        reason: payload.reason ?? parsed.reason ?? existing.reason,
        deviceId: payload.deviceId ?? existing.deviceId,
        roles: mergeStringList(existing.roles, payload.roles),
        scopes: mergeStringList(existing.scopes, payload.scopes),
        instanceId: payload.instanceId ?? parsed.instanceId ?? existing.instanceId,
        text: payload.text || parsed.text || existing.text,
        ts: Date.now(),
    };
    entries.set(key, merged);
    const trackKeys = ["host", "ip", "version", "mode", "reason"];
    const changes = {};
    const changedKeys = [];
    for (const k of trackKeys) {
        const prev = existing[k];
        const next = merged[k];
        if (prev !== next) {
            changes[k] = next;
            changedKeys.push(k);
        }
    }
    return {
        key,
        previous: hadExisting ? existing : undefined,
        next: merged,
        changes,
        changedKeys,
    };
}
function upsertPresence(key, presence) {
    ensureSelfPresence();
    const normalizedKey = normalizePresenceKey(key) ?? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_os_1.default.hostname());
    const existing = entries.get(normalizedKey) ?? {};
    const roles = mergeStringList(existing.roles, presence.roles);
    const scopes = mergeStringList(existing.scopes, presence.scopes);
    const merged = {
        ...existing,
        ...presence,
        roles,
        scopes,
        ts: Date.now(),
        text: presence.text ||
            existing.text ||
            `Node: ${presence.host ?? existing.host ?? "unknown"} · mode ${presence.mode ?? existing.mode ?? "unknown"}`,
    };
    entries.set(normalizedKey, merged);
}
function listSystemPresence() {
    ensureSelfPresence();
    // prune expired
    const now = Date.now();
    for (const [k, v] of entries) {
        if (now - v.ts > TTL_MS) {
            entries.delete(k);
        }
    }
    // enforce max size (LRU by ts)
    if (entries.size > MAX_ENTRIES) {
        const sorted = [...entries.entries()].toSorted((a, b) => a[1].ts - b[1].ts);
        const toDrop = entries.size - MAX_ENTRIES;
        for (let i = 0; i < toDrop; i++) {
            entries.delete(sorted[i][0]);
        }
    }
    touchSelfPresence();
    return [...entries.values()].toSorted((a, b) => b.ts - a.ts);
}
