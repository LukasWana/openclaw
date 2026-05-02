"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.getGenericCurrentConversationBindingCapabilities = getGenericCurrentConversationBindingCapabilities;
exports.bindGenericCurrentConversation = bindGenericCurrentConversation;
exports.resolveGenericCurrentConversationBinding = resolveGenericCurrentConversationBinding;
exports.listGenericCurrentConversationBindingsBySession = listGenericCurrentConversationBindingsBySession;
exports.touchGenericCurrentConversationBinding = touchGenericCurrentConversationBinding;
exports.unbindGenericCurrentConversationBindings = unbindGenericCurrentConversationBindings;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const conversation_id_js_1 = require("../../acp/conversation-id.js");
const registry_js_1 = require("../../channels/registry.js");
const paths_js_1 = require("../../config/paths.js");
const json_file_js_1 = require("../../infra/json-file.js");
const json_store_js_1 = require("../../plugin-sdk/json-store.js");
const runtime_channel_state_js_1 = require("../../plugins/runtime-channel-state.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const session_binding_normalization_js_1 = require("./session-binding-normalization.js");
const CURRENT_BINDINGS_FILE_VERSION = 1;
const CURRENT_BINDINGS_ID_PREFIX = "generic:";
let bindingsLoaded = false;
const bindingsByConversationKey = new Map();
function buildConversationKey(ref) {
    const normalized = (0, session_binding_normalization_js_1.normalizeConversationRef)(ref);
    return [
        normalized.channel,
        normalized.accountId,
        normalized.parentConversationId ?? "",
        normalized.conversationId,
    ].join("\u241f");
}
function buildBindingId(ref) {
    return `${CURRENT_BINDINGS_ID_PREFIX}${buildConversationKey(ref)}`;
}
function resolveBindingsFilePath(env = process.env) {
    return node_path_1.default.join((0, paths_js_1.resolveStateDir)(env), "bindings", "current-conversations.json");
}
function isBindingExpired(record, now = Date.now()) {
    return typeof record.expiresAt === "number" && Number.isFinite(record.expiresAt)
        ? record.expiresAt <= now
        : false;
}
function toPersistedFile() {
    const bindings = [...bindingsByConversationKey.values()]
        .filter((record) => !isBindingExpired(record))
        .toSorted((a, b) => a.bindingId.localeCompare(b.bindingId));
    return {
        version: CURRENT_BINDINGS_FILE_VERSION,
        bindings,
    };
}
function loadBindingsIntoMemory() {
    if (bindingsLoaded) {
        return;
    }
    bindingsLoaded = true;
    bindingsByConversationKey.clear();
    const parsed = (0, json_file_js_1.loadJsonFile)(resolveBindingsFilePath());
    const bindings = parsed?.version === CURRENT_BINDINGS_FILE_VERSION ? parsed.bindings : [];
    for (const record of bindings ?? []) {
        if (!record?.bindingId || !record?.conversation?.conversationId || isBindingExpired(record)) {
            continue;
        }
        const conversation = (0, session_binding_normalization_js_1.normalizeConversationRef)(record.conversation);
        const targetSessionKey = record.targetSessionKey?.trim() ?? "";
        if (!targetSessionKey) {
            continue;
        }
        bindingsByConversationKey.set(buildConversationKey(conversation), {
            ...record,
            bindingId: buildBindingId(conversation),
            targetSessionKey,
            conversation,
        });
    }
}
function persistBindingsToDisk() {
    (0, json_store_js_1.saveJsonFile)(resolveBindingsFilePath(), toPersistedFile());
}
function pruneExpiredBinding(key) {
    loadBindingsIntoMemory();
    const record = bindingsByConversationKey.get(key) ?? null;
    if (!record) {
        return null;
    }
    if (!isBindingExpired(record)) {
        return record;
    }
    bindingsByConversationKey.delete(key);
    persistBindingsToDisk();
    return null;
}
function resolveChannelSupportsCurrentConversationBinding(channel) {
    const normalized = (0, registry_js_1.normalizeAnyChannelId)(channel) ??
        (0, string_coerce_js_1.normalizeOptionalLowercaseString)((0, conversation_id_js_1.normalizeConversationText)(channel));
    if (!normalized) {
        return false;
    }
    const matchesPluginId = (plugin) => plugin.id === normalized ||
        (plugin.meta?.aliases ?? []).some((alias) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(alias) === normalized);
    // Read the already-installed runtime channel registry from shared state only.
    // Importing plugins/runtime here creates a module cycle through plugin-sdk
    // surfaces during bundled channel discovery.
    const plugin = ((0, runtime_channel_state_js_1.getActivePluginChannelRegistryFromState)()?.channels ?? []).find((entry) => matchesPluginId(entry.plugin))?.plugin;
    if (plugin?.conversationBindings?.supportsCurrentConversationBinding === true) {
        return true;
    }
    return false;
}
function getGenericCurrentConversationBindingCapabilities(params) {
    void params.accountId;
    if (!resolveChannelSupportsCurrentConversationBinding(params.channel)) {
        return null;
    }
    return {
        adapterAvailable: true,
        bindSupported: true,
        unbindSupported: true,
        placements: ["current"],
    };
}
async function bindGenericCurrentConversation(input) {
    const conversation = (0, session_binding_normalization_js_1.normalizeConversationRef)(input.conversation);
    const targetSessionKey = input.targetSessionKey.trim();
    if (!conversation.channel || !conversation.conversationId || !targetSessionKey) {
        return null;
    }
    loadBindingsIntoMemory();
    const now = Date.now();
    const ttlMs = typeof input.ttlMs === "number" && Number.isFinite(input.ttlMs)
        ? Math.max(0, Math.floor(input.ttlMs))
        : undefined;
    const key = buildConversationKey(conversation);
    const existing = pruneExpiredBinding(key);
    const record = {
        bindingId: buildBindingId(conversation),
        targetSessionKey,
        targetKind: input.targetKind,
        conversation,
        status: "active",
        boundAt: now,
        ...(ttlMs != null ? { expiresAt: now + ttlMs } : {}),
        metadata: {
            ...existing?.metadata,
            ...input.metadata,
            lastActivityAt: now,
        },
    };
    bindingsByConversationKey.set(key, record);
    persistBindingsToDisk();
    return record;
}
function resolveGenericCurrentConversationBinding(ref) {
    return pruneExpiredBinding(buildConversationKey(ref));
}
function listGenericCurrentConversationBindingsBySession(targetSessionKey) {
    loadBindingsIntoMemory();
    const results = [];
    for (const key of bindingsByConversationKey.keys()) {
        const record = pruneExpiredBinding(key);
        if (!record || record.targetSessionKey !== targetSessionKey) {
            continue;
        }
        results.push(record);
    }
    return results;
}
function touchGenericCurrentConversationBinding(bindingId, at = Date.now()) {
    loadBindingsIntoMemory();
    if (!bindingId.startsWith(CURRENT_BINDINGS_ID_PREFIX)) {
        return;
    }
    const key = bindingId.slice(CURRENT_BINDINGS_ID_PREFIX.length);
    const record = pruneExpiredBinding(key);
    if (!record) {
        return;
    }
    bindingsByConversationKey.set(key, {
        ...record,
        metadata: {
            ...record.metadata,
            lastActivityAt: at,
        },
    });
    persistBindingsToDisk();
}
async function unbindGenericCurrentConversationBindings(input) {
    loadBindingsIntoMemory();
    const removed = [];
    const normalizedBindingId = input.bindingId?.trim();
    const normalizedTargetSessionKey = input.targetSessionKey?.trim();
    if (normalizedBindingId?.startsWith(CURRENT_BINDINGS_ID_PREFIX)) {
        const key = normalizedBindingId.slice(CURRENT_BINDINGS_ID_PREFIX.length);
        const record = pruneExpiredBinding(key);
        if (record) {
            bindingsByConversationKey.delete(key);
            removed.push(record);
            persistBindingsToDisk();
        }
        return removed;
    }
    if (!normalizedTargetSessionKey) {
        return removed;
    }
    for (const key of bindingsByConversationKey.keys()) {
        const record = pruneExpiredBinding(key);
        if (!record || record.targetSessionKey !== normalizedTargetSessionKey) {
            continue;
        }
        bindingsByConversationKey.delete(key);
        removed.push(record);
    }
    if (removed.length > 0) {
        persistBindingsToDisk();
    }
    return removed;
}
exports.__testing = {
    resetCurrentConversationBindingsForTests(params) {
        bindingsLoaded = false;
        bindingsByConversationKey.clear();
        if (params?.deletePersistedFile) {
            const filePath = resolveBindingsFilePath(params.env);
            try {
                node_fs_1.default.rmSync(filePath, { force: true });
            }
            catch {
                // ignore test cleanup failures
            }
        }
    },
    resolveBindingsFilePath,
};
