"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toStringEnv = toStringEnv;
function toStringEnv(env) {
    if (!env) {
        return {};
    }
    const out = {};
    for (const [key, value] of Object.entries(env)) {
        if (value === undefined) {
            continue;
        }
        out[key] = value;
    }
    return out;
}
