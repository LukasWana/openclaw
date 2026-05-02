"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withSerializedRateLimitAttempt = withSerializedRateLimitAttempt;
const auth_rate_limit_js_1 = require("./auth-rate-limit.js");
const pendingAttempts = new Map();
function normalizeScope(scope) {
    return (scope ?? auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_DEFAULT).trim() || auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_DEFAULT;
}
function buildSerializationKey(ip, scope) {
    return `${normalizeScope(scope)}:${(0, auth_rate_limit_js_1.normalizeRateLimitClientIp)(ip)}`;
}
async function withSerializedRateLimitAttempt(params) {
    const key = buildSerializationKey(params.ip, params.scope);
    const previous = pendingAttempts.get(key) ?? Promise.resolve();
    let releaseCurrent;
    const current = new Promise((resolve) => {
        releaseCurrent = resolve;
    });
    const tail = previous.catch(() => { }).then(() => current);
    pendingAttempts.set(key, tail);
    await previous.catch(() => { });
    try {
        return await params.run();
    }
    finally {
        releaseCurrent();
        if (pendingAttempts.get(key) === tail) {
            pendingAttempts.delete(key);
        }
    }
}
