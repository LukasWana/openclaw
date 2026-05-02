"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveDoctorMode = resolveDoctorMode;
exports.resolveDoctorHealthContributions = resolveDoctorHealthContributions;
exports.runDoctorHealthContributions = runDoctorHealthContributions;
const node_fs_1 = __importDefault(require("node:fs"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const defaults_js_1 = require("../agents/defaults.js");
const model_catalog_js_1 = require("../agents/model-catalog.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const command_format_js_1 = require("../cli/command-format.js");
const doctor_auth_legacy_oauth_js_1 = require("../commands/doctor-auth-legacy-oauth.js");
const doctor_auth_js_1 = require("../commands/doctor-auth.js");
const doctor_bootstrap_size_js_1 = require("../commands/doctor-bootstrap-size.js");
const doctor_browser_js_1 = require("../commands/doctor-browser.js");
const doctor_bundled_plugin_runtime_deps_js_1 = require("../commands/doctor-bundled-plugin-runtime-deps.js");
const doctor_claude_cli_js_1 = require("../commands/doctor-claude-cli.js");
const doctor_completion_js_1 = require("../commands/doctor-completion.js");
const doctor_cron_js_1 = require("../commands/doctor-cron.js");
const doctor_gateway_daemon_flow_js_1 = require("../commands/doctor-gateway-daemon-flow.js");
const doctor_gateway_health_js_1 = require("../commands/doctor-gateway-health.js");
const doctor_gateway_services_js_1 = require("../commands/doctor-gateway-services.js");
const doctor_memory_search_js_1 = require("../commands/doctor-memory-search.js");
const doctor_platform_notes_js_1 = require("../commands/doctor-platform-notes.js");
const doctor_plugin_manifests_js_1 = require("../commands/doctor-plugin-manifests.js");
const doctor_sandbox_js_1 = require("../commands/doctor-sandbox.js");
const doctor_security_js_1 = require("../commands/doctor-security.js");
const doctor_session_locks_js_1 = require("../commands/doctor-session-locks.js");
const doctor_state_integrity_js_1 = require("../commands/doctor-state-integrity.js");
const doctor_state_migrations_js_1 = require("../commands/doctor-state-migrations.js");
const doctor_workspace_status_js_1 = require("../commands/doctor-workspace-status.js");
const doctor_workspace_js_1 = require("../commands/doctor-workspace.js");
const oauth_tls_preflight_js_1 = require("../commands/oauth-tls-preflight.js");
const onboard_helpers_js_1 = require("../commands/onboard-helpers.js");
const systemd_linger_js_1 = require("../commands/systemd-linger.js");
const config_js_1 = require("../config/config.js");
const logging_js_1 = require("../config/logging.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const service_js_1 = require("../daemon/service.js");
const auth_mode_policy_js_1 = require("../gateway/auth-mode-policy.js");
const auth_js_1 = require("../gateway/auth.js");
const call_js_1 = require("../gateway/call.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const doctor_startup_channel_maintenance_js_1 = require("./doctor-startup-channel-maintenance.js");
function resolveDoctorMode(cfg) {
    return cfg.gateway?.mode === "remote" ? "remote" : "local";
}
function createDoctorHealthContribution(params) {
    return {
        id: params.id,
        kind: "core",
        surface: "health",
        option: {
            value: params.id,
            label: params.label,
            ...(params.hint ? { hint: params.hint } : {}),
        },
        source: "doctor",
        run: params.run,
    };
}
async function runGatewayConfigHealth(ctx) {
    if (!ctx.cfg.gateway?.mode) {
        const lines = [
            "gateway.mode is unset; gateway start will be blocked.",
            `Fix: run ${(0, command_format_js_1.formatCliCommand)("openclaw configure")} and set Gateway mode (local/remote).`,
            `Or set directly: ${(0, command_format_js_1.formatCliCommand)("openclaw config set gateway.mode local")}`,
        ];
        if (!node_fs_1.default.existsSync(ctx.configPath)) {
            lines.push(`Missing config: run ${(0, command_format_js_1.formatCliCommand)("openclaw setup")} first.`);
        }
        (0, note_js_1.note)(lines.join("\n"), "Gateway");
    }
    if (resolveDoctorMode(ctx.cfg) === "local" && (0, auth_mode_policy_js_1.hasAmbiguousGatewayAuthModeConfig)(ctx.cfg)) {
        (0, note_js_1.note)([
            "gateway.auth.token and gateway.auth.password are both configured while gateway.auth.mode is unset.",
            "Set an explicit mode to avoid ambiguous auth selection and startup/runtime failures.",
            `Set token mode: ${(0, command_format_js_1.formatCliCommand)("openclaw config set gateway.auth.mode token")}`,
            `Set password mode: ${(0, command_format_js_1.formatCliCommand)("openclaw config set gateway.auth.mode password")}`,
        ].join("\n"), "Gateway auth");
    }
}
async function runAuthProfileHealth(ctx) {
    ctx.cfg = await (0, doctor_auth_legacy_oauth_js_1.maybeRepairLegacyOAuthProfileIds)(ctx.cfg, ctx.prompter);
    await (0, doctor_auth_js_1.noteAuthProfileHealth)({
        cfg: ctx.cfg,
        prompter: ctx.prompter,
        allowKeychainPrompt: ctx.options.nonInteractive !== true && process.stdin.isTTY,
    });
    (0, doctor_auth_js_1.noteLegacyCodexProviderOverride)(ctx.cfg);
    ctx.gatewayDetails = (0, call_js_1.buildGatewayConnectionDetails)({ config: ctx.cfg });
    if (ctx.gatewayDetails.remoteFallbackNote) {
        (0, note_js_1.note)(ctx.gatewayDetails.remoteFallbackNote, "Gateway");
    }
}
async function runGatewayAuthHealth(ctx) {
    if (resolveDoctorMode(ctx.cfg) !== "local" || !ctx.sourceConfigValid) {
        return;
    }
    const gatewayTokenRef = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: ctx.cfg.gateway?.auth?.token,
        defaults: ctx.cfg.secrets?.defaults,
    }).ref;
    const auth = (0, auth_js_1.resolveGatewayAuth)({
        authConfig: ctx.cfg.gateway?.auth,
        tailscaleMode: ctx.cfg.gateway?.tailscale?.mode ?? "off",
    });
    const needsToken = auth.mode !== "password" && (auth.mode !== "token" || !auth.token);
    if (!needsToken) {
        return;
    }
    if (gatewayTokenRef) {
        (0, note_js_1.note)([
            "Gateway token is managed via SecretRef and is currently unavailable.",
            "Doctor will not overwrite gateway.auth.token with a plaintext value.",
            "Resolve/rotate the external secret source, then rerun doctor.",
        ].join("\n"), "Gateway auth");
        return;
    }
    (0, note_js_1.note)("Gateway auth is off or missing a token. Token auth is now the recommended default (including loopback).", "Gateway auth");
    const shouldSetToken = ctx.options.generateGatewayToken === true
        ? true
        : ctx.options.nonInteractive === true
            ? false
            : await ctx.prompter.confirmAutoFix({
                message: "Generate and configure a gateway token now?",
                initialValue: true,
            });
    if (!shouldSetToken) {
        return;
    }
    const nextToken = (0, onboard_helpers_js_1.randomToken)();
    ctx.cfg = {
        ...ctx.cfg,
        gateway: {
            ...ctx.cfg.gateway,
            auth: {
                ...ctx.cfg.gateway?.auth,
                mode: "token",
                token: nextToken,
            },
        },
    };
    (0, note_js_1.note)("Gateway token configured.", "Gateway auth");
}
async function runClaudeCliHealth(ctx) {
    (0, doctor_claude_cli_js_1.noteClaudeCliHealth)(ctx.cfg);
}
async function runLegacyStateHealth(ctx) {
    const legacyState = await (0, doctor_state_migrations_js_1.detectLegacyStateMigrations)({ cfg: ctx.cfg });
    if (legacyState.preview.length === 0) {
        return;
    }
    (0, note_js_1.note)(legacyState.preview.join("\n"), "Legacy state detected");
    const migrate = ctx.options.nonInteractive === true
        ? true
        : await ctx.prompter.confirm({
            message: "Migrate legacy state (sessions/agent/WhatsApp auth) now?",
            initialValue: true,
        });
    if (!migrate) {
        return;
    }
    const migrated = await (0, doctor_state_migrations_js_1.runLegacyStateMigrations)({
        detected: legacyState,
    });
    if (migrated.changes.length > 0) {
        (0, note_js_1.note)(migrated.changes.join("\n"), "Doctor changes");
    }
    if (migrated.warnings.length > 0) {
        (0, note_js_1.note)(migrated.warnings.join("\n"), "Doctor warnings");
    }
}
async function runLegacyPluginManifestHealth(ctx) {
    await (0, doctor_plugin_manifests_js_1.maybeRepairLegacyPluginManifestContracts)({
        env: process.env,
        runtime: ctx.runtime,
        prompter: ctx.prompter,
    });
}
async function runBundledPluginRuntimeDepsHealth(ctx) {
    await (0, doctor_bundled_plugin_runtime_deps_js_1.maybeRepairBundledPluginRuntimeDeps)({
        runtime: ctx.runtime,
        prompter: ctx.prompter,
    });
}
async function runStateIntegrityHealth(ctx) {
    await (0, doctor_state_integrity_js_1.noteStateIntegrity)(ctx.cfg, ctx.prompter, ctx.configPath);
}
async function runSessionLocksHealth(ctx) {
    await (0, doctor_session_locks_js_1.noteSessionLockHealth)({ shouldRepair: ctx.prompter.shouldRepair });
}
async function runLegacyCronHealth(ctx) {
    await (0, doctor_cron_js_1.maybeRepairLegacyCronStore)({
        cfg: ctx.cfg,
        options: ctx.options,
        prompter: ctx.prompter,
    });
}
async function runSandboxHealth(ctx) {
    ctx.cfg = await (0, doctor_sandbox_js_1.maybeRepairSandboxImages)(ctx.cfg, ctx.runtime, ctx.prompter);
    (0, doctor_sandbox_js_1.noteSandboxScopeWarnings)(ctx.cfg);
}
async function runGatewayServicesHealth(ctx) {
    await (0, doctor_gateway_services_js_1.maybeScanExtraGatewayServices)(ctx.options, ctx.runtime, ctx.prompter);
    await (0, doctor_gateway_services_js_1.maybeRepairGatewayServiceConfig)(ctx.cfg, resolveDoctorMode(ctx.cfg), ctx.runtime, ctx.prompter);
    await (0, doctor_platform_notes_js_1.noteMacLaunchAgentOverrides)();
    await (0, doctor_platform_notes_js_1.noteMacLaunchctlGatewayEnvOverrides)(ctx.cfg);
}
async function runStartupChannelMaintenanceHealth(ctx) {
    await (0, doctor_startup_channel_maintenance_js_1.maybeRunDoctorStartupChannelMaintenance)({
        cfg: ctx.cfg,
        env: process.env,
        runtime: ctx.runtime,
        shouldRepair: ctx.prompter.shouldRepair,
    });
}
async function runSecurityHealth(ctx) {
    await (0, doctor_security_js_1.noteSecurityWarnings)(ctx.cfg);
}
async function runBrowserHealth(ctx) {
    await (0, doctor_browser_js_1.noteChromeMcpBrowserReadiness)(ctx.cfg);
}
async function runOpenAIOAuthTlsHealth(ctx) {
    await (0, oauth_tls_preflight_js_1.noteOpenAIOAuthTlsPrerequisites)({
        cfg: ctx.cfg,
        deep: ctx.options.deep === true,
    });
}
async function runHooksModelHealth(ctx) {
    if (!ctx.cfg.hooks?.gmail?.model?.trim()) {
        return;
    }
    const hooksModelRef = (0, model_selection_js_1.resolveHooksGmailModel)({
        cfg: ctx.cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
    });
    if (!hooksModelRef) {
        (0, note_js_1.note)(`- hooks.gmail.model "${ctx.cfg.hooks.gmail.model}" could not be resolved`, "Hooks");
        return;
    }
    const { provider: defaultProvider, model: defaultModel } = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg: ctx.cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: ctx.cfg });
    const status = (0, model_selection_js_1.getModelRefStatus)({
        cfg: ctx.cfg,
        catalog,
        ref: hooksModelRef,
        defaultProvider,
        defaultModel,
    });
    const warnings = [];
    if (!status.allowed) {
        warnings.push(`- hooks.gmail.model "${status.key}" not in agents.defaults.models allowlist (will use primary instead)`);
    }
    if (!status.inCatalog) {
        warnings.push(`- hooks.gmail.model "${status.key}" not in the model catalog (may fail at runtime)`);
    }
    if (warnings.length > 0) {
        (0, note_js_1.note)(warnings.join("\n"), "Hooks");
    }
}
async function runSystemdLingerHealth(ctx) {
    if (ctx.options.nonInteractive === true ||
        process.platform !== "linux" ||
        resolveDoctorMode(ctx.cfg) !== "local") {
        return;
    }
    const service = (0, service_js_1.resolveGatewayService)();
    let loaded = false;
    try {
        loaded = await service.isLoaded({ env: process.env });
    }
    catch {
        loaded = false;
    }
    if (!loaded) {
        return;
    }
    await (0, systemd_linger_js_1.ensureSystemdUserLingerInteractive)({
        runtime: ctx.runtime,
        prompter: {
            confirm: async (p) => ctx.prompter.confirm(p),
            note: note_js_1.note,
        },
        reason: "Gateway runs as a systemd user service. Without lingering, systemd stops the user session on logout/idle and kills the Gateway.",
        requireConfirm: true,
    });
}
async function runWorkspaceStatusHealth(ctx) {
    (0, doctor_workspace_status_js_1.noteWorkspaceStatus)(ctx.cfg);
}
async function runBootstrapSizeHealth(ctx) {
    await (0, doctor_bootstrap_size_js_1.noteBootstrapFileSize)(ctx.cfg);
}
async function runShellCompletionHealth(ctx) {
    await (0, doctor_completion_js_1.doctorShellCompletion)(ctx.runtime, ctx.prompter, {
        nonInteractive: ctx.options.nonInteractive,
    });
}
async function runGatewayHealthChecks(ctx) {
    const { healthOk } = await (0, doctor_gateway_health_js_1.checkGatewayHealth)({
        runtime: ctx.runtime,
        cfg: ctx.cfg,
        timeoutMs: ctx.options.nonInteractive === true ? 3000 : 10000,
    });
    ctx.healthOk = healthOk;
    ctx.gatewayMemoryProbe = healthOk
        ? await (0, doctor_gateway_health_js_1.probeGatewayMemoryStatus)({
            cfg: ctx.cfg,
            timeoutMs: ctx.options.nonInteractive === true ? 3000 : 10000,
        })
        : { checked: false, ready: false };
}
async function runMemorySearchHealthContribution(ctx) {
    await (0, doctor_memory_search_js_1.maybeRepairMemoryRecallHealth)({
        cfg: ctx.cfg,
        prompter: ctx.prompter,
    });
    await (0, doctor_memory_search_js_1.noteMemorySearchHealth)(ctx.cfg, {
        gatewayMemoryProbe: ctx.gatewayMemoryProbe ?? { checked: false, ready: false },
    });
    await (0, doctor_memory_search_js_1.noteMemoryRecallHealth)(ctx.cfg);
}
async function runGatewayDaemonHealth(ctx) {
    await (0, doctor_gateway_daemon_flow_js_1.maybeRepairGatewayDaemon)({
        cfg: ctx.cfg,
        runtime: ctx.runtime,
        prompter: ctx.prompter,
        options: ctx.options,
        gatewayDetailsMessage: ctx.gatewayDetails?.message ?? "",
        healthOk: ctx.healthOk ?? false,
    });
}
async function runWriteConfigHealth(ctx) {
    const shouldWriteConfig = ctx.configResult.shouldWriteConfig ||
        JSON.stringify(ctx.cfg) !== JSON.stringify(ctx.cfgForPersistence);
    if (shouldWriteConfig) {
        ctx.cfg = (0, onboard_helpers_js_1.applyWizardMetadata)(ctx.cfg, {
            command: "doctor",
            mode: resolveDoctorMode(ctx.cfg),
        });
        await (0, config_js_1.writeConfigFile)(ctx.cfg);
        (0, logging_js_1.logConfigUpdated)(ctx.runtime);
        const backupPath = `${config_js_1.CONFIG_PATH}.bak`;
        if (node_fs_1.default.existsSync(backupPath)) {
            ctx.runtime.log(`Backup: ${(0, utils_js_1.shortenHomePath)(backupPath)}`);
        }
        return;
    }
    if (!ctx.prompter.shouldRepair) {
        ctx.runtime.log(`Run "${(0, command_format_js_1.formatCliCommand)("openclaw doctor --fix")}" to apply changes.`);
    }
}
async function runWorkspaceSuggestionsHealth(ctx) {
    if (ctx.options.workspaceSuggestions === false) {
        return;
    }
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(ctx.cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(ctx.cfg));
    (0, doctor_state_integrity_js_1.noteWorkspaceBackupTip)(workspaceDir);
    if (await (0, doctor_workspace_js_1.shouldSuggestMemorySystem)(workspaceDir)) {
        (0, note_js_1.note)(doctor_workspace_js_1.MEMORY_SYSTEM_PROMPT, "Workspace");
    }
}
async function runFinalConfigValidationHealth(_ctx) {
    const finalSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (finalSnapshot.exists && !finalSnapshot.valid) {
        _ctx.runtime.error("Invalid config:");
        for (const issue of finalSnapshot.issues) {
            const path = issue.path || "<root>";
            _ctx.runtime.error(`- ${path}: ${issue.message}`);
        }
    }
}
function resolveDoctorHealthContributions() {
    return [
        createDoctorHealthContribution({
            id: "doctor:gateway-config",
            label: "Gateway config",
            run: runGatewayConfigHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:auth-profiles",
            label: "Auth profiles",
            run: runAuthProfileHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:claude-cli",
            label: "Claude CLI",
            run: runClaudeCliHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:gateway-auth",
            label: "Gateway auth",
            run: runGatewayAuthHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:legacy-state",
            label: "Legacy state",
            run: runLegacyStateHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:legacy-plugin-manifests",
            label: "Legacy plugin manifests",
            run: runLegacyPluginManifestHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:bundled-plugin-runtime-deps",
            label: "Bundled plugin runtime deps",
            run: runBundledPluginRuntimeDepsHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:state-integrity",
            label: "State integrity",
            run: runStateIntegrityHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:session-locks",
            label: "Session locks",
            run: runSessionLocksHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:legacy-cron",
            label: "Legacy cron",
            run: runLegacyCronHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:sandbox",
            label: "Sandbox",
            run: runSandboxHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:gateway-services",
            label: "Gateway services",
            run: runGatewayServicesHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:startup-channel-maintenance",
            label: "Startup channel maintenance",
            run: runStartupChannelMaintenanceHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:security",
            label: "Security",
            run: runSecurityHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:browser",
            label: "Browser",
            run: runBrowserHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:oauth-tls",
            label: "OAuth TLS",
            run: runOpenAIOAuthTlsHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:hooks-model",
            label: "Hooks model",
            run: runHooksModelHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:systemd-linger",
            label: "systemd linger",
            run: runSystemdLingerHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:workspace-status",
            label: "Workspace status",
            run: runWorkspaceStatusHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:bootstrap-size",
            label: "Bootstrap size",
            run: runBootstrapSizeHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:shell-completion",
            label: "Shell completion",
            run: runShellCompletionHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:gateway-health",
            label: "Gateway health",
            run: runGatewayHealthChecks,
        }),
        createDoctorHealthContribution({
            id: "doctor:memory-search",
            label: "Memory search",
            run: runMemorySearchHealthContribution,
        }),
        createDoctorHealthContribution({
            id: "doctor:gateway-daemon",
            label: "Gateway daemon",
            run: runGatewayDaemonHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:write-config",
            label: "Write config",
            run: runWriteConfigHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:workspace-suggestions",
            label: "Workspace suggestions",
            run: runWorkspaceSuggestionsHealth,
        }),
        createDoctorHealthContribution({
            id: "doctor:final-config-validation",
            label: "Final config validation",
            run: runFinalConfigValidationHealth,
        }),
    ];
}
async function runDoctorHealthContributions(ctx) {
    for (const contribution of resolveDoctorHealthContributions()) {
        await contribution.run(ctx);
    }
}
