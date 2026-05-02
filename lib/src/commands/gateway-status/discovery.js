"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.serializeGatewayDiscoveryBeacon = void 0;
exports.inferSshTargetFromRemoteUrl = inferSshTargetFromRemoteUrl;
exports.buildSshTarget = buildSshTarget;
exports.resolveSshTarget = resolveSshTarget;
exports.pickAutoSshTargetFromDiscovery = pickAutoSshTargetFromDiscovery;
const gateway_discovery_targets_js_1 = require("../../infra/gateway-discovery-targets.js");
Object.defineProperty(exports, "serializeGatewayDiscoveryBeacon", { enumerable: true, get: function () { return gateway_discovery_targets_js_1.serializeGatewayDiscoveryBeacon; } });
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function inferSshTargetFromRemoteUrl(rawUrl) {
    if (typeof rawUrl !== "string") {
        return null;
    }
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(rawUrl) ?? "";
    if (!trimmed) {
        return null;
    }
    let host = null;
    try {
        host = new URL(trimmed).hostname || null;
    }
    catch {
        return null;
    }
    if (!host) {
        return null;
    }
    const user = (0, string_coerce_js_1.normalizeOptionalString)(process.env.USER) ?? "";
    return user ? `${user}@${host}` : host;
}
function buildSshTarget(input) {
    const host = (0, string_coerce_js_1.normalizeOptionalString)(input.host) ?? "";
    if (!host) {
        return null;
    }
    const user = (0, string_coerce_js_1.normalizeOptionalString)(input.user) ?? "";
    const base = user ? `${user}@${host}` : host;
    const port = input.port ?? 22;
    if (port && port !== 22) {
        return `${base}:${port}`;
    }
    return base;
}
async function resolveSshTarget(params) {
    const [{ resolveSshConfig }, { parseSshTarget }] = await Promise.all([
        params.loadSshConfigModule(),
        params.loadSshTunnelModule(),
    ]);
    const parsed = parseSshTarget(params.rawTarget);
    if (!parsed) {
        return null;
    }
    const config = await resolveSshConfig(parsed, {
        identity: params.identity ?? undefined,
        timeoutMs: Math.min(800, params.overallTimeoutMs),
    });
    if (!config) {
        return { target: params.rawTarget, identity: params.identity ?? undefined };
    }
    const target = buildSshTarget({
        user: config.user ?? parsed.user,
        host: config.host ?? parsed.host,
        port: config.port ?? parsed.port,
    });
    if (!target) {
        return { target: params.rawTarget, identity: params.identity ?? undefined };
    }
    const identityFile = params.identity ??
        config.identityFiles.find((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry)) ??
        undefined;
    return { target, identity: identityFile };
}
function pickAutoSshTargetFromDiscovery(params) {
    for (const beacon of params.discovery) {
        const sshTarget = (0, gateway_discovery_targets_js_1.buildGatewayDiscoveryTarget)(beacon, {
            sshUser: params.sshUser ?? undefined,
        }).sshTarget;
        if (!sshTarget) {
            continue;
        }
        if (params.parseSshTarget(sshTarget)) {
            return sshTarget;
        }
    }
    return null;
}
