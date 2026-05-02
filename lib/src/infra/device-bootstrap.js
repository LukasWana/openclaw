"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEVICE_BOOTSTRAP_TOKEN_TTL_MS = void 0;
exports.issueDeviceBootstrapToken = issueDeviceBootstrapToken;
exports.clearDeviceBootstrapTokens = clearDeviceBootstrapTokens;
exports.revokeDeviceBootstrapToken = revokeDeviceBootstrapToken;
exports.restoreDeviceBootstrapToken = restoreDeviceBootstrapToken;
exports.getDeviceBootstrapTokenProfile = getDeviceBootstrapTokenProfile;
exports.redeemDeviceBootstrapTokenProfile = redeemDeviceBootstrapTokenProfile;
exports.verifyDeviceBootstrapToken = verifyDeviceBootstrapToken;
exports.getBoundDeviceBootstrapProfile = getBoundDeviceBootstrapProfile;
const node_path_1 = __importDefault(require("node:path"));
const device_bootstrap_profile_js_1 = require("../shared/device-bootstrap-profile.js");
const operator_scope_compat_js_1 = require("../shared/operator-scope-compat.js");
const device_identity_js_1 = require("./device-identity.js");
const pairing_files_js_1 = require("./pairing-files.js");
const pairing_files_js_2 = require("./pairing-files.js");
const pairing_token_js_1 = require("./pairing-token.js");
exports.DEVICE_BOOTSTRAP_TOKEN_TTL_MS = 10 * 60 * 1000;
const withLock = (0, pairing_files_js_2.createAsyncLock)();
function resolveBootstrapPath(baseDir) {
    return node_path_1.default.join((0, pairing_files_js_1.resolvePairingPaths)(baseDir, "devices").dir, "bootstrap.json");
}
function resolvePersistedBootstrapProfile(record) {
    return (0, device_bootstrap_profile_js_1.normalizeDeviceBootstrapProfile)(record.profile ?? record);
}
function resolvePersistedRedeemedProfile(record) {
    return (0, device_bootstrap_profile_js_1.normalizeDeviceBootstrapProfile)(record.redeemedProfile);
}
function resolveIssuedBootstrapProfile(params) {
    if (params.profile) {
        return (0, device_bootstrap_profile_js_1.normalizeDeviceBootstrapProfile)(params.profile);
    }
    if (params.roles || params.scopes) {
        return (0, device_bootstrap_profile_js_1.normalizeDeviceBootstrapProfile)({
            roles: params.roles,
            scopes: params.scopes,
        });
    }
    return device_bootstrap_profile_js_1.PAIRING_SETUP_BOOTSTRAP_PROFILE;
}
function bootstrapProfileAllowsRequest(params) {
    return (params.allowedProfile.roles.includes(params.requestedRole) &&
        (0, operator_scope_compat_js_1.roleScopesAllow)({
            role: params.requestedRole,
            requestedScopes: params.requestedScopes,
            allowedScopes: params.allowedProfile.scopes,
        }));
}
function resolveBootstrapProfileScopes(role, scopes) {
    if (role === "operator") {
        return scopes.filter((scope) => scope.startsWith("operator."));
    }
    return scopes.filter((scope) => !scope.startsWith("operator."));
}
function bootstrapProfileSatisfiesProfile(params) {
    for (const requiredRole of params.requiredProfile.roles) {
        if (!params.actualProfile.roles.includes(requiredRole)) {
            return false;
        }
        const requiredScopes = resolveBootstrapProfileScopes(requiredRole, params.requiredProfile.scopes);
        if (requiredScopes.length > 0 &&
            !bootstrapProfileAllowsRequest({
                allowedProfile: params.actualProfile,
                requestedRole: requiredRole,
                requestedScopes: requiredScopes,
            })) {
            return false;
        }
    }
    return true;
}
function normalizeBootstrapPublicKey(publicKey) {
    const trimmed = publicKey.trim();
    if (!trimmed) {
        return "";
    }
    if (trimmed.includes("BEGIN") || /[+/=]/.test(trimmed)) {
        return (0, device_identity_js_1.normalizeDevicePublicKeyBase64Url)(trimmed) ?? trimmed;
    }
    return trimmed;
}
async function loadState(baseDir) {
    const bootstrapPath = resolveBootstrapPath(baseDir);
    const rawState = (await (0, pairing_files_js_2.readJsonFile)(bootstrapPath)) ?? {};
    const state = {};
    if (!rawState || typeof rawState !== "object" || Array.isArray(rawState)) {
        return state;
    }
    for (const [tokenKey, entry] of Object.entries(rawState)) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
            continue;
        }
        const record = entry;
        const token = typeof record.token === "string" && record.token.trim().length > 0 ? record.token : tokenKey;
        const issuedAtMs = typeof record.issuedAtMs === "number" ? record.issuedAtMs : 0;
        const profile = resolvePersistedBootstrapProfile(record);
        state[tokenKey] = {
            token,
            profile,
            redeemedProfile: resolvePersistedRedeemedProfile(record),
            deviceId: typeof record.deviceId === "string" ? record.deviceId : undefined,
            publicKey: typeof record.publicKey === "string" ? record.publicKey : undefined,
            issuedAtMs,
            ts: typeof record.ts === "number" ? record.ts : issuedAtMs,
            lastUsedAtMs: typeof record.lastUsedAtMs === "number" ? record.lastUsedAtMs : undefined,
        };
    }
    (0, pairing_files_js_2.pruneExpiredPending)(state, Date.now(), exports.DEVICE_BOOTSTRAP_TOKEN_TTL_MS);
    return state;
}
async function persistState(state, baseDir) {
    const bootstrapPath = resolveBootstrapPath(baseDir);
    await (0, pairing_files_js_2.writeJsonAtomic)(bootstrapPath, state);
}
async function issueDeviceBootstrapToken(params = {}) {
    return await withLock(async () => {
        const state = await loadState(params.baseDir);
        const token = (0, pairing_token_js_1.generatePairingToken)();
        const issuedAtMs = Date.now();
        const profile = resolveIssuedBootstrapProfile(params);
        state[token] = {
            token,
            ts: issuedAtMs,
            profile,
            redeemedProfile: (0, device_bootstrap_profile_js_1.normalizeDeviceBootstrapProfile)(undefined),
            issuedAtMs,
        };
        await persistState(state, params.baseDir);
        return { token, expiresAtMs: issuedAtMs + exports.DEVICE_BOOTSTRAP_TOKEN_TTL_MS };
    });
}
async function clearDeviceBootstrapTokens(params = {}) {
    return await withLock(async () => {
        const state = await loadState(params.baseDir);
        const removed = Object.keys(state).length;
        await persistState({}, params.baseDir);
        return { removed };
    });
}
async function revokeDeviceBootstrapToken(params) {
    return await withLock(async () => {
        const providedToken = params.token.trim();
        if (!providedToken) {
            return { removed: false };
        }
        const state = await loadState(params.baseDir);
        const found = Object.entries(state).find(([, candidate]) => (0, pairing_token_js_1.verifyPairingToken)(providedToken, candidate.token));
        if (!found) {
            return { removed: false };
        }
        const [tokenKey, record] = found;
        delete state[tokenKey];
        await persistState(state, params.baseDir);
        return { removed: true, record };
    });
}
async function restoreDeviceBootstrapToken(params) {
    return await withLock(async () => {
        const state = await loadState(params.baseDir);
        state[params.record.token] = params.record;
        await persistState(state, params.baseDir);
    });
}
async function getDeviceBootstrapTokenProfile(params) {
    return await withLock(async () => {
        const providedToken = params.token.trim();
        if (!providedToken) {
            return null;
        }
        const state = await loadState(params.baseDir);
        const found = Object.values(state).find((candidate) => (0, pairing_token_js_1.verifyPairingToken)(providedToken, candidate.token));
        return found ? resolvePersistedBootstrapProfile(found) : null;
    });
}
async function redeemDeviceBootstrapTokenProfile(params) {
    return await withLock(async () => {
        const providedToken = params.token.trim();
        if (!providedToken) {
            return { recorded: false, fullyRedeemed: false };
        }
        const state = await loadState(params.baseDir);
        const found = Object.entries(state).find(([, candidate]) => (0, pairing_token_js_1.verifyPairingToken)(providedToken, candidate.token));
        if (!found) {
            return { recorded: false, fullyRedeemed: false };
        }
        const [tokenKey, record] = found;
        const issuedProfile = resolvePersistedBootstrapProfile(record);
        const redeemedProfile = (0, device_bootstrap_profile_js_1.normalizeDeviceBootstrapProfile)({
            roles: [...resolvePersistedRedeemedProfile(record).roles, params.role],
            scopes: [
                ...resolvePersistedRedeemedProfile(record).scopes,
                ...resolveBootstrapProfileScopes(params.role, params.scopes),
            ],
        });
        state[tokenKey] = {
            ...record,
            profile: issuedProfile,
            redeemedProfile,
        };
        await persistState(state, params.baseDir);
        return {
            recorded: true,
            fullyRedeemed: bootstrapProfileSatisfiesProfile({
                actualProfile: redeemedProfile,
                requiredProfile: issuedProfile,
            }),
        };
    });
}
async function verifyDeviceBootstrapToken(params) {
    return await withLock(async () => {
        const state = await loadState(params.baseDir);
        const providedToken = params.token.trim();
        if (!providedToken) {
            return { ok: false, reason: "bootstrap_token_invalid" };
        }
        const found = Object.entries(state).find(([, candidate]) => (0, pairing_token_js_1.verifyPairingToken)(providedToken, candidate.token));
        if (!found) {
            return { ok: false, reason: "bootstrap_token_invalid" };
        }
        const [tokenKey, record] = found;
        const deviceId = params.deviceId.trim();
        const publicKey = normalizeBootstrapPublicKey(params.publicKey);
        const role = params.role.trim();
        if (!deviceId || !publicKey || !role) {
            return { ok: false, reason: "bootstrap_token_invalid" };
        }
        const allowedProfile = resolvePersistedBootstrapProfile(record);
        // Fail closed for any attempt to redeem the token outside the issued
        // role/scope allowlist before binding it to a concrete device identity.
        if (allowedProfile.roles.length === 0 ||
            !bootstrapProfileAllowsRequest({
                allowedProfile,
                requestedRole: role,
                requestedScopes: params.scopes,
            })) {
            return { ok: false, reason: "bootstrap_token_invalid" };
        }
        const boundDeviceId = record.deviceId?.trim();
        const boundPublicKey = typeof record.publicKey === "string"
            ? normalizeBootstrapPublicKey(record.publicKey)
            : undefined;
        if (boundDeviceId || boundPublicKey) {
            if (boundDeviceId !== deviceId || boundPublicKey !== publicKey) {
                return { ok: false, reason: "bootstrap_token_invalid" };
            }
            state[tokenKey] = {
                ...record,
                profile: allowedProfile,
                deviceId,
                publicKey,
                lastUsedAtMs: Date.now(),
            };
            await persistState(state, params.baseDir);
            return { ok: true };
        }
        state[tokenKey] = {
            ...record,
            profile: allowedProfile,
            deviceId,
            publicKey,
            lastUsedAtMs: Date.now(),
        };
        await persistState(state, params.baseDir);
        return { ok: true };
    });
}
/**
 * Reads the already-bound bootstrap profile for a verified device identity.
 *
 * Call this only after `verifyDeviceBootstrapToken()` has returned `{ ok: true }`
 * for the same `token` / `deviceId` / `publicKey` tuple in the current handshake.
 */
async function getBoundDeviceBootstrapProfile(params) {
    return await withLock(async () => {
        const state = await loadState(params.baseDir);
        const providedToken = params.token.trim();
        if (!providedToken) {
            return null;
        }
        const found = Object.entries(state).find(([, candidate]) => (0, pairing_token_js_1.verifyPairingToken)(providedToken, candidate.token));
        if (!found) {
            return null;
        }
        const [, record] = found;
        const deviceId = params.deviceId.trim();
        const publicKey = normalizeBootstrapPublicKey(params.publicKey);
        if (!deviceId || !publicKey) {
            return null;
        }
        const recordPublicKey = typeof record.publicKey === "string"
            ? normalizeBootstrapPublicKey(record.publicKey)
            : undefined;
        if (record.deviceId?.trim() !== deviceId || recordPublicKey !== publicKey) {
            return null;
        }
        return resolvePersistedBootstrapProfile(record);
    });
}
