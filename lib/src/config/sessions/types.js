"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_IDLE_MINUTES = exports.DEFAULT_RESET_TRIGGERS = exports.DEFAULT_RESET_TRIGGER = void 0;
exports.resolveSessionPluginStatusLines = resolveSessionPluginStatusLines;
exports.resolveSessionPluginTraceLines = resolveSessionPluginTraceLines;
exports.normalizeSessionRuntimeModelFields = normalizeSessionRuntimeModelFields;
exports.setSessionRuntimeModel = setSessionRuntimeModel;
exports.mergeSessionEntryWithPolicy = mergeSessionEntryWithPolicy;
exports.mergeSessionEntry = mergeSessionEntry;
exports.mergeSessionEntryPreserveActivity = mergeSessionEntryPreserveActivity;
exports.resolveFreshSessionTotalTokens = resolveFreshSessionTotalTokens;
exports.isSessionTotalTokensFresh = isSessionTotalTokensFresh;
const node_crypto_1 = __importDefault(require("node:crypto"));
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function isSessionPluginTraceLine(line) {
    const trimmed = line.trim();
    return trimmed.startsWith("🔎 ") || /(?:^|\s)(?:Debug|Trace):/.test(trimmed);
}
function resolveSessionPluginStatusLines(entry) {
    return Array.isArray(entry?.pluginDebugEntries)
        ? entry.pluginDebugEntries.flatMap((pluginEntry) => Array.isArray(pluginEntry?.lines)
            ? pluginEntry.lines.filter((line) => typeof line === "string" &&
                line.trim().length > 0 &&
                !isSessionPluginTraceLine(line))
            : [])
        : [];
}
function resolveSessionPluginTraceLines(entry) {
    return Array.isArray(entry?.pluginDebugEntries)
        ? entry.pluginDebugEntries.flatMap((pluginEntry) => Array.isArray(pluginEntry?.lines)
            ? pluginEntry.lines.filter((line) => typeof line === "string" &&
                line.trim().length > 0 &&
                isSessionPluginTraceLine(line))
            : [])
        : [];
}
function normalizeSessionRuntimeModelFields(entry) {
    const normalizedModel = (0, string_coerce_js_1.normalizeOptionalString)(entry.model);
    const normalizedProvider = (0, string_coerce_js_1.normalizeOptionalString)(entry.modelProvider);
    let next = entry;
    if (!normalizedModel) {
        if (entry.model !== undefined || entry.modelProvider !== undefined) {
            next = { ...next };
            delete next.model;
            delete next.modelProvider;
        }
        return next;
    }
    if (entry.model !== normalizedModel) {
        if (next === entry) {
            next = { ...next };
        }
        next.model = normalizedModel;
    }
    if (!normalizedProvider) {
        if (entry.modelProvider !== undefined) {
            if (next === entry) {
                next = { ...next };
            }
            delete next.modelProvider;
        }
        return next;
    }
    if (entry.modelProvider !== normalizedProvider) {
        if (next === entry) {
            next = { ...next };
        }
        next.modelProvider = normalizedProvider;
    }
    return next;
}
function setSessionRuntimeModel(entry, runtime) {
    const provider = runtime.provider.trim();
    const model = runtime.model.trim();
    if (!provider || !model) {
        return false;
    }
    entry.modelProvider = provider;
    entry.model = model;
    return true;
}
function resolveMergedUpdatedAt(existing, patch, options) {
    if (options?.policy === "preserve-activity" && existing) {
        return existing.updatedAt ?? patch.updatedAt ?? options.now ?? Date.now();
    }
    return Math.max(existing?.updatedAt ?? 0, patch.updatedAt ?? 0, options?.now ?? Date.now());
}
function mergeSessionEntryWithPolicy(existing, patch, options) {
    const sessionId = patch.sessionId ?? existing?.sessionId ?? node_crypto_1.default.randomUUID();
    const updatedAt = resolveMergedUpdatedAt(existing, patch, options);
    if (!existing) {
        return normalizeSessionRuntimeModelFields({ ...patch, sessionId, updatedAt });
    }
    const next = { ...existing, ...patch, sessionId, updatedAt };
    // Guard against stale provider carry-over when callers patch runtime model
    // without also patching runtime provider.
    if (Object.hasOwn(patch, "model") && !Object.hasOwn(patch, "modelProvider")) {
        const patchedModel = (0, string_coerce_js_1.normalizeOptionalString)(patch.model);
        const existingModel = (0, string_coerce_js_1.normalizeOptionalString)(existing.model);
        if (patchedModel && patchedModel !== existingModel) {
            delete next.modelProvider;
        }
    }
    return normalizeSessionRuntimeModelFields(next);
}
function mergeSessionEntry(existing, patch) {
    return mergeSessionEntryWithPolicy(existing, patch);
}
function mergeSessionEntryPreserveActivity(existing, patch) {
    return mergeSessionEntryWithPolicy(existing, patch, {
        policy: "preserve-activity",
    });
}
function resolveFreshSessionTotalTokens(entry) {
    const total = entry?.totalTokens;
    if (typeof total !== "number" || !Number.isFinite(total) || total < 0) {
        return undefined;
    }
    if (entry?.totalTokensFresh === false) {
        return undefined;
    }
    return total;
}
function isSessionTotalTokensFresh(entry) {
    return resolveFreshSessionTotalTokens(entry) !== undefined;
}
exports.DEFAULT_RESET_TRIGGER = "/new";
exports.DEFAULT_RESET_TRIGGERS = ["/new", "/reset"];
exports.DEFAULT_IDLE_MINUTES = 0;
