"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SERVICE_AUDIT_CODES = void 0;
exports.needsNodeRuntimeMigration = needsNodeRuntimeMigration;
exports.readEmbeddedGatewayToken = readEmbeddedGatewayToken;
exports.checkTokenDrift = checkTokenDrift;
exports.auditGatewayServiceConfig = auditGatewayServiceConfig;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const launchd_js_1 = require("./launchd.js");
const runtime_binary_js_1 = require("./runtime-binary.js");
const runtime_paths_js_1 = require("./runtime-paths.js");
const service_env_js_1 = require("./service-env.js");
const systemd_js_1 = require("./systemd.js");
exports.SERVICE_AUDIT_CODES = {
    gatewayCommandMissing: "gateway-command-missing",
    gatewayEntrypointMismatch: "gateway-entrypoint-mismatch",
    gatewayPathMissing: "gateway-path-missing",
    gatewayPathMissingDirs: "gateway-path-missing-dirs",
    gatewayPathNonMinimal: "gateway-path-nonminimal",
    gatewayTokenEmbedded: "gateway-token-embedded",
    gatewayTokenMismatch: "gateway-token-mismatch",
    gatewayRuntimeBun: "gateway-runtime-bun",
    gatewayRuntimeNodeVersionManager: "gateway-runtime-node-version-manager",
    gatewayRuntimeNodeSystemMissing: "gateway-runtime-node-system-missing",
    gatewayTokenDrift: "gateway-token-drift",
    launchdKeepAlive: "launchd-keep-alive",
    launchdRunAtLoad: "launchd-run-at-load",
    systemdAfterNetworkOnline: "systemd-after-network-online",
    systemdRestartSec: "systemd-restart-sec",
    systemdWantsNetworkOnline: "systemd-wants-network-online",
};
function needsNodeRuntimeMigration(issues) {
    return issues.some((issue) => issue.code === exports.SERVICE_AUDIT_CODES.gatewayRuntimeBun ||
        issue.code === exports.SERVICE_AUDIT_CODES.gatewayRuntimeNodeVersionManager);
}
function hasGatewaySubcommand(programArguments) {
    return Boolean(programArguments?.some((arg) => arg === "gateway"));
}
function parseSystemdUnit(content) {
    const after = new Set();
    const wants = new Set();
    let restartSec;
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) {
            continue;
        }
        if (line.startsWith("#") || line.startsWith(";")) {
            continue;
        }
        if (line.startsWith("[")) {
            continue;
        }
        const idx = line.indexOf("=");
        if (idx <= 0) {
            continue;
        }
        const key = line.slice(0, idx).trim();
        const value = line.slice(idx + 1).trim();
        if (!value) {
            continue;
        }
        if (key === "After") {
            for (const entry of value.split(/\s+/)) {
                if (entry) {
                    after.add(entry);
                }
            }
        }
        else if (key === "Wants") {
            for (const entry of value.split(/\s+/)) {
                if (entry) {
                    wants.add(entry);
                }
            }
        }
        else if (key === "RestartSec") {
            restartSec = value;
        }
    }
    return { after, wants, restartSec };
}
function isRestartSecPreferred(value) {
    if (!value) {
        return false;
    }
    const parsed = Number.parseFloat(value);
    if (!Number.isFinite(parsed)) {
        return false;
    }
    return Math.abs(parsed - 5) < 0.01;
}
async function auditSystemdUnit(env, issues) {
    const unitPath = (0, systemd_js_1.resolveSystemdUserUnitPath)(env);
    let content = "";
    try {
        content = await promises_1.default.readFile(unitPath, "utf8");
    }
    catch {
        return;
    }
    const parsed = parseSystemdUnit(content);
    if (!parsed.after.has("network-online.target")) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.systemdAfterNetworkOnline,
            message: "Missing systemd After=network-online.target",
            detail: unitPath,
            level: "recommended",
        });
    }
    if (!parsed.wants.has("network-online.target")) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.systemdWantsNetworkOnline,
            message: "Missing systemd Wants=network-online.target",
            detail: unitPath,
            level: "recommended",
        });
    }
    if (!isRestartSecPreferred(parsed.restartSec)) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.systemdRestartSec,
            message: "RestartSec does not match the recommended 5s",
            detail: unitPath,
            level: "recommended",
        });
    }
}
async function auditLaunchdPlist(env, issues) {
    const plistPath = (0, launchd_js_1.resolveLaunchAgentPlistPath)(env);
    let content = "";
    try {
        content = await promises_1.default.readFile(plistPath, "utf8");
    }
    catch {
        return;
    }
    const hasRunAtLoad = /<key>RunAtLoad<\/key>\s*<true\s*\/>/i.test(content);
    const hasKeepAlive = /<key>KeepAlive<\/key>\s*<true\s*\/>/i.test(content);
    if (!hasRunAtLoad) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.launchdRunAtLoad,
            message: "LaunchAgent is missing RunAtLoad=true",
            detail: plistPath,
            level: "recommended",
        });
    }
    if (!hasKeepAlive) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.launchdKeepAlive,
            message: "LaunchAgent is missing KeepAlive=true",
            detail: plistPath,
            level: "recommended",
        });
    }
}
function auditGatewayCommand(programArguments, issues) {
    if (!programArguments || programArguments.length === 0) {
        return;
    }
    if (!hasGatewaySubcommand(programArguments)) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.gatewayCommandMissing,
            message: "Service command does not include the gateway subcommand",
            level: "aggressive",
        });
    }
}
function auditGatewayToken(command, issues, expectedGatewayToken) {
    const serviceToken = readEmbeddedGatewayToken(command);
    if (!serviceToken) {
        return;
    }
    issues.push({
        code: exports.SERVICE_AUDIT_CODES.gatewayTokenEmbedded,
        message: "Gateway service embeds OPENCLAW_GATEWAY_TOKEN and should be reinstalled.",
        detail: "Run `openclaw gateway install --force` to remove embedded service token.",
        level: "recommended",
    });
    const expectedToken = (0, string_coerce_js_1.normalizeOptionalString)(expectedGatewayToken);
    if (!expectedToken || serviceToken === expectedToken) {
        return;
    }
    issues.push({
        code: exports.SERVICE_AUDIT_CODES.gatewayTokenMismatch,
        message: "Gateway service OPENCLAW_GATEWAY_TOKEN does not match gateway.auth.token in openclaw.json",
        detail: "service token is stale",
        level: "recommended",
    });
}
function readEmbeddedGatewayToken(command) {
    if (!command) {
        return undefined;
    }
    if (command.environmentValueSources?.OPENCLAW_GATEWAY_TOKEN === "file") {
        return undefined;
    }
    return (0, string_coerce_js_1.normalizeOptionalString)(command.environment?.OPENCLAW_GATEWAY_TOKEN);
}
function getPathModule(platform) {
    return platform === "win32" ? node_path_1.default.win32 : node_path_1.default.posix;
}
function normalizePathEntry(entry, platform) {
    const pathModule = getPathModule(platform);
    const normalized = pathModule.normalize(entry).replaceAll("\\", "/");
    if (platform === "win32") {
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalized);
    }
    return normalized;
}
function auditGatewayServicePath(command, issues, env, platform) {
    if (platform === "win32") {
        return;
    }
    const servicePath = command?.environment?.PATH;
    if (!servicePath) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.gatewayPathMissing,
            message: "Gateway service PATH is not set; the daemon should use a minimal PATH.",
            level: "recommended",
        });
        return;
    }
    const expected = (0, service_env_js_1.getMinimalServicePathPartsFromEnv)({ platform, env });
    const parts = servicePath
        .split(getPathModule(platform).delimiter)
        .map((entry) => entry.trim())
        .filter(Boolean);
    const normalizedParts = new Set(parts.map((entry) => normalizePathEntry(entry, platform)));
    const normalizedExpected = new Set(expected.map((entry) => normalizePathEntry(entry, platform)));
    const missing = expected.filter((entry) => {
        const normalized = normalizePathEntry(entry, platform);
        return !normalizedParts.has(normalized);
    });
    if (missing.length > 0) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.gatewayPathMissingDirs,
            message: `Gateway service PATH missing required dirs: ${missing.join(", ")}`,
            level: "recommended",
        });
    }
    const nonMinimal = parts.filter((entry) => {
        const normalized = normalizePathEntry(entry, platform);
        if (normalizedExpected.has(normalized)) {
            return false;
        }
        return (normalized.includes("/.nvm/") ||
            normalized.includes("/.fnm/") ||
            normalized.includes("/.volta/") ||
            normalized.includes("/.asdf/") ||
            normalized.includes("/.n/") ||
            normalized.includes("/.nodenv/") ||
            normalized.includes("/.nodebrew/") ||
            normalized.includes("/nvs/") ||
            normalized.includes("/.local/share/pnpm/") ||
            normalized.includes("/pnpm/") ||
            normalized.endsWith("/pnpm"));
    });
    if (nonMinimal.length > 0) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.gatewayPathNonMinimal,
            message: "Gateway service PATH includes version managers or package managers; recommend a minimal PATH.",
            detail: nonMinimal.join(", "),
            level: "recommended",
        });
    }
}
async function auditGatewayRuntime(env, command, issues, platform) {
    const execPath = command?.programArguments?.[0];
    if (!execPath) {
        return;
    }
    if ((0, runtime_binary_js_1.isBunRuntime)(execPath)) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.gatewayRuntimeBun,
            message: "Gateway service uses Bun; Bun is incompatible with WhatsApp + Telegram channels.",
            detail: execPath,
            level: "recommended",
        });
        return;
    }
    if (!(0, runtime_binary_js_1.isNodeRuntime)(execPath)) {
        return;
    }
    if ((0, runtime_paths_js_1.isVersionManagedNodePath)(execPath, platform)) {
        issues.push({
            code: exports.SERVICE_AUDIT_CODES.gatewayRuntimeNodeVersionManager,
            message: "Gateway service uses Node from a version manager; it can break after upgrades.",
            detail: execPath,
            level: "recommended",
        });
        if (!(0, runtime_paths_js_1.isSystemNodePath)(execPath, env, platform)) {
            const systemNode = await (0, runtime_paths_js_1.resolveSystemNodePath)(env, platform);
            if (!systemNode) {
                issues.push({
                    code: exports.SERVICE_AUDIT_CODES.gatewayRuntimeNodeSystemMissing,
                    message: "System Node 22 LTS (22.14+) or Node 24 not found; install it before migrating away from version managers.",
                    level: "recommended",
                });
            }
        }
    }
}
/**
 * Check if the service's embedded token differs from the config file token.
 * Returns an issue if drift is detected (service will use old token after restart).
 */
function checkTokenDrift(params) {
    const serviceToken = (0, string_coerce_js_1.normalizeOptionalString)(params.serviceToken);
    const configToken = (0, string_coerce_js_1.normalizeOptionalString)(params.configToken);
    // Tokenless service units are canonical; no drift to report.
    if (!serviceToken) {
        return null;
    }
    if (configToken && serviceToken !== configToken) {
        return {
            code: exports.SERVICE_AUDIT_CODES.gatewayTokenDrift,
            message: "Config token differs from service token. The daemon will use the old token after restart.",
            detail: "Run `openclaw gateway install --force` to sync the token.",
            level: "recommended",
        };
    }
    return null;
}
async function auditGatewayServiceConfig(params) {
    const issues = [];
    const platform = params.platform ?? process.platform;
    auditGatewayCommand(params.command?.programArguments, issues);
    auditGatewayToken(params.command, issues, params.expectedGatewayToken);
    auditGatewayServicePath(params.command, issues, params.env, platform);
    await auditGatewayRuntime(params.env, params.command, issues, platform);
    if (platform === "linux") {
        await auditSystemdUnit(params.env, issues);
    }
    else if (platform === "darwin") {
        await auditLaunchdPlist(params.env, issues);
    }
    return { ok: issues.length === 0, issues };
}
