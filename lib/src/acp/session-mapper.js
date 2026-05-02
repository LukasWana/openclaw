"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseSessionMeta = parseSessionMeta;
exports.resolveSessionKey = resolveSessionKey;
exports.resetSessionIfNeeded = resetSessionIfNeeded;
const meta_js_1 = require("./meta.js");
function parseSessionMeta(meta) {
    if (!meta || typeof meta !== "object") {
        return {};
    }
    const record = meta;
    return {
        sessionKey: (0, meta_js_1.readString)(record, ["sessionKey", "session", "key"]),
        sessionLabel: (0, meta_js_1.readString)(record, ["sessionLabel", "label"]),
        resetSession: (0, meta_js_1.readBool)(record, ["resetSession", "reset"]),
        requireExisting: (0, meta_js_1.readBool)(record, ["requireExistingSession", "requireExisting"]),
        prefixCwd: (0, meta_js_1.readBool)(record, ["prefixCwd"]),
    };
}
async function resolveSessionKey(params) {
    const requestedLabel = params.meta.sessionLabel ?? params.opts.defaultSessionLabel;
    const requestedKey = params.meta.sessionKey ?? params.opts.defaultSessionKey;
    const requireExisting = params.meta.requireExisting ?? params.opts.requireExistingSession ?? false;
    if (params.meta.sessionLabel) {
        const resolved = await params.gateway.request("sessions.resolve", {
            label: params.meta.sessionLabel,
        });
        if (!resolved?.key) {
            throw new Error(`Unable to resolve session label: ${params.meta.sessionLabel}`);
        }
        return resolved.key;
    }
    if (params.meta.sessionKey) {
        if (!requireExisting) {
            return params.meta.sessionKey;
        }
        const resolved = await params.gateway.request("sessions.resolve", {
            key: params.meta.sessionKey,
        });
        if (!resolved?.key) {
            throw new Error(`Session key not found: ${params.meta.sessionKey}`);
        }
        return resolved.key;
    }
    if (requestedLabel) {
        const resolved = await params.gateway.request("sessions.resolve", {
            label: requestedLabel,
        });
        if (!resolved?.key) {
            throw new Error(`Unable to resolve session label: ${requestedLabel}`);
        }
        return resolved.key;
    }
    if (requestedKey) {
        if (!requireExisting) {
            return requestedKey;
        }
        const resolved = await params.gateway.request("sessions.resolve", {
            key: requestedKey,
        });
        if (!resolved?.key) {
            throw new Error(`Session key not found: ${requestedKey}`);
        }
        return resolved.key;
    }
    return params.fallbackKey;
}
async function resetSessionIfNeeded(params) {
    const resetSession = params.meta.resetSession ?? params.opts.resetSession ?? false;
    if (!resetSession) {
        return;
    }
    await params.gateway.request("sessions.reset", { key: params.sessionKey });
}
