"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGatewayTool = createGatewayTool;
const node_util_1 = require("node:util");
const typebox_1 = require("@sinclair/typebox");
const commands_flags_js_1 = require("../../config/commands.flags.js");
const io_js_1 = require("../../config/io.js");
const merge_patch_js_1 = require("../../config/merge-patch.js");
const sessions_js_1 = require("../../config/sessions.js");
const restart_sentinel_js_1 = require("../../infra/restart-sentinel.js");
const restart_js_1 = require("../../infra/restart.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const dangerous_config_flags_js_1 = require("../../security/dangerous-config-flags.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const typebox_js_1 = require("../schema/typebox.js");
const common_js_1 = require("./common.js");
const gateway_js_1 = require("./gateway.js");
const owner_only_tools_js_1 = require("./owner-only-tools.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("gateway-tool");
const DEFAULT_UPDATE_TIMEOUT_MS = 20 * 60000;
const PROTECTED_GATEWAY_CONFIG_PATHS = [
    "tools.exec.ask",
    "tools.exec.security",
    "tools.exec.safeBins",
    "tools.exec.safeBinProfiles",
    "tools.exec.safeBinTrustedDirs",
    "tools.exec.strictInlineEval",
];
function resolveBaseHashFromSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== "object") {
        return undefined;
    }
    const hashValue = snapshot.hash;
    const rawValue = snapshot.raw;
    const hash = (0, io_js_1.resolveConfigSnapshotHash)({
        hash: (0, string_coerce_js_1.readStringValue)(hashValue),
        raw: (0, string_coerce_js_1.readStringValue)(rawValue),
    });
    return hash ?? undefined;
}
function getSnapshotConfig(snapshot) {
    if (!snapshot || typeof snapshot !== "object") {
        throw new Error("config.get response is not an object.");
    }
    const config = snapshot.config;
    if (!config || typeof config !== "object" || Array.isArray(config)) {
        throw new Error("config.get response is missing a config object.");
    }
    return config;
}
function parseGatewayConfigMutationRaw(raw, action) {
    const parsedRes = (0, io_js_1.parseConfigJson5)(raw);
    if (!parsedRes.ok) {
        throw new Error(parsedRes.error);
    }
    if (!parsedRes.parsed ||
        typeof parsedRes.parsed !== "object" ||
        Array.isArray(parsedRes.parsed)) {
        throw new Error(`${action} raw must be an object.`);
    }
    return parsedRes.parsed;
}
function getValueAtCanonicalPath(config, path) {
    let current = config;
    for (const part of path.split(".")) {
        if (!current || typeof current !== "object" || Array.isArray(current)) {
            return undefined;
        }
        current = current[part];
    }
    return current;
}
function getValueAtPath(config, path) {
    const direct = getValueAtCanonicalPath(config, path);
    if (direct !== undefined) {
        return direct;
    }
    if (!path.startsWith("tools.exec.")) {
        return undefined;
    }
    return getValueAtCanonicalPath(config, path.replace(/^tools\.exec\./, "tools.bash."));
}
function assertGatewayConfigMutationAllowed(params) {
    const parsed = parseGatewayConfigMutationRaw(params.raw, params.action);
    const nextConfig = params.action === "config.apply"
        ? parsed
        : (0, merge_patch_js_1.applyMergePatch)(params.currentConfig, parsed, {
            mergeObjectArraysById: true,
        });
    const changedProtectedPaths = PROTECTED_GATEWAY_CONFIG_PATHS.filter((path) => !(0, node_util_1.isDeepStrictEqual)(getValueAtPath(params.currentConfig, path), getValueAtPath(nextConfig, path)));
    if (changedProtectedPaths.length > 0) {
        throw new Error(`gateway ${params.action} cannot change protected config paths: ${changedProtectedPaths.join(", ")}`);
    }
    // Block writes that newly enable any dangerous config flag.
    // Uses the same flag enumeration as `openclaw security audit`.
    const currentFlags = new Set((0, dangerous_config_flags_js_1.collectEnabledInsecureOrDangerousFlags)(params.currentConfig));
    const nextFlags = (0, dangerous_config_flags_js_1.collectEnabledInsecureOrDangerousFlags)(nextConfig);
    const newlyEnabled = nextFlags.filter((f) => !currentFlags.has(f));
    if (newlyEnabled.length > 0) {
        throw new Error(`gateway ${params.action} cannot enable dangerous config flags: ${newlyEnabled.join(", ")}`);
    }
}
const GATEWAY_ACTIONS = [
    "restart",
    "config.get",
    "config.schema.lookup",
    "config.apply",
    "config.patch",
    "update.run",
];
// NOTE: Using a flattened object schema instead of Type.Union([Type.Object(...), ...])
// because Claude API on Vertex AI rejects nested anyOf schemas as invalid JSON Schema.
// The discriminator (action) determines which properties are relevant; runtime validates.
const GatewayToolSchema = typebox_1.Type.Object({
    action: (0, typebox_js_1.stringEnum)(GATEWAY_ACTIONS),
    // restart
    delayMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
    reason: typebox_1.Type.Optional(typebox_1.Type.String()),
    // config.get, config.schema.lookup, config.apply, update.run
    gatewayUrl: typebox_1.Type.Optional(typebox_1.Type.String()),
    gatewayToken: typebox_1.Type.Optional(typebox_1.Type.String()),
    timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
    // config.schema.lookup
    path: typebox_1.Type.Optional(typebox_1.Type.String()),
    // config.apply, config.patch
    raw: typebox_1.Type.Optional(typebox_1.Type.String()),
    baseHash: typebox_1.Type.Optional(typebox_1.Type.String()),
    // config.apply, config.patch, update.run
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    note: typebox_1.Type.Optional(typebox_1.Type.String()),
    restartDelayMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
});
// NOTE: We intentionally avoid top-level `allOf`/`anyOf`/`oneOf` conditionals here:
// - OpenAI rejects tool schemas that include these keywords at the *top-level*.
// - Claude/Vertex has other JSON Schema quirks.
// Conditional requirements (like `raw` for config.apply) are enforced at runtime.
function createGatewayTool(opts) {
    return {
        label: "Gateway",
        name: "gateway",
        ownerOnly: (0, owner_only_tools_js_1.isOpenClawOwnerOnlyCoreToolName)("gateway"),
        description: "Restart, inspect a specific config schema path, apply config, or update the gateway in-place (SIGUSR1). Use config.schema.lookup with a targeted dot path before config edits. Use config.patch for safe partial config updates (merges with existing). Use config.apply only when replacing entire config. Config writes hot-reload when possible and restart when required. Always pass a human-readable completion message via the `note` parameter so the system can deliver it to the user after restart.",
        parameters: GatewayToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const action = (0, common_js_1.readStringParam)(params, "action", { required: true });
            if (action === "restart") {
                if (!(0, commands_flags_js_1.isRestartEnabled)(opts?.config)) {
                    throw new Error("Gateway restart is disabled (commands.restart=false).");
                }
                const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey) ??
                    (0, string_coerce_js_1.normalizeOptionalString)(opts?.agentSessionKey);
                const delayMs = typeof params.delayMs === "number" && Number.isFinite(params.delayMs)
                    ? Math.floor(params.delayMs)
                    : undefined;
                const reason = (0, string_coerce_js_1.normalizeOptionalString)(params.reason)?.slice(0, 200);
                const note = (0, string_coerce_js_1.normalizeOptionalString)(params.note);
                // Extract channel + threadId for routing after restart.
                // Uses generic :thread: parsing plus plugin-owned session grammars.
                const { deliveryContext, threadId } = (0, sessions_js_1.extractDeliveryInfo)(sessionKey);
                const payload = {
                    kind: "restart",
                    status: "ok",
                    ts: Date.now(),
                    sessionKey,
                    deliveryContext,
                    threadId,
                    message: note ?? reason ?? null,
                    doctorHint: (0, restart_sentinel_js_1.formatDoctorNonInteractiveHint)(),
                    stats: {
                        mode: "gateway.restart",
                        reason,
                    },
                };
                try {
                    await (0, restart_sentinel_js_1.writeRestartSentinel)(payload);
                }
                catch {
                    // ignore: sentinel is best-effort
                }
                log.info(`gateway tool: restart requested (delayMs=${delayMs ?? "default"}, reason=${reason ?? "none"})`);
                const scheduled = (0, restart_js_1.scheduleGatewaySigusr1Restart)({
                    delayMs,
                    reason,
                });
                return (0, common_js_1.jsonResult)(scheduled);
            }
            const gatewayOpts = (0, gateway_js_1.readGatewayCallOptions)(params);
            const resolveGatewayWriteMeta = () => {
                const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey) ??
                    (0, string_coerce_js_1.normalizeOptionalString)(opts?.agentSessionKey);
                const note = (0, string_coerce_js_1.normalizeOptionalString)(params.note);
                const restartDelayMs = typeof params.restartDelayMs === "number" && Number.isFinite(params.restartDelayMs)
                    ? Math.floor(params.restartDelayMs)
                    : undefined;
                return { sessionKey, note, restartDelayMs };
            };
            const resolveConfigWriteParams = async () => {
                const raw = (0, common_js_1.readStringParam)(params, "raw", { required: true });
                const snapshot = await (0, gateway_js_1.callGatewayTool)("config.get", gatewayOpts, {});
                // Always fetch config.get so we can compare protected exec settings
                // against the current snapshot before forwarding any write RPC.
                const snapshotConfig = getSnapshotConfig(snapshot);
                let baseHash = (0, common_js_1.readStringParam)(params, "baseHash");
                if (!baseHash) {
                    baseHash = resolveBaseHashFromSnapshot(snapshot);
                }
                if (!baseHash) {
                    throw new Error("Missing baseHash from config snapshot.");
                }
                return { raw, baseHash, snapshotConfig, ...resolveGatewayWriteMeta() };
            };
            if (action === "config.get") {
                const result = await (0, gateway_js_1.callGatewayTool)("config.get", gatewayOpts, {});
                return (0, common_js_1.jsonResult)({ ok: true, result });
            }
            if (action === "config.schema.lookup") {
                const path = (0, common_js_1.readStringParam)(params, "path", {
                    required: true,
                    label: "path",
                });
                const result = await (0, gateway_js_1.callGatewayTool)("config.schema.lookup", gatewayOpts, { path });
                return (0, common_js_1.jsonResult)({ ok: true, result });
            }
            if (action === "config.apply") {
                const { raw, baseHash, snapshotConfig, sessionKey, note, restartDelayMs } = await resolveConfigWriteParams();
                assertGatewayConfigMutationAllowed({
                    action: "config.apply",
                    currentConfig: snapshotConfig,
                    raw,
                });
                const result = await (0, gateway_js_1.callGatewayTool)("config.apply", gatewayOpts, {
                    raw,
                    baseHash,
                    sessionKey,
                    note,
                    restartDelayMs,
                });
                return (0, common_js_1.jsonResult)({ ok: true, result });
            }
            if (action === "config.patch") {
                const { raw, baseHash, snapshotConfig, sessionKey, note, restartDelayMs } = await resolveConfigWriteParams();
                assertGatewayConfigMutationAllowed({
                    action: "config.patch",
                    currentConfig: snapshotConfig,
                    raw,
                });
                const result = await (0, gateway_js_1.callGatewayTool)("config.patch", gatewayOpts, {
                    raw,
                    baseHash,
                    sessionKey,
                    note,
                    restartDelayMs,
                });
                return (0, common_js_1.jsonResult)({ ok: true, result });
            }
            if (action === "update.run") {
                const { sessionKey, note, restartDelayMs } = resolveGatewayWriteMeta();
                const updateTimeoutMs = gatewayOpts.timeoutMs ?? DEFAULT_UPDATE_TIMEOUT_MS;
                const updateGatewayOpts = {
                    ...gatewayOpts,
                    timeoutMs: updateTimeoutMs,
                };
                const result = await (0, gateway_js_1.callGatewayTool)("update.run", updateGatewayOpts, {
                    sessionKey,
                    note,
                    restartDelayMs,
                    timeoutMs: updateTimeoutMs,
                });
                return (0, common_js_1.jsonResult)({ ok: true, result });
            }
            throw new Error(`Unknown action: ${action}`);
        },
    };
}
