"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasAnyAuthProfileStoreSource = void 0;
exports.updateAuthProfileStoreWithLock = updateAuthProfileStoreWithLock;
exports.loadAuthProfileStore = loadAuthProfileStore;
exports.loadAuthProfileStoreForRuntime = loadAuthProfileStoreForRuntime;
exports.loadAuthProfileStoreForSecretsRuntime = loadAuthProfileStoreForSecretsRuntime;
exports.ensureAuthProfileStore = ensureAuthProfileStore;
exports.ensureAuthProfileStoreForLocalUpdate = ensureAuthProfileStoreForLocalUpdate;
exports.replaceRuntimeAuthProfileStoreSnapshots = replaceRuntimeAuthProfileStoreSnapshots;
exports.clearRuntimeAuthProfileStoreSnapshots = clearRuntimeAuthProfileStoreSnapshots;
exports.saveAuthProfileStore = saveAuthProfileStore;
const node_fs_1 = __importDefault(require("node:fs"));
const file_lock_js_1 = require("../../infra/file-lock.js");
const json_file_js_1 = require("../../infra/json-file.js");
const constants_js_1 = require("./constants.js");
const external_auth_js_1 = require("./external-auth.js");
const paths_js_1 = require("./paths.js");
const persisted_js_1 = require("./persisted.js");
const runtime_snapshots_js_1 = require("./runtime-snapshots.js");
const state_js_1 = require("./state.js");
const loadedAuthStoreCache = new Map();
function cloneAuthProfileStore(store) {
    return structuredClone(store);
}
function resolveRuntimeAuthProfileStore(agentDir) {
    const mainKey = (0, paths_js_1.resolveAuthStorePath)(undefined);
    const requestedKey = (0, paths_js_1.resolveAuthStorePath)(agentDir);
    const mainStore = (0, runtime_snapshots_js_1.getRuntimeAuthProfileStoreSnapshot)(undefined);
    const requestedStore = (0, runtime_snapshots_js_1.getRuntimeAuthProfileStoreSnapshot)(agentDir);
    if (!agentDir || requestedKey === mainKey) {
        if (!mainStore) {
            return null;
        }
        return mainStore;
    }
    if (mainStore && requestedStore) {
        return (0, persisted_js_1.mergeAuthProfileStores)(mainStore, requestedStore);
    }
    if (requestedStore) {
        return requestedStore;
    }
    if (mainStore) {
        return mainStore;
    }
    return null;
}
function readAuthStoreMtimeMs(authPath) {
    try {
        return node_fs_1.default.statSync(authPath).mtimeMs;
    }
    catch {
        return null;
    }
}
function readCachedAuthProfileStore(params) {
    const cached = loadedAuthStoreCache.get(params.authPath);
    if (!cached ||
        cached.authMtimeMs !== params.authMtimeMs ||
        cached.stateMtimeMs !== params.stateMtimeMs) {
        return null;
    }
    if (Date.now() - cached.syncedAtMs >= constants_js_1.EXTERNAL_CLI_SYNC_TTL_MS) {
        return null;
    }
    return cloneAuthProfileStore(cached.store);
}
function writeCachedAuthProfileStore(params) {
    loadedAuthStoreCache.set(params.authPath, {
        authMtimeMs: params.authMtimeMs,
        stateMtimeMs: params.stateMtimeMs,
        syncedAtMs: Date.now(),
        store: cloneAuthProfileStore(params.store),
    });
}
async function updateAuthProfileStoreWithLock(params) {
    const authPath = (0, paths_js_1.resolveAuthStorePath)(params.agentDir);
    (0, paths_js_1.ensureAuthStoreFile)(authPath);
    try {
        return await (0, file_lock_js_1.withFileLock)(authPath, constants_js_1.AUTH_STORE_LOCK_OPTIONS, async () => {
            // Locked writers must reload from disk, not from any runtime snapshot.
            // Otherwise a live gateway can overwrite fresher CLI/config-auth writes
            // with stale in-memory auth state during usage/cooldown updates.
            const store = loadAuthProfileStoreForAgent(params.agentDir);
            const shouldSave = params.updater(store);
            if (shouldSave) {
                saveAuthProfileStore(store, params.agentDir);
            }
            return store;
        });
    }
    catch {
        return null;
    }
}
function loadAuthProfileStore() {
    const asStore = (0, persisted_js_1.loadPersistedAuthProfileStore)();
    if (asStore) {
        return (0, external_auth_js_1.overlayExternalAuthProfiles)(asStore);
    }
    const legacy = (0, persisted_js_1.loadLegacyAuthProfileStore)();
    if (legacy) {
        const store = {
            version: constants_js_1.AUTH_STORE_VERSION,
            profiles: {},
        };
        (0, persisted_js_1.applyLegacyAuthStore)(store, legacy);
        return (0, external_auth_js_1.overlayExternalAuthProfiles)(store);
    }
    const store = { version: constants_js_1.AUTH_STORE_VERSION, profiles: {} };
    return (0, external_auth_js_1.overlayExternalAuthProfiles)(store);
}
function loadAuthProfileStoreForAgent(agentDir, options) {
    const readOnly = options?.readOnly === true;
    const authPath = (0, paths_js_1.resolveAuthStorePath)(agentDir);
    const statePath = (0, paths_js_1.resolveAuthStatePath)(agentDir);
    const authMtimeMs = readAuthStoreMtimeMs(authPath);
    const stateMtimeMs = readAuthStoreMtimeMs(statePath);
    if (!readOnly) {
        const cached = readCachedAuthProfileStore({
            authPath,
            authMtimeMs,
            stateMtimeMs,
        });
        if (cached) {
            return cached;
        }
    }
    const asStore = (0, persisted_js_1.loadPersistedAuthProfileStore)(agentDir);
    if (asStore) {
        if (!readOnly) {
            writeCachedAuthProfileStore({
                authPath,
                authMtimeMs: readAuthStoreMtimeMs(authPath),
                stateMtimeMs: readAuthStoreMtimeMs(statePath),
                store: asStore,
            });
        }
        return asStore;
    }
    // Fallback: inherit auth-profiles from main agent if subagent has none
    if (agentDir && !readOnly) {
        const mainStore = (0, persisted_js_1.loadPersistedAuthProfileStore)();
        if (mainStore && Object.keys(mainStore.profiles).length > 0) {
            // Clone only secret-bearing profiles to subagent directory for auth inheritance.
            (0, json_file_js_1.saveJsonFile)(authPath, (0, persisted_js_1.buildPersistedAuthProfileSecretsStore)(mainStore));
            constants_js_1.log.info("inherited auth-profiles from main agent", { agentDir });
            const inherited = { version: mainStore.version, profiles: { ...mainStore.profiles } };
            writeCachedAuthProfileStore({
                authPath,
                authMtimeMs: readAuthStoreMtimeMs(authPath),
                stateMtimeMs: readAuthStoreMtimeMs(statePath),
                store: inherited,
            });
            return inherited;
        }
    }
    const legacy = (0, persisted_js_1.loadLegacyAuthProfileStore)(agentDir);
    const store = {
        version: constants_js_1.AUTH_STORE_VERSION,
        profiles: {},
    };
    if (legacy) {
        (0, persisted_js_1.applyLegacyAuthStore)(store, legacy);
    }
    const mergedOAuth = (0, persisted_js_1.mergeOAuthFileIntoStore)(store);
    const forceReadOnly = process.env.OPENCLAW_AUTH_STORE_READONLY === "1";
    const shouldWrite = !readOnly && !forceReadOnly && (legacy !== null || mergedOAuth);
    if (shouldWrite) {
        saveAuthProfileStore(store, agentDir);
    }
    // PR #368: legacy auth.json could get re-migrated from other agent dirs,
    // overwriting fresh OAuth creds with stale tokens (fixes #363). Delete only
    // after we've successfully written auth-profiles.json.
    if (shouldWrite && legacy !== null) {
        const legacyPath = (0, paths_js_1.resolveLegacyAuthStorePath)(agentDir);
        try {
            node_fs_1.default.unlinkSync(legacyPath);
        }
        catch (err) {
            if (err?.code !== "ENOENT") {
                constants_js_1.log.warn("failed to delete legacy auth.json after migration", {
                    err,
                    legacyPath,
                });
            }
        }
    }
    if (!readOnly) {
        writeCachedAuthProfileStore({
            authPath,
            authMtimeMs: readAuthStoreMtimeMs(authPath),
            stateMtimeMs: readAuthStoreMtimeMs(statePath),
            store,
        });
    }
    return store;
}
function loadAuthProfileStoreForRuntime(agentDir, options) {
    const store = loadAuthProfileStoreForAgent(agentDir, options);
    const authPath = (0, paths_js_1.resolveAuthStorePath)(agentDir);
    const mainAuthPath = (0, paths_js_1.resolveAuthStorePath)();
    if (!agentDir || authPath === mainAuthPath) {
        return (0, external_auth_js_1.overlayExternalAuthProfiles)(store, { agentDir });
    }
    const mainStore = loadAuthProfileStoreForAgent(undefined, options);
    return (0, external_auth_js_1.overlayExternalAuthProfiles)((0, persisted_js_1.mergeAuthProfileStores)(mainStore, store), {
        agentDir,
    });
}
function loadAuthProfileStoreForSecretsRuntime(agentDir) {
    return loadAuthProfileStoreForRuntime(agentDir, { readOnly: true, allowKeychainPrompt: false });
}
function ensureAuthProfileStore(agentDir, options) {
    const runtimeStore = resolveRuntimeAuthProfileStore(agentDir);
    if (runtimeStore) {
        return (0, external_auth_js_1.overlayExternalAuthProfiles)(runtimeStore, { agentDir });
    }
    const store = loadAuthProfileStoreForAgent(agentDir, options);
    const authPath = (0, paths_js_1.resolveAuthStorePath)(agentDir);
    const mainAuthPath = (0, paths_js_1.resolveAuthStorePath)();
    if (!agentDir || authPath === mainAuthPath) {
        return (0, external_auth_js_1.overlayExternalAuthProfiles)(store, { agentDir });
    }
    const mainStore = loadAuthProfileStoreForAgent(undefined, options);
    const merged = (0, persisted_js_1.mergeAuthProfileStores)(mainStore, store);
    return (0, external_auth_js_1.overlayExternalAuthProfiles)(merged, { agentDir });
}
function ensureAuthProfileStoreForLocalUpdate(agentDir) {
    const options = { syncExternalCli: false };
    const store = loadAuthProfileStoreForAgent(agentDir, options);
    const authPath = (0, paths_js_1.resolveAuthStorePath)(agentDir);
    const mainAuthPath = (0, paths_js_1.resolveAuthStorePath)();
    if (!agentDir || authPath === mainAuthPath) {
        return store;
    }
    const mainStore = loadAuthProfileStoreForAgent(undefined, {
        readOnly: true,
        syncExternalCli: false,
    });
    return (0, persisted_js_1.mergeAuthProfileStores)(mainStore, store);
}
var source_check_js_1 = require("./source-check.js");
Object.defineProperty(exports, "hasAnyAuthProfileStoreSource", { enumerable: true, get: function () { return source_check_js_1.hasAnyAuthProfileStoreSource; } });
function replaceRuntimeAuthProfileStoreSnapshots(entries) {
    (0, runtime_snapshots_js_1.replaceRuntimeAuthProfileStoreSnapshots)(entries);
}
function clearRuntimeAuthProfileStoreSnapshots() {
    (0, runtime_snapshots_js_1.clearRuntimeAuthProfileStoreSnapshots)();
    loadedAuthStoreCache.clear();
}
function saveAuthProfileStore(store, agentDir, options) {
    const authPath = (0, paths_js_1.resolveAuthStorePath)(agentDir);
    const statePath = (0, paths_js_1.resolveAuthStatePath)(agentDir);
    const payload = (0, persisted_js_1.buildPersistedAuthProfileSecretsStore)(store, ({ profileId, credential }) => {
        if (credential.type !== "oauth") {
            return true;
        }
        if (options?.filterExternalAuthProfiles === false) {
            return true;
        }
        return (0, external_auth_js_1.shouldPersistExternalAuthProfile)({
            store,
            profileId,
            credential,
            agentDir,
        });
    });
    (0, json_file_js_1.saveJsonFile)(authPath, payload);
    (0, state_js_1.savePersistedAuthProfileState)(store, agentDir);
    const runtimeStore = cloneAuthProfileStore(store);
    writeCachedAuthProfileStore({
        authPath,
        authMtimeMs: readAuthStoreMtimeMs(authPath),
        stateMtimeMs: readAuthStoreMtimeMs(statePath),
        store: runtimeStore,
    });
    if ((0, runtime_snapshots_js_1.hasRuntimeAuthProfileStoreSnapshot)(agentDir)) {
        (0, runtime_snapshots_js_1.setRuntimeAuthProfileStoreSnapshot)(runtimeStore, agentDir);
    }
}
