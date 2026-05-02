"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.systemHandlers = void 0;
const sessions_js_1 = require("../../config/sessions.js");
const device_identity_js_1 = require("../../infra/device-identity.js");
const heartbeat_events_js_1 = require("../../infra/heartbeat-events.js");
const heartbeat_runner_js_1 = require("../../infra/heartbeat-runner.js");
const system_events_js_1 = require("../../infra/system-events.js");
const system_presence_js_1 = require("../../infra/system-presence.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const index_js_1 = require("../protocol/index.js");
const presence_events_js_1 = require("../server/presence-events.js");
exports.systemHandlers = {
    "gateway.identity.get": ({ respond }) => {
        const identity = (0, device_identity_js_1.loadOrCreateDeviceIdentity)();
        respond(true, {
            deviceId: identity.deviceId,
            publicKey: (0, device_identity_js_1.publicKeyRawBase64UrlFromPem)(identity.publicKeyPem),
        }, undefined);
    },
    "last-heartbeat": ({ respond }) => {
        respond(true, (0, heartbeat_events_js_1.getLastHeartbeatEvent)(), undefined);
    },
    "set-heartbeats": ({ params, respond }) => {
        const enabled = params.enabled;
        if (typeof enabled !== "boolean") {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid set-heartbeats params: enabled (boolean) required"));
            return;
        }
        (0, heartbeat_runner_js_1.setHeartbeatsEnabled)(enabled);
        respond(true, { ok: true, enabled }, undefined);
    },
    "system-presence": ({ respond }) => {
        const presence = (0, system_presence_js_1.listSystemPresence)();
        respond(true, presence, undefined);
    },
    "system-event": ({ params, respond, context }) => {
        const text = (0, string_coerce_js_1.normalizeOptionalString)(params.text) ?? "";
        if (!text) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "text required"));
            return;
        }
        const sessionKey = (0, sessions_js_1.resolveMainSessionKeyFromConfig)();
        const deviceId = (0, string_coerce_js_1.readStringValue)(params.deviceId);
        const instanceId = (0, string_coerce_js_1.readStringValue)(params.instanceId);
        const host = (0, string_coerce_js_1.readStringValue)(params.host);
        const ip = (0, string_coerce_js_1.readStringValue)(params.ip);
        const mode = (0, string_coerce_js_1.readStringValue)(params.mode);
        const version = (0, string_coerce_js_1.readStringValue)(params.version);
        const platform = (0, string_coerce_js_1.readStringValue)(params.platform);
        const deviceFamily = (0, string_coerce_js_1.readStringValue)(params.deviceFamily);
        const modelIdentifier = (0, string_coerce_js_1.readStringValue)(params.modelIdentifier);
        const lastInputSeconds = typeof params.lastInputSeconds === "number" && Number.isFinite(params.lastInputSeconds)
            ? params.lastInputSeconds
            : undefined;
        const reason = (0, string_coerce_js_1.readStringValue)(params.reason);
        const roles = Array.isArray(params.roles) && params.roles.every((t) => typeof t === "string")
            ? params.roles
            : undefined;
        const scopes = Array.isArray(params.scopes) && params.scopes.every((t) => typeof t === "string")
            ? params.scopes
            : undefined;
        const tags = Array.isArray(params.tags) && params.tags.every((t) => typeof t === "string")
            ? params.tags
            : undefined;
        const presenceUpdate = (0, system_presence_js_1.updateSystemPresence)({
            text,
            deviceId,
            instanceId,
            host,
            ip,
            mode,
            version,
            platform,
            deviceFamily,
            modelIdentifier,
            lastInputSeconds,
            reason,
            roles,
            scopes,
            tags,
        });
        const isNodePresenceLine = text.startsWith("Node:");
        if (isNodePresenceLine) {
            const next = presenceUpdate.next;
            const changed = new Set(presenceUpdate.changedKeys);
            const reasonValue = next.reason ?? reason;
            const normalizedReason = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(reasonValue);
            const ignoreReason = normalizedReason.startsWith("periodic") || normalizedReason === "heartbeat";
            const hostChanged = changed.has("host");
            const ipChanged = changed.has("ip");
            const versionChanged = changed.has("version");
            const modeChanged = changed.has("mode");
            const reasonChanged = changed.has("reason") && !ignoreReason;
            const hasChanges = hostChanged || ipChanged || versionChanged || modeChanged || reasonChanged;
            if (hasChanges) {
                const contextChanged = (0, system_events_js_1.isSystemEventContextChanged)(sessionKey, presenceUpdate.key);
                const parts = [];
                if (contextChanged || hostChanged || ipChanged) {
                    const hostLabel = (0, string_coerce_js_1.normalizeOptionalString)(next.host) ?? "Unknown";
                    const ipLabel = (0, string_coerce_js_1.normalizeOptionalString)(next.ip);
                    parts.push(`Node: ${hostLabel}${ipLabel ? ` (${ipLabel})` : ""}`);
                }
                if (versionChanged) {
                    parts.push(`app ${(0, string_coerce_js_1.normalizeOptionalString)(next.version) ?? "unknown"}`);
                }
                if (modeChanged) {
                    parts.push(`mode ${(0, string_coerce_js_1.normalizeOptionalString)(next.mode) ?? "unknown"}`);
                }
                if (reasonChanged) {
                    parts.push(`reason ${(0, string_coerce_js_1.normalizeOptionalString)(reasonValue) ?? "event"}`);
                }
                const deltaText = parts.join(" · ");
                if (deltaText) {
                    (0, system_events_js_1.enqueueSystemEvent)(deltaText, {
                        sessionKey,
                        contextKey: presenceUpdate.key,
                    });
                }
            }
        }
        else {
            (0, system_events_js_1.enqueueSystemEvent)(text, { sessionKey });
        }
        (0, presence_events_js_1.broadcastPresenceSnapshot)({
            broadcast: context.broadcast,
            incrementPresenceVersion: context.incrementPresenceVersion,
            getHealthVersion: context.getHealthVersion,
        });
        respond(true, { ok: true }, undefined);
    },
};
