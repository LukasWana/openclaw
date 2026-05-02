"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_CONNECT_CHALLENGE_TIMEOUT_MS = exports.MIN_CONNECT_CHALLENGE_TIMEOUT_MS = exports.DEFAULT_PREAUTH_HANDSHAKE_TIMEOUT_MS = void 0;
exports.clampConnectChallengeTimeoutMs = clampConnectChallengeTimeoutMs;
exports.getConnectChallengeTimeoutMsFromEnv = getConnectChallengeTimeoutMsFromEnv;
exports.resolveConnectChallengeTimeoutMs = resolveConnectChallengeTimeoutMs;
exports.getPreauthHandshakeTimeoutMsFromEnv = getPreauthHandshakeTimeoutMsFromEnv;
exports.DEFAULT_PREAUTH_HANDSHAKE_TIMEOUT_MS = 10000;
exports.MIN_CONNECT_CHALLENGE_TIMEOUT_MS = 250;
exports.MAX_CONNECT_CHALLENGE_TIMEOUT_MS = exports.DEFAULT_PREAUTH_HANDSHAKE_TIMEOUT_MS;
function clampConnectChallengeTimeoutMs(timeoutMs) {
    return Math.max(exports.MIN_CONNECT_CHALLENGE_TIMEOUT_MS, Math.min(exports.MAX_CONNECT_CHALLENGE_TIMEOUT_MS, timeoutMs));
}
function getConnectChallengeTimeoutMsFromEnv(env = process.env) {
    const raw = env.OPENCLAW_CONNECT_CHALLENGE_TIMEOUT_MS;
    if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed > 0) {
            return parsed;
        }
    }
    return undefined;
}
function resolveConnectChallengeTimeoutMs(timeoutMs) {
    if (typeof timeoutMs === "number" && Number.isFinite(timeoutMs)) {
        return clampConnectChallengeTimeoutMs(timeoutMs);
    }
    const envOverride = getConnectChallengeTimeoutMsFromEnv();
    if (envOverride !== undefined) {
        return clampConnectChallengeTimeoutMs(envOverride);
    }
    return exports.DEFAULT_PREAUTH_HANDSHAKE_TIMEOUT_MS;
}
function getPreauthHandshakeTimeoutMsFromEnv(env = process.env) {
    const configuredTimeout = env.OPENCLAW_HANDSHAKE_TIMEOUT_MS || (env.VITEST && env.OPENCLAW_TEST_HANDSHAKE_TIMEOUT_MS);
    if (configuredTimeout) {
        const parsed = Number(configuredTimeout);
        if (Number.isFinite(parsed) && parsed > 0) {
            return parsed;
        }
    }
    return exports.DEFAULT_PREAUTH_HANDSHAKE_TIMEOUT_MS;
}
