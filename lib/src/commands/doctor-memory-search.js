"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.noteMemoryRecallHealth = noteMemoryRecallHealth;
exports.maybeRepairMemoryRecallHealth = maybeRepairMemoryRecallHealth;
exports.noteMemorySearchHealth = noteMemorySearchHealth;
const node_fs_1 = __importDefault(require("node:fs"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const memory_search_js_1 = require("../agents/memory-search.js");
const model_auth_js_1 = require("../agents/model-auth.js");
const command_format_js_1 = require("../cli/command-format.js");
const errors_js_1 = require("../infra/errors.js");
const engine_embeddings_js_1 = require("../memory-host-sdk/engine-embeddings.js");
const engine_qmd_js_1 = require("../memory-host-sdk/engine-qmd.js");
const secret_js_1 = require("../memory-host-sdk/secret.js");
const memory_core_engine_runtime_js_1 = require("../plugin-sdk/memory-core-engine-runtime.js");
const memory_runtime_js_1 = require("../plugins/memory-runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const legacy_config_record_shared_js_1 = require("./doctor/shared/legacy-config-record-shared.js");
function resolveSuggestedRemoteMemoryProvider() {
    return (0, memory_core_engine_runtime_js_1.listBuiltinAutoSelectMemoryEmbeddingProviderDoctorMetadata)().find((provider) => provider.transport === "remote")?.providerId;
}
async function resolveRuntimeMemoryAuditContext(cfg) {
    const agentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const result = await (0, memory_runtime_js_1.getActiveMemorySearchManager)({
        cfg,
        agentId,
        purpose: "status",
    });
    const manager = result.manager;
    if (!manager) {
        return null;
    }
    try {
        const status = manager.status();
        const customQmd = (0, legacy_config_record_shared_js_1.isRecord)(status.custom) && (0, legacy_config_record_shared_js_1.isRecord)(status.custom.qmd) ? status.custom.qmd : null;
        return {
            workspaceDir: status.workspaceDir?.trim(),
            backend: status.backend,
            dbPath: status.dbPath,
            qmdCollections: typeof customQmd?.collections === "number" ? customQmd.collections : undefined,
        };
    }
    finally {
        await manager.close?.().catch(() => undefined);
    }
}
function buildMemoryRecallIssueNote(audit) {
    if (audit.issues.length === 0) {
        return null;
    }
    const issueLines = audit.issues.map((issue) => `- ${issue.message}`);
    const hasFixableIssue = audit.issues.some((issue) => issue.fixable);
    const guidance = hasFixableIssue
        ? `Fix: ${(0, command_format_js_1.formatCliCommand)("openclaw doctor --fix")} or ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --fix")}`
        : `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`;
    return [
        "Memory recall artifacts need attention:",
        ...issueLines,
        `Recall store: ${audit.storePath}`,
        guidance,
    ].join("\n");
}
function buildDreamingArtifactIssueNote(audit) {
    if (audit.issues.length === 0) {
        return null;
    }
    const issueLines = audit.issues.map((issue) => `- ${issue.message}`);
    const hasFixableIssue = audit.issues.some((issue) => issue.fixable);
    return [
        "Dreaming artifacts need attention:",
        ...issueLines,
        `Dream corpus: ${audit.sessionCorpusDir}`,
        hasFixableIssue
            ? `Fix: ${(0, command_format_js_1.formatCliCommand)("openclaw doctor --fix")} or ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --fix")}`
            : `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
    ].join("\n");
}
async function noteMemoryRecallHealth(cfg) {
    try {
        const context = await resolveRuntimeMemoryAuditContext(cfg);
        const workspaceDir = context?.workspaceDir?.trim();
        if (!workspaceDir) {
            return;
        }
        const audit = await (0, memory_core_engine_runtime_js_1.auditShortTermPromotionArtifacts)({
            workspaceDir,
            qmd: context?.backend === "qmd"
                ? {
                    dbPath: context.dbPath,
                    collections: context.qmdCollections,
                }
                : undefined,
        });
        const message = buildMemoryRecallIssueNote(audit);
        if (message) {
            (0, note_js_1.note)(message, "Memory search");
        }
        const dreamingAudit = await (0, memory_core_engine_runtime_js_1.auditDreamingArtifacts)({ workspaceDir });
        const dreamingMessage = buildDreamingArtifactIssueNote(dreamingAudit);
        if (dreamingMessage) {
            (0, note_js_1.note)(dreamingMessage, "Memory search");
        }
    }
    catch (err) {
        (0, note_js_1.note)(`Memory recall audit could not be completed: ${(0, errors_js_1.formatErrorMessage)(err)}`, "Memory search");
    }
}
async function maybeRepairMemoryRecallHealth(params) {
    try {
        const context = await resolveRuntimeMemoryAuditContext(params.cfg);
        const workspaceDir = context?.workspaceDir?.trim();
        if (!workspaceDir) {
            return;
        }
        const audit = await (0, memory_core_engine_runtime_js_1.auditShortTermPromotionArtifacts)({
            workspaceDir,
            qmd: context?.backend === "qmd"
                ? {
                    dbPath: context.dbPath,
                    collections: context.qmdCollections,
                }
                : undefined,
        });
        const hasFixableRecallIssue = audit.issues.some((issue) => issue.fixable);
        if (hasFixableRecallIssue) {
            const approved = await params.prompter.confirmRuntimeRepair({
                message: "Normalize memory recall artifacts and remove stale promotion locks?",
                initialValue: true,
            });
            if (approved) {
                const repair = await (0, memory_core_engine_runtime_js_1.repairShortTermPromotionArtifacts)({ workspaceDir });
                if (repair.changed) {
                    const lines = [
                        "Memory recall artifacts repaired:",
                        repair.rewroteStore
                            ? `- rewrote recall store${repair.removedInvalidEntries > 0 ? ` (-${repair.removedInvalidEntries} invalid entries)` : ""}`
                            : null,
                        repair.removedStaleLock ? "- removed stale promotion lock" : null,
                        `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
                    ].filter(Boolean);
                    (0, note_js_1.note)(lines.join("\n"), "Doctor changes");
                }
            }
        }
        const dreamingAudit = await (0, memory_core_engine_runtime_js_1.auditDreamingArtifacts)({ workspaceDir });
        const hasFixableDreamingIssue = dreamingAudit.issues.some((issue) => issue.fixable);
        if (!hasFixableDreamingIssue) {
            return;
        }
        const approvedDreamingRepair = await params.prompter.confirmRuntimeRepair({
            message: "Archive contaminated dreaming artifacts and reset derived dream corpus state?",
            initialValue: true,
        });
        if (!approvedDreamingRepair) {
            return;
        }
        const dreamingRepair = await (0, memory_core_engine_runtime_js_1.repairDreamingArtifacts)({ workspaceDir });
        if (!dreamingRepair.changed) {
            return;
        }
        const lines = [
            "Dreaming artifacts repaired:",
            dreamingRepair.archivedSessionCorpus ? "- archived session corpus" : null,
            dreamingRepair.archivedSessionIngestion ? "- archived session-ingestion state" : null,
            dreamingRepair.archivedDreamsDiary ? "- archived dream diary" : null,
            dreamingRepair.archiveDir ? `- archive dir: ${dreamingRepair.archiveDir}` : null,
            ...dreamingRepair.warnings.map((warning) => `- warning: ${warning}`),
            `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
        ].filter(Boolean);
        (0, note_js_1.note)(lines.join("\n"), "Doctor changes");
    }
    catch (err) {
        (0, note_js_1.note)(`Memory artifact repair could not be completed: ${(0, errors_js_1.formatErrorMessage)(err)}`, "Memory search");
    }
}
/**
 * Check whether memory search has a usable embedding provider.
 * Runs as part of `openclaw doctor` — config-only checks where possible;
 * may spawn a short-lived probe process when `memory.backend=qmd` to verify
 * the configured `qmd` binary is available.
 */
async function noteMemorySearchHealth(cfg, opts) {
    const agentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, agentId);
    const resolved = (0, memory_search_js_1.resolveMemorySearchConfig)(cfg, agentId);
    const hasRemoteApiKey = (0, secret_js_1.hasConfiguredMemorySecretInput)(resolved?.remote?.apiKey);
    if (!resolved) {
        (0, note_js_1.note)("Memory search is explicitly disabled (enabled: false).", "Memory search");
        return;
    }
    // QMD backend handles embeddings internally (e.g. embeddinggemma) — no
    // separate embedding provider is needed. Skip the provider check entirely.
    const backendConfig = (0, memory_runtime_js_1.resolveActiveMemoryBackendConfig)({ cfg, agentId });
    if (!backendConfig) {
        (0, note_js_1.note)("No active memory plugin is registered for the current config.", "Memory search");
        return;
    }
    if (backendConfig.backend === "qmd") {
        const qmdCheck = await (0, engine_qmd_js_1.checkQmdBinaryAvailability)({
            command: backendConfig.qmd?.command ?? "qmd",
            env: process.env,
            cwd: (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId),
        });
        if (!qmdCheck.available) {
            (0, note_js_1.note)([
                `QMD memory backend is configured, but the qmd binary could not be started (${backendConfig.qmd?.command ?? "qmd"}).`,
                qmdCheck.error ? `Probe error: ${qmdCheck.error}` : null,
                "",
                "Fix (pick one):",
                "- Install the supported QMD package: npm install -g @tobilu/qmd (or bun install -g @tobilu/qmd)",
                `- Set an explicit binary path: ${(0, command_format_js_1.formatCliCommand)("openclaw config set memory.qmd.command /absolute/path/to/qmd")}`,
                `- Or switch back to builtin memory: ${(0, command_format_js_1.formatCliCommand)("openclaw config set memory.backend builtin")}`,
                "",
                `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
            ]
                .filter(Boolean)
                .join("\n"), "Memory search");
        }
        return;
    }
    // If a specific provider is configured (not "auto"), check only that one.
    if (resolved.provider !== "auto") {
        if (resolved.provider === "local") {
            const suggestedRemoteProvider = resolveSuggestedRemoteMemoryProvider();
            if (hasLocalEmbeddings(resolved.local, true)) {
                // Model path looks valid (explicit file, hf: URL, or default model).
                // If a gateway probe is available and reports not-ready, warn anyway —
                // the model download or node-llama-cpp setup may have failed at runtime.
                if (opts?.gatewayMemoryProbe?.checked && !opts.gatewayMemoryProbe.ready) {
                    const detail = opts.gatewayMemoryProbe.error?.trim();
                    (0, note_js_1.note)([
                        'Memory search provider is set to "local" and a model path is configured,',
                        "but the gateway reports local embeddings are not ready.",
                        detail ? `Gateway probe: ${detail}` : null,
                        "",
                        `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
                    ]
                        .filter(Boolean)
                        .join("\n"), "Memory search");
                }
                return;
            }
            (0, note_js_1.note)([
                'Memory search provider is set to "local" but no local model file was found.',
                "",
                "Fix (pick one):",
                `- Install node-llama-cpp and set a local model path in config`,
                suggestedRemoteProvider
                    ? `- Switch to a remote provider: ${(0, command_format_js_1.formatCliCommand)(`openclaw config set agents.defaults.memorySearch.provider ${suggestedRemoteProvider}`)}`
                    : `- Switch to a remote embedding provider in config`,
                "",
                `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
            ].join("\n"), "Memory search");
            return;
        }
        if (resolved.provider === "lmstudio") {
            if (opts?.gatewayMemoryProbe?.checked && opts.gatewayMemoryProbe.ready) {
                return;
            }
            const gatewayProbeWarning = buildGatewayProbeWarning(opts?.gatewayMemoryProbe);
            (0, note_js_1.note)([
                gatewayProbeWarning
                    ? 'Memory search provider "lmstudio" is configured, but the gateway reports embeddings are not ready.'
                    : 'Memory search provider "lmstudio" is configured, but the gateway could not confirm embeddings are ready.',
                gatewayProbeWarning,
                `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
            ]
                .filter(Boolean)
                .join("\n"), "Memory search");
            return;
        }
        // Remote provider — check for API key
        if (hasRemoteApiKey || (await hasApiKeyForProvider(resolved.provider, cfg, agentDir))) {
            return;
        }
        if (opts?.gatewayMemoryProbe?.checked && opts.gatewayMemoryProbe.ready) {
            (0, note_js_1.note)([
                `Memory search provider is set to "${resolved.provider}" but the API key was not found in the CLI environment.`,
                "The running gateway reports memory embeddings are ready for the default agent.",
                `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
            ].join("\n"), "Memory search");
            return;
        }
        const gatewayProbeWarning = buildGatewayProbeWarning(opts?.gatewayMemoryProbe);
        const envVar = resolvePrimaryMemoryProviderEnvVar(resolved.provider);
        (0, note_js_1.note)([
            `Memory search provider is set to "${resolved.provider}" but no API key was found.`,
            `Semantic recall will not work without a valid API key.`,
            gatewayProbeWarning ? gatewayProbeWarning : null,
            "",
            "Fix (pick one):",
            `- Set ${envVar} in your environment`,
            `- Configure credentials: ${(0, command_format_js_1.formatCliCommand)("openclaw configure --section model")}`,
            `- To disable: ${(0, command_format_js_1.formatCliCommand)("openclaw config set agents.defaults.memorySearch.enabled false")}`,
            "",
            `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
        ].join("\n"), "Memory search");
        return;
    }
    // provider === "auto": check all providers in resolution order
    if (hasLocalEmbeddings(resolved.local)) {
        return;
    }
    const autoSelectProviders = (0, memory_core_engine_runtime_js_1.listBuiltinAutoSelectMemoryEmbeddingProviderDoctorMetadata)().filter((provider) => provider.transport === "remote");
    for (const provider of autoSelectProviders) {
        if (hasRemoteApiKey || (await hasApiKeyForProvider(provider.authProviderId, cfg, agentDir))) {
            return;
        }
    }
    if (opts?.gatewayMemoryProbe?.checked && opts.gatewayMemoryProbe.ready) {
        (0, note_js_1.note)([
            'Memory search provider is set to "auto" but the API key was not found in the CLI environment.',
            "The running gateway reports memory embeddings are ready for the default agent.",
            `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
        ].join("\n"), "Memory search");
        return;
    }
    const gatewayProbeWarning = buildGatewayProbeWarning(opts?.gatewayMemoryProbe);
    (0, note_js_1.note)([
        "Memory search is enabled, but no embedding provider is ready.",
        "Semantic recall needs at least one embedding provider.",
        gatewayProbeWarning ? gatewayProbeWarning : null,
        "",
        "Fix (pick one):",
        `- Set ${formatMemoryProviderEnvVarList(autoSelectProviders)} in your environment`,
        `- Configure credentials: ${(0, command_format_js_1.formatCliCommand)("openclaw configure --section model")}`,
        `- For local embeddings: configure agents.defaults.memorySearch.provider and local model path`,
        `- To disable: ${(0, command_format_js_1.formatCliCommand)("openclaw config set agents.defaults.memorySearch.enabled false")}`,
        "",
        `Verify: ${(0, command_format_js_1.formatCliCommand)("openclaw memory status --deep")}`,
    ].join("\n"), "Memory search");
}
/**
 * Check whether local embeddings are available.
 *
 * When `useDefaultFallback` is true (explicit `provider: "local"`), an empty
 * modelPath is treated as available because the runtime falls back to
 * DEFAULT_LOCAL_MODEL (an auto-downloaded HuggingFace model).
 *
 * When false (provider: "auto"), we only consider local available if the user
 * explicitly configured a local file path — matching `canAutoSelectLocal()`
 * in the runtime, which skips local for empty/hf: model paths.
 */
function hasLocalEmbeddings(local, useDefaultFallback = false) {
    const modelPath = (0, string_coerce_js_1.normalizeOptionalString)(local.modelPath) ||
        (useDefaultFallback ? engine_embeddings_js_1.DEFAULT_LOCAL_MODEL : undefined);
    if (!modelPath) {
        return false;
    }
    // Remote/downloadable models (hf: or http:) aren't pre-resolved on disk,
    // so we can't confirm availability without a network call. Treat as
    // potentially available — the user configured it intentionally.
    if (/^(hf:|https?:)/i.test(modelPath)) {
        return true;
    }
    const resolved = (0, utils_js_1.resolveUserPath)(modelPath);
    try {
        return node_fs_1.default.statSync(resolved).isFile();
    }
    catch {
        return false;
    }
}
async function hasApiKeyForProvider(provider, cfg, agentDir) {
    const metadata = (0, memory_core_engine_runtime_js_1.getBuiltinMemoryEmbeddingProviderDoctorMetadata)(provider);
    try {
        await (0, model_auth_js_1.resolveApiKeyForProvider)({
            provider: metadata?.authProviderId ?? provider,
            cfg,
            agentDir,
        });
        return true;
    }
    catch {
        return false;
    }
}
function resolvePrimaryMemoryProviderEnvVar(provider) {
    const metadata = (0, memory_core_engine_runtime_js_1.getBuiltinMemoryEmbeddingProviderDoctorMetadata)(provider);
    return metadata?.envVars[0] ?? `${provider.toUpperCase()}_API_KEY`;
}
function formatMemoryProviderEnvVarList(providers) {
    return [...new Set(providers.flatMap((provider) => provider.envVars).filter(Boolean))].join(", ");
}
function buildGatewayProbeWarning(probe) {
    if (!probe?.checked || probe.ready) {
        return null;
    }
    const detail = probe.error?.trim();
    return detail
        ? `Gateway memory probe for default agent is not ready: ${detail}`
        : "Gateway memory probe for default agent is not ready.";
}
