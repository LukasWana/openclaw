"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeRepairGatewayServiceConfig = maybeRepairGatewayServiceConfig;
exports.maybeScanExtraGatewayServices = maybeScanExtraGatewayServices;
const node_child_process_1 = require("node:child_process");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const config_js_1 = require("../config/config.js");
const paths_js_1 = require("../config/paths.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const inspect_js_1 = require("../daemon/inspect.js");
const runtime_paths_js_1 = require("../daemon/runtime-paths.js");
const service_audit_js_1 = require("../daemon/service-audit.js");
const service_js_1 = require("../daemon/service.js");
const systemd_js_1 = require("../daemon/systemd.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const note_js_1 = require("../terminal/note.js");
const daemon_install_helpers_js_1 = require("./daemon-install-helpers.js");
const daemon_runtime_js_1 = require("./daemon-runtime.js");
const doctor_gateway_auth_token_js_1 = require("./doctor-gateway-auth-token.js");
const doctor_repair_mode_js_1 = require("./doctor-repair-mode.js");
const execFileAsync = (0, node_util_1.promisify)(node_child_process_1.execFile);
function detectGatewayRuntime(programArguments) {
    const first = programArguments?.[0];
    if (first) {
        const base = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(first));
        if (base === "bun" || base === "bun.exe") {
            return "bun";
        }
        if (base === "node" || base === "node.exe") {
            return "node";
        }
    }
    return daemon_runtime_js_1.DEFAULT_GATEWAY_DAEMON_RUNTIME;
}
function findGatewayEntrypoint(programArguments) {
    if (!programArguments || programArguments.length === 0) {
        return null;
    }
    const gatewayIndex = programArguments.indexOf("gateway");
    if (gatewayIndex <= 0) {
        return null;
    }
    return programArguments[gatewayIndex - 1] ?? null;
}
async function normalizeExecutablePath(value) {
    const resolvedPath = node_path_1.default.resolve(value);
    try {
        return await promises_1.default.realpath(resolvedPath);
    }
    catch {
        return resolvedPath;
    }
}
function extractDetailPath(detail, prefix) {
    if (!detail.startsWith(prefix)) {
        return null;
    }
    const value = detail.slice(prefix.length).trim();
    return value.length > 0 ? value : null;
}
async function cleanupLegacyLaunchdService(params) {
    const domain = typeof process.getuid === "function" ? `gui/${process.getuid()}` : "gui/501";
    await execFileAsync("launchctl", ["bootout", domain, params.plistPath]).catch(() => undefined);
    await execFileAsync("launchctl", ["unload", params.plistPath]).catch(() => undefined);
    const trashDir = node_path_1.default.join(node_os_1.default.homedir(), ".Trash");
    try {
        await promises_1.default.mkdir(trashDir, { recursive: true });
    }
    catch {
        // ignore
    }
    try {
        await promises_1.default.access(params.plistPath);
    }
    catch {
        return null;
    }
    const dest = node_path_1.default.join(trashDir, `${params.label}-${Date.now()}.plist`);
    try {
        await promises_1.default.rename(params.plistPath, dest);
        return dest;
    }
    catch {
        return null;
    }
}
function classifyLegacyServices(legacyServices) {
    const darwinUserServices = [];
    const linuxUserServices = [];
    const failed = [];
    for (const svc of legacyServices) {
        if (svc.platform === "darwin") {
            if (svc.scope === "user") {
                darwinUserServices.push(svc);
            }
            else {
                failed.push(`${svc.label} (${svc.scope})`);
            }
            continue;
        }
        if (svc.platform === "linux") {
            if (svc.scope === "user") {
                linuxUserServices.push(svc);
            }
            else {
                failed.push(`${svc.label} (${svc.scope})`);
            }
            continue;
        }
        failed.push(`${svc.label} (${svc.platform})`);
    }
    return { darwinUserServices, linuxUserServices, failed };
}
async function cleanupLegacyDarwinServices(services) {
    const removed = [];
    const failed = [];
    for (const svc of services) {
        const plistPath = extractDetailPath(svc.detail, "plist:");
        if (!plistPath) {
            failed.push(`${svc.label} (missing plist path)`);
            continue;
        }
        const dest = await cleanupLegacyLaunchdService({
            label: svc.label,
            plistPath,
        });
        removed.push(dest ? `${svc.label} -> ${dest}` : svc.label);
    }
    return { removed, failed };
}
async function cleanupLegacyLinuxUserServices(services, runtime) {
    const removed = [];
    const failed = [];
    try {
        const removedUnits = await (0, systemd_js_1.uninstallLegacySystemdUnits)({
            env: process.env,
            stdout: process.stdout,
        });
        const removedByLabel = new Map(removedUnits.map((unit) => [`${unit.name}.service`, unit]));
        for (const svc of services) {
            const removedUnit = removedByLabel.get(svc.label);
            if (!removedUnit) {
                failed.push(`${svc.label} (legacy unit name not recognized)`);
                continue;
            }
            removed.push(`${svc.label} -> ${removedUnit.unitPath}`);
        }
    }
    catch (err) {
        runtime.error(`Legacy Linux gateway cleanup failed: ${String(err)}`);
        for (const svc of services) {
            failed.push(`${svc.label} (linux cleanup failed)`);
        }
    }
    return { removed, failed };
}
async function maybeRepairGatewayServiceConfig(cfg, mode, runtime, prompter) {
    if ((0, paths_js_1.resolveIsNixMode)(process.env)) {
        (0, note_js_1.note)("Nix mode detected; skip service updates.", "Gateway");
        return;
    }
    if (mode === "remote") {
        (0, note_js_1.note)("Gateway mode is remote; skipped local service audit.", "Gateway");
        return;
    }
    const service = (0, service_js_1.resolveGatewayService)();
    let command = null;
    try {
        command = await service.readCommand(process.env);
    }
    catch {
        command = null;
    }
    if (!command) {
        return;
    }
    const tokenRefConfigured = Boolean((0, types_secrets_js_1.resolveSecretInputRef)({
        value: cfg.gateway?.auth?.token,
        defaults: cfg.secrets?.defaults,
    }).ref);
    const gatewayTokenResolution = await (0, doctor_gateway_auth_token_js_1.resolveGatewayAuthTokenForService)(cfg, process.env);
    if (gatewayTokenResolution.unavailableReason) {
        (0, note_js_1.note)(`Unable to verify gateway service token drift: ${gatewayTokenResolution.unavailableReason}`, "Gateway service config");
    }
    const expectedGatewayToken = tokenRefConfigured ? undefined : gatewayTokenResolution.token;
    const audit = await (0, service_audit_js_1.auditGatewayServiceConfig)({
        env: process.env,
        command,
        expectedGatewayToken,
    });
    const serviceToken = (0, service_audit_js_1.readEmbeddedGatewayToken)(command);
    if (tokenRefConfigured && serviceToken) {
        audit.issues.push({
            code: service_audit_js_1.SERVICE_AUDIT_CODES.gatewayTokenMismatch,
            message: "Gateway service OPENCLAW_GATEWAY_TOKEN should be unset when gateway.auth.token is SecretRef-managed",
            detail: "service token is stale",
            level: "recommended",
        });
    }
    const needsNodeRuntime = (0, service_audit_js_1.needsNodeRuntimeMigration)(audit.issues);
    const systemNodeInfo = needsNodeRuntime
        ? await (0, runtime_paths_js_1.resolveSystemNodeInfo)({ env: process.env })
        : null;
    const systemNodePath = systemNodeInfo?.supported ? systemNodeInfo.path : null;
    if (needsNodeRuntime && !systemNodePath) {
        const warning = (0, runtime_paths_js_1.renderSystemNodeWarning)(systemNodeInfo);
        if (warning) {
            (0, note_js_1.note)(warning, "Gateway runtime");
        }
        (0, note_js_1.note)("System Node 22 LTS (22.14+) or Node 24 not found. Install via Homebrew/apt/choco and rerun doctor to migrate off Bun/version managers.", "Gateway runtime");
    }
    const port = (0, paths_js_1.resolveGatewayPort)(cfg, process.env);
    const runtimeChoice = detectGatewayRuntime(command.programArguments);
    const { programArguments } = await (0, daemon_install_helpers_js_1.buildGatewayInstallPlan)({
        env: process.env,
        port,
        runtime: needsNodeRuntime && systemNodePath ? "node" : runtimeChoice,
        nodePath: systemNodePath ?? undefined,
        warn: (message, title) => (0, note_js_1.note)(message, title),
        config: cfg,
    });
    const expectedEntrypoint = findGatewayEntrypoint(programArguments);
    const currentEntrypoint = findGatewayEntrypoint(command.programArguments);
    const normalizedExpectedEntrypoint = expectedEntrypoint
        ? await normalizeExecutablePath(expectedEntrypoint)
        : null;
    const normalizedCurrentEntrypoint = currentEntrypoint
        ? await normalizeExecutablePath(currentEntrypoint)
        : null;
    if (normalizedExpectedEntrypoint &&
        normalizedCurrentEntrypoint &&
        normalizedExpectedEntrypoint !== normalizedCurrentEntrypoint) {
        audit.issues.push({
            code: service_audit_js_1.SERVICE_AUDIT_CODES.gatewayEntrypointMismatch,
            message: "Gateway service entrypoint does not match the current install.",
            detail: `${currentEntrypoint} -> ${expectedEntrypoint}`,
            level: "recommended",
        });
    }
    if (audit.issues.length === 0) {
        return;
    }
    (0, note_js_1.note)(audit.issues
        .map((issue) => issue.detail ? `- ${issue.message} (${issue.detail})` : `- ${issue.message}`)
        .join("\n"), "Gateway service config");
    const aggressiveIssues = audit.issues.filter((issue) => issue.level === "aggressive");
    const needsAggressive = aggressiveIssues.length > 0;
    if (needsAggressive && !prompter.shouldForce) {
        (0, note_js_1.note)("Custom or unexpected service edits detected. Rerun with --force to overwrite.", "Gateway service config");
    }
    const repair = needsAggressive
        ? await prompter.confirmAggressiveAutoFix({
            message: "Overwrite gateway service config with current defaults now?",
            initialValue: prompter.shouldForce,
        })
        : await prompter.confirmAutoFix({
            message: "Update gateway service config to the recommended defaults now?",
            initialValue: true,
        });
    if (!repair) {
        return;
    }
    const updateRepairMode = (0, doctor_repair_mode_js_1.isDoctorUpdateRepairMode)(prompter.repairMode);
    const serviceEmbeddedToken = (0, service_audit_js_1.readEmbeddedGatewayToken)(command);
    const gatewayTokenForRepair = expectedGatewayToken ?? serviceEmbeddedToken;
    const configuredGatewayToken = typeof cfg.gateway?.auth?.token === "string"
        ? (0, string_coerce_js_1.normalizeOptionalString)(cfg.gateway.auth.token)
        : undefined;
    let cfgForServiceInstall = cfg;
    if (!updateRepairMode &&
        !tokenRefConfigured &&
        !configuredGatewayToken &&
        gatewayTokenForRepair) {
        const nextCfg = {
            ...cfg,
            gateway: {
                ...cfg.gateway,
                auth: {
                    ...cfg.gateway?.auth,
                    mode: cfg.gateway?.auth?.mode ?? "token",
                    token: gatewayTokenForRepair,
                },
            },
        };
        try {
            await (0, config_js_1.writeConfigFile)(nextCfg);
            cfgForServiceInstall = nextCfg;
            (0, note_js_1.note)(expectedGatewayToken
                ? "Persisted gateway.auth.token from environment before reinstalling service."
                : "Persisted gateway.auth.token from existing service definition before reinstalling service.", "Gateway");
        }
        catch (err) {
            runtime.error(`Failed to persist gateway.auth.token before service repair: ${String(err)}`);
            return;
        }
    }
    const updatedPort = (0, paths_js_1.resolveGatewayPort)(cfgForServiceInstall, process.env);
    const updatedPlan = await (0, daemon_install_helpers_js_1.buildGatewayInstallPlan)({
        env: process.env,
        port: updatedPort,
        runtime: needsNodeRuntime && systemNodePath ? "node" : runtimeChoice,
        nodePath: systemNodePath ?? undefined,
        warn: (message, title) => (0, note_js_1.note)(message, title),
        config: cfgForServiceInstall,
    });
    try {
        await (updateRepairMode ? service.stage : service.install)({
            env: process.env,
            stdout: process.stdout,
            programArguments: updatedPlan.programArguments,
            workingDirectory: updatedPlan.workingDirectory,
            environment: updatedPlan.environment,
        });
    }
    catch (err) {
        runtime.error(`Gateway service update failed: ${String(err)}`);
    }
}
async function maybeScanExtraGatewayServices(options, runtime, prompter) {
    const extraServices = await (0, inspect_js_1.findExtraGatewayServices)(process.env, {
        deep: options.deep,
    });
    if (extraServices.length === 0) {
        return;
    }
    (0, note_js_1.note)(extraServices.map((svc) => `- ${svc.label} (${svc.scope}, ${svc.detail})`).join("\n"), "Other gateway-like services detected");
    const legacyServices = extraServices.filter((svc) => svc.legacy === true);
    if (legacyServices.length > 0) {
        const shouldRemove = await prompter.confirmRuntimeRepair({
            message: "Remove legacy gateway services now?",
            initialValue: true,
        });
        if (shouldRemove) {
            const removed = [];
            const { darwinUserServices, linuxUserServices, failed } = classifyLegacyServices(legacyServices);
            if (darwinUserServices.length > 0) {
                const result = await cleanupLegacyDarwinServices(darwinUserServices);
                removed.push(...result.removed);
                failed.push(...result.failed);
            }
            if (linuxUserServices.length > 0) {
                const result = await cleanupLegacyLinuxUserServices(linuxUserServices, runtime);
                removed.push(...result.removed);
                failed.push(...result.failed);
            }
            if (removed.length > 0) {
                (0, note_js_1.note)(removed.map((line) => `- ${line}`).join("\n"), "Legacy gateway removed");
            }
            if (failed.length > 0) {
                (0, note_js_1.note)(failed.map((line) => `- ${line}`).join("\n"), "Legacy gateway cleanup skipped");
            }
            if (removed.length > 0) {
                runtime.log("Legacy gateway services removed. Installing OpenClaw gateway next.");
            }
        }
    }
    const cleanupHints = (0, inspect_js_1.renderGatewayServiceCleanupHints)();
    if (cleanupHints.length > 0) {
        (0, note_js_1.note)(cleanupHints.map((hint) => `- ${hint}`).join("\n"), "Cleanup hints");
    }
    (0, note_js_1.note)([
        "Recommendation: run a single gateway per machine for most setups.",
        "One gateway supports multiple agents.",
        "If you need multiple gateways (e.g., a rescue bot on the same host), isolate ports + config/state (see docs: /gateway#multiple-gateways-same-host).",
    ].join("\n"), "Gateway recommendation");
}
