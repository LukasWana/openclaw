"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.configHandlers = void 0;
exports.resolveConfigOpenCommand = resolveConfigOpenCommand;
const node_child_process_1 = require("node:child_process");
const node_util_1 = require("node:util");
const config_js_1 = require("../../config/config.js");
const issue_format_js_1 = require("../../config/issue-format.js");
const merge_patch_js_1 = require("../../config/merge-patch.js");
const redact_snapshot_js_1 = require("../../config/redact-snapshot.js");
const runtime_schema_js_1 = require("../../config/runtime-schema.js");
const schema_js_1 = require("../../config/schema.js");
const sessions_js_1 = require("../../config/sessions.js");
const errors_js_1 = require("../../infra/errors.js");
const restart_sentinel_js_1 = require("../../infra/restart-sentinel.js");
const restart_js_1 = require("../../infra/restart.js");
const runtime_js_1 = require("../../secrets/runtime.js");
const auth_js_1 = require("../auth.js");
const config_reload_js_1 = require("../config-reload.js");
const control_plane_audit_js_1 = require("../control-plane-audit.js");
const index_js_1 = require("../protocol/index.js");
const base_hash_js_1 = require("./base-hash.js");
const restart_request_js_1 = require("./restart-request.js");
const validation_js_1 = require("./validation.js");
const MAX_CONFIG_ISSUES_IN_ERROR_MESSAGE = 3;
function requireConfigBaseHash(params, snapshot, respond) {
    if (!snapshot.exists) {
        return true;
    }
    const snapshotHash = (0, config_js_1.resolveConfigSnapshotHash)(snapshot);
    if (!snapshotHash) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "config base hash unavailable; re-run config.get and retry"));
        return false;
    }
    const baseHash = (0, base_hash_js_1.resolveBaseHashParam)(params);
    if (!baseHash) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "config base hash required; re-run config.get and retry"));
        return false;
    }
    if (baseHash !== snapshotHash) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "config changed since last load; re-run config.get and retry"));
        return false;
    }
    return true;
}
function parseRawConfigOrRespond(params, requestName, respond) {
    const rawValue = params.raw;
    if (typeof rawValue !== "string") {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid ${requestName} params: raw (string) required`));
        return null;
    }
    return rawValue;
}
function sanitizeLookupPathForLog(path) {
    const sanitized = Array.from(path, (char) => {
        const code = char.charCodeAt(0);
        return code < 0x20 || code === 0x7f ? "?" : char;
    }).join("");
    return sanitized.length > 120 ? `${sanitized.slice(0, 117)}...` : sanitized;
}
function escapePowerShellSingleQuotedString(value) {
    return value.replaceAll("'", "''");
}
function resolveConfigOpenCommand(configPath, platform = process.platform) {
    if (platform === "win32") {
        // Use a PowerShell string literal so the path stays data, not code.
        return {
            command: "powershell.exe",
            args: [
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                `Start-Process -LiteralPath '${escapePowerShellSingleQuotedString(configPath)}'`,
            ],
        };
    }
    return {
        command: platform === "darwin" ? "open" : "xdg-open",
        args: [configPath],
    };
}
function execConfigOpenCommand(command) {
    return new Promise((resolve, reject) => {
        (0, node_child_process_1.execFile)(command.command, command.args, (error) => {
            if (error) {
                reject(error);
                return;
            }
            resolve();
        });
    });
}
function formatConfigOpenError(error) {
    if (typeof error === "object" &&
        error &&
        "message" in error &&
        typeof error.message === "string") {
        return error.message;
    }
    return String(error);
}
function parseValidateConfigFromRawOrRespond(params, requestName, snapshot, respond) {
    const rawValue = parseRawConfigOrRespond(params, requestName, respond);
    if (!rawValue) {
        return null;
    }
    const parsedRes = (0, config_js_1.parseConfigJson5)(rawValue);
    if (!parsedRes.ok) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, parsedRes.error));
        return null;
    }
    const schema = loadSchemaWithPlugins();
    const restored = (0, redact_snapshot_js_1.restoreRedactedValues)(parsedRes.parsed, snapshot.config, schema.uiHints);
    if (!restored.ok) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, restored.humanReadableMessage ?? "invalid config"));
        return null;
    }
    const validated = (0, config_js_1.validateConfigObjectWithPlugins)(restored.result);
    if (!validated.ok) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, summarizeConfigValidationIssues(validated.issues), {
            details: { issues: validated.issues },
        }));
        return null;
    }
    return { config: validated.config, schema };
}
function didSharedGatewayAuthChange(prev, next) {
    const prevAuth = (0, auth_js_1.resolveEffectiveSharedGatewayAuth)({
        authConfig: prev.gateway?.auth,
        env: process.env,
        tailscaleMode: prev.gateway?.tailscale?.mode,
    });
    const nextAuth = (0, auth_js_1.resolveEffectiveSharedGatewayAuth)({
        authConfig: next.gateway?.auth,
        env: process.env,
        tailscaleMode: next.gateway?.tailscale?.mode,
    });
    if (prevAuth === null || nextAuth === null) {
        return prevAuth !== nextAuth;
    }
    return prevAuth.mode !== nextAuth.mode || !(0, node_util_1.isDeepStrictEqual)(prevAuth.secret, nextAuth.secret);
}
function queueSharedGatewayAuthDisconnect(shouldDisconnect, context) {
    if (!shouldDisconnect) {
        return;
    }
    queueMicrotask(() => {
        context?.disconnectClientsUsingSharedGatewayAuth?.();
    });
}
function queueSharedGatewayAuthGenerationRefresh(shouldRefresh, nextConfig, context) {
    if (!shouldRefresh) {
        return;
    }
    queueMicrotask(() => {
        context?.enforceSharedGatewayAuthGenerationForConfigWrite?.(nextConfig);
    });
}
function summarizeConfigValidationIssues(issues) {
    const trimmed = issues.slice(0, MAX_CONFIG_ISSUES_IN_ERROR_MESSAGE);
    const lines = (0, issue_format_js_1.formatConfigIssueLines)(trimmed, "", { normalizeRoot: true })
        .map((line) => line.trim())
        .filter(Boolean);
    if (lines.length === 0) {
        return "invalid config";
    }
    const hiddenCount = Math.max(0, issues.length - lines.length);
    return `invalid config: ${lines.join("; ")}${hiddenCount > 0 ? ` (+${hiddenCount} more issue${hiddenCount === 1 ? "" : "s"})` : ""}`;
}
function shouldScheduleDirectConfigRestart(params) {
    const reloadSettings = (0, config_reload_js_1.resolveGatewayReloadSettings)(params.nextConfig);
    if (reloadSettings.mode === "off") {
        return true;
    }
    const plan = (0, config_reload_js_1.buildGatewayReloadPlan)(params.changedPaths);
    if (reloadSettings.mode === "hot" && plan.restartGateway) {
        return true;
    }
    return false;
}
async function ensureResolvableSecretRefsOrRespond(params) {
    try {
        await (0, runtime_js_1.prepareSecretsRuntimeSnapshot)({
            config: params.config,
            includeAuthStoreRefs: false,
        });
        return true;
    }
    catch (error) {
        const details = (0, errors_js_1.formatErrorMessage)(error);
        params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid config: active SecretRef resolution failed (${details})`));
        return false;
    }
}
function resolveConfigRestartRequest(params) {
    const { sessionKey, deliveryContext: requestedDeliveryContext, threadId: requestedThreadId, note, restartDelayMs, } = (0, restart_request_js_1.parseRestartRequestParams)(params);
    // Extract deliveryContext + threadId for routing after restart.
    // Uses generic :thread: parsing plus plugin-owned session grammars.
    const { deliveryContext: sessionDeliveryContext, threadId: sessionThreadId } = (0, sessions_js_1.extractDeliveryInfo)(sessionKey);
    return {
        sessionKey,
        note,
        restartDelayMs,
        deliveryContext: requestedDeliveryContext ?? sessionDeliveryContext,
        threadId: requestedThreadId ?? sessionThreadId,
    };
}
function buildConfigRestartSentinelPayload(params) {
    const configPath = (0, config_js_1.createConfigIO)().configPath;
    return {
        kind: params.kind,
        status: "ok",
        ts: Date.now(),
        sessionKey: params.sessionKey,
        deliveryContext: params.deliveryContext,
        threadId: params.threadId,
        message: params.note ?? null,
        doctorHint: (0, restart_sentinel_js_1.formatDoctorNonInteractiveHint)(),
        stats: {
            mode: params.mode,
            root: configPath,
        },
    };
}
async function tryWriteRestartSentinelPayload(payload) {
    try {
        return await (0, restart_sentinel_js_1.writeRestartSentinel)(payload);
    }
    catch {
        return null;
    }
}
function loadSchemaWithPlugins() {
    // Note: We can't easily cache this, as there are no callback that can invalidate
    // our cache. However, loadConfig() and loadOpenClawPlugins() (called inside
    // loadGatewayRuntimeConfigSchema) already cache their results, and buildConfigSchema()
    // is just a cheap transformation.
    return (0, runtime_schema_js_1.loadGatewayRuntimeConfigSchema)();
}
exports.configHandlers = {
    "config.get": async ({ params, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateConfigGetParams, "config.get", respond)) {
            return;
        }
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        const schema = loadSchemaWithPlugins();
        respond(true, (0, redact_snapshot_js_1.redactConfigSnapshot)(snapshot, schema.uiHints), undefined);
    },
    "config.schema": ({ params, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateConfigSchemaParams, "config.schema", respond)) {
            return;
        }
        respond(true, loadSchemaWithPlugins(), undefined);
    },
    "config.schema.lookup": ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateConfigSchemaLookupParams, "config.schema.lookup", respond)) {
            return;
        }
        const path = params.path;
        const schema = loadSchemaWithPlugins();
        const result = (0, schema_js_1.lookupConfigSchema)(schema, path);
        if (!result) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "config schema path not found"));
            return;
        }
        if (!(0, index_js_1.validateConfigSchemaLookupResult)(result)) {
            const errors = index_js_1.validateConfigSchemaLookupResult.errors ?? [];
            context.logGateway.warn(`config.schema.lookup produced invalid payload for ${sanitizeLookupPathForLog(path)}: ${(0, index_js_1.formatValidationErrors)(errors)}`);
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "config.schema.lookup returned invalid payload", {
                details: { errors },
            }));
            return;
        }
        respond(true, result, undefined);
    },
    "config.set": async ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateConfigSetParams, "config.set", respond)) {
            return;
        }
        const { snapshot, writeOptions } = await (0, config_js_1.readConfigFileSnapshotForWrite)();
        if (!requireConfigBaseHash(params, snapshot, respond)) {
            return;
        }
        const parsed = parseValidateConfigFromRawOrRespond(params, "config.set", snapshot, respond);
        if (!parsed) {
            return;
        }
        if (!(await ensureResolvableSecretRefsOrRespond({ config: parsed.config, respond }))) {
            return;
        }
        await (0, config_js_1.writeConfigFile)(parsed.config, writeOptions);
        respond(true, {
            ok: true,
            path: (0, config_js_1.createConfigIO)().configPath,
            config: (0, redact_snapshot_js_1.redactConfigObject)(parsed.config, parsed.schema.uiHints),
        }, undefined);
        queueSharedGatewayAuthGenerationRefresh(true, parsed.config, context);
    },
    "config.patch": async ({ params, respond, client, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateConfigPatchParams, "config.patch", respond)) {
            return;
        }
        const { snapshot, writeOptions } = await (0, config_js_1.readConfigFileSnapshotForWrite)();
        if (!requireConfigBaseHash(params, snapshot, respond)) {
            return;
        }
        if (!snapshot.valid) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid config; fix before patching"));
            return;
        }
        const rawValue = params.raw;
        if (typeof rawValue !== "string") {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid config.patch params: raw (string) required"));
            return;
        }
        const parsedRes = (0, config_js_1.parseConfigJson5)(rawValue);
        if (!parsedRes.ok) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, parsedRes.error));
            return;
        }
        if (!parsedRes.parsed ||
            typeof parsedRes.parsed !== "object" ||
            Array.isArray(parsedRes.parsed)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "config.patch raw must be an object"));
            return;
        }
        const merged = (0, merge_patch_js_1.applyMergePatch)(snapshot.config, parsedRes.parsed, {
            mergeObjectArraysById: true,
        });
        const schemaPatch = loadSchemaWithPlugins();
        const restoredMerge = (0, redact_snapshot_js_1.restoreRedactedValues)(merged, snapshot.config, schemaPatch.uiHints);
        if (!restoredMerge.ok) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, restoredMerge.humanReadableMessage ?? "invalid config"));
            return;
        }
        const validated = (0, config_js_1.validateConfigObjectWithPlugins)(restoredMerge.result);
        if (!validated.ok) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, summarizeConfigValidationIssues(validated.issues), {
                details: { issues: validated.issues },
            }));
            return;
        }
        if (!(await ensureResolvableSecretRefsOrRespond({ config: validated.config, respond }))) {
            return;
        }
        const changedPaths = (0, config_reload_js_1.diffConfigPaths)(snapshot.config, validated.config);
        const actor = (0, control_plane_audit_js_1.resolveControlPlaneActor)(client);
        // No-op: if the validated config is identical to the current config,
        // skip the file write and SIGUSR1 restart entirely. This avoids a full
        // gateway restart (and the resulting connection drop) when a control-plane
        // client re-sends the same config (e.g. hot-apply with no actual changes).
        if (changedPaths.length === 0) {
            context?.logGateway?.info(`config.patch noop ${(0, control_plane_audit_js_1.formatControlPlaneActor)(actor)} (no changed paths)`);
            respond(true, {
                ok: true,
                noop: true,
                path: (0, config_js_1.createConfigIO)().configPath,
                config: (0, redact_snapshot_js_1.redactConfigObject)(validated.config, schemaPatch.uiHints),
            }, undefined);
            return;
        }
        context?.logGateway?.info(`config.patch write ${(0, control_plane_audit_js_1.formatControlPlaneActor)(actor)} changedPaths=${(0, control_plane_audit_js_1.summarizeChangedPaths)(changedPaths)} restartReason=config.patch`);
        // Compare before the write so we invalidate clients authenticated against the
        // previous shared secret immediately after the config update succeeds.
        const disconnectSharedAuthClients = didSharedGatewayAuthChange(snapshot.config, validated.config);
        await (0, config_js_1.writeConfigFile)(validated.config, writeOptions);
        const { sessionKey, note, restartDelayMs, deliveryContext, threadId } = resolveConfigRestartRequest(params);
        const payload = buildConfigRestartSentinelPayload({
            kind: "config-patch",
            mode: "config.patch",
            sessionKey,
            deliveryContext,
            threadId,
            note,
        });
        const sentinelPath = await tryWriteRestartSentinelPayload(payload);
        const restart = shouldScheduleDirectConfigRestart({
            changedPaths,
            nextConfig: validated.config,
        })
            ? (0, restart_js_1.scheduleGatewaySigusr1Restart)({
                delayMs: restartDelayMs,
                reason: "config.patch",
                audit: {
                    actor: actor.actor,
                    deviceId: actor.deviceId,
                    clientIp: actor.clientIp,
                    changedPaths,
                },
            })
            : undefined;
        if (restart?.coalesced) {
            context?.logGateway?.warn(`config.patch restart coalesced ${(0, control_plane_audit_js_1.formatControlPlaneActor)(actor)} delayMs=${restart.delayMs}`);
        }
        respond(true, {
            ok: true,
            path: (0, config_js_1.createConfigIO)().configPath,
            config: (0, redact_snapshot_js_1.redactConfigObject)(validated.config, schemaPatch.uiHints),
            restart,
            sentinel: {
                path: sentinelPath,
                payload,
            },
        }, undefined);
        queueSharedGatewayAuthGenerationRefresh(true, validated.config, context);
        queueSharedGatewayAuthDisconnect(disconnectSharedAuthClients, context);
    },
    "config.apply": async ({ params, respond, client, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateConfigApplyParams, "config.apply", respond)) {
            return;
        }
        const { snapshot, writeOptions } = await (0, config_js_1.readConfigFileSnapshotForWrite)();
        if (!requireConfigBaseHash(params, snapshot, respond)) {
            return;
        }
        const parsed = parseValidateConfigFromRawOrRespond(params, "config.apply", snapshot, respond);
        if (!parsed) {
            return;
        }
        if (!(await ensureResolvableSecretRefsOrRespond({ config: parsed.config, respond }))) {
            return;
        }
        const changedPaths = (0, config_reload_js_1.diffConfigPaths)(snapshot.config, parsed.config);
        const actor = (0, control_plane_audit_js_1.resolveControlPlaneActor)(client);
        context?.logGateway?.info(`config.apply write ${(0, control_plane_audit_js_1.formatControlPlaneActor)(actor)} changedPaths=${(0, control_plane_audit_js_1.summarizeChangedPaths)(changedPaths)} restartReason=config.apply`);
        // Compare before the write so we invalidate clients authenticated against the
        // previous shared secret immediately after the config update succeeds.
        const disconnectSharedAuthClients = didSharedGatewayAuthChange(snapshot.config, parsed.config);
        await (0, config_js_1.writeConfigFile)(parsed.config, writeOptions);
        const { sessionKey, note, restartDelayMs, deliveryContext, threadId } = resolveConfigRestartRequest(params);
        const payload = buildConfigRestartSentinelPayload({
            kind: "config-apply",
            mode: "config.apply",
            sessionKey,
            deliveryContext,
            threadId,
            note,
        });
        const sentinelPath = await tryWriteRestartSentinelPayload(payload);
        const restart = shouldScheduleDirectConfigRestart({
            changedPaths,
            nextConfig: parsed.config,
        })
            ? (0, restart_js_1.scheduleGatewaySigusr1Restart)({
                delayMs: restartDelayMs,
                reason: "config.apply",
                audit: {
                    actor: actor.actor,
                    deviceId: actor.deviceId,
                    clientIp: actor.clientIp,
                    changedPaths,
                },
            })
            : undefined;
        if (restart?.coalesced) {
            context?.logGateway?.warn(`config.apply restart coalesced ${(0, control_plane_audit_js_1.formatControlPlaneActor)(actor)} delayMs=${restart.delayMs}`);
        }
        respond(true, {
            ok: true,
            path: (0, config_js_1.createConfigIO)().configPath,
            config: (0, redact_snapshot_js_1.redactConfigObject)(parsed.config, parsed.schema.uiHints),
            restart,
            sentinel: {
                path: sentinelPath,
                payload,
            },
        }, undefined);
        queueSharedGatewayAuthGenerationRefresh(true, parsed.config, context);
        queueSharedGatewayAuthDisconnect(disconnectSharedAuthClients, context);
    },
    "config.openFile": async ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateConfigGetParams, "config.openFile", respond)) {
            return;
        }
        const configPath = (0, config_js_1.createConfigIO)().configPath;
        try {
            await execConfigOpenCommand(resolveConfigOpenCommand(configPath));
            respond(true, { ok: true, path: configPath }, undefined);
        }
        catch (error) {
            context?.logGateway?.warn(`config.openFile failed path=${sanitizeLookupPathForLog(configPath)}: ${formatConfigOpenError(error)}`);
            respond(true, { ok: false, path: configPath, error: "failed to open config file" }, undefined);
        }
    },
};
