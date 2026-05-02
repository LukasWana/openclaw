"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.setCliRunnerPrepareTestDeps = setCliRunnerPrepareTestDeps;
exports.prepareCliRunContext = prepareCliRunContext;
const mcp_http_js_1 = require("../../gateway/mcp-http.js");
const mcp_http_loopback_runtime_js_1 = require("../../gateway/mcp-http.loopback-runtime.js");
const agent_scope_js_1 = require("../agent-scope.js");
const bootstrap_budget_js_1 = require("../bootstrap-budget.js");
const bootstrap_files_js_1 = require("../bootstrap-files.js");
const cli_auth_epoch_js_1 = require("../cli-auth-epoch.js");
const cli_backends_js_1 = require("../cli-backends.js");
const cli_session_js_1 = require("../cli-session.js");
const heartbeat_system_prompt_js_1 = require("../heartbeat-system-prompt.js");
const pi_embedded_helpers_js_1 = require("../pi-embedded-helpers.js");
const plugin_text_transforms_js_1 = require("../plugin-text-transforms.js");
const skills_js_1 = require("../skills.js");
const system_prompt_override_js_1 = require("../system-prompt-override.js");
const system_prompt_report_js_1 = require("../system-prompt-report.js");
const workspace_run_js_1 = require("../workspace-run.js");
const bundle_mcp_js_1 = require("./bundle-mcp.js");
const helpers_js_1 = require("./helpers.js");
const log_js_1 = require("./log.js");
const prepareDeps = {
    makeBootstrapWarn: bootstrap_files_js_1.makeBootstrapWarn,
    resolveBootstrapContextForRun: bootstrap_files_js_1.resolveBootstrapContextForRun,
    getActiveMcpLoopbackRuntime: mcp_http_loopback_runtime_js_1.getActiveMcpLoopbackRuntime,
    ensureMcpLoopbackServer: mcp_http_js_1.ensureMcpLoopbackServer,
    createMcpLoopbackServerConfig: mcp_http_loopback_runtime_js_1.createMcpLoopbackServerConfig,
    resolveOpenClawDocsPath: async (params) => (await Promise.resolve().then(() => __importStar(require("../docs-path.js")))).resolveOpenClawDocsPath(params),
};
function setCliRunnerPrepareTestDeps(overrides) {
    Object.assign(prepareDeps, overrides);
}
async function prepareCliRunContext(params) {
    const started = Date.now();
    const workspaceResolution = (0, workspace_run_js_1.resolveRunWorkspaceDir)({
        workspaceDir: params.workspaceDir,
        sessionKey: params.sessionKey,
        agentId: params.agentId,
        config: params.config,
    });
    const resolvedWorkspace = workspaceResolution.workspaceDir;
    const redactedSessionId = (0, workspace_run_js_1.redactRunIdentifier)(params.sessionId);
    const redactedSessionKey = (0, workspace_run_js_1.redactRunIdentifier)(params.sessionKey);
    const redactedWorkspace = (0, workspace_run_js_1.redactRunIdentifier)(resolvedWorkspace);
    if (workspaceResolution.usedFallback) {
        log_js_1.cliBackendLog.warn(`[workspace-fallback] caller=runCliAgent reason=${workspaceResolution.fallbackReason} run=${params.runId} session=${redactedSessionId} sessionKey=${redactedSessionKey} agent=${workspaceResolution.agentId} workspace=${redactedWorkspace}`);
    }
    const workspaceDir = resolvedWorkspace;
    const backendResolved = (0, cli_backends_js_1.resolveCliBackendConfig)(params.provider, params.config);
    if (!backendResolved) {
        throw new Error(`Unknown CLI backend: ${params.provider}`);
    }
    const authEpoch = await (0, cli_auth_epoch_js_1.resolveCliAuthEpoch)({
        provider: params.provider,
        authProfileId: params.authProfileId,
    });
    const extraSystemPrompt = params.extraSystemPrompt?.trim() ?? "";
    const extraSystemPromptHash = (0, cli_session_js_1.hashCliSessionText)(extraSystemPrompt);
    const modelId = (params.model ?? "default").trim() || "default";
    const normalizedModel = (0, helpers_js_1.normalizeCliModel)(modelId, backendResolved.config);
    const modelDisplay = `${params.provider}/${modelId}`;
    const sessionLabel = params.sessionKey ?? params.sessionId;
    const { bootstrapFiles, contextFiles } = await prepareDeps.resolveBootstrapContextForRun({
        workspaceDir,
        config: params.config,
        sessionKey: params.sessionKey,
        sessionId: params.sessionId,
        warn: prepareDeps.makeBootstrapWarn({
            sessionLabel,
            workspaceDir,
            warn: (message) => log_js_1.cliBackendLog.warn(message),
        }),
    });
    const bootstrapMaxChars = (0, pi_embedded_helpers_js_1.resolveBootstrapMaxChars)(params.config);
    const bootstrapTotalMaxChars = (0, pi_embedded_helpers_js_1.resolveBootstrapTotalMaxChars)(params.config);
    const bootstrapAnalysis = (0, bootstrap_budget_js_1.analyzeBootstrapBudget)({
        files: (0, bootstrap_budget_js_1.buildBootstrapInjectionStats)({
            bootstrapFiles,
            injectedFiles: contextFiles,
        }),
        bootstrapMaxChars,
        bootstrapTotalMaxChars,
    });
    const bootstrapPromptWarningMode = (0, pi_embedded_helpers_js_1.resolveBootstrapPromptTruncationWarningMode)(params.config);
    const bootstrapPromptWarning = (0, bootstrap_budget_js_1.buildBootstrapPromptWarning)({
        analysis: bootstrapAnalysis,
        mode: bootstrapPromptWarningMode,
        seenSignatures: params.bootstrapPromptWarningSignaturesSeen,
        previousSignature: params.bootstrapPromptWarningSignature,
    });
    const { defaultAgentId, sessionAgentId } = (0, agent_scope_js_1.resolveSessionAgentIds)({
        sessionKey: params.sessionKey,
        config: params.config,
        agentId: params.agentId,
    });
    let mcpLoopbackRuntime = backendResolved.bundleMcp
        ? prepareDeps.getActiveMcpLoopbackRuntime()
        : undefined;
    if (backendResolved.bundleMcp && !mcpLoopbackRuntime) {
        try {
            await prepareDeps.ensureMcpLoopbackServer();
        }
        catch (error) {
            log_js_1.cliBackendLog.warn(`mcp loopback server failed to start: ${String(error)}`);
        }
        mcpLoopbackRuntime = prepareDeps.getActiveMcpLoopbackRuntime();
    }
    const preparedBackend = await (0, bundle_mcp_js_1.prepareCliBundleMcpConfig)({
        enabled: backendResolved.bundleMcp,
        mode: backendResolved.bundleMcpMode,
        backend: backendResolved.config,
        workspaceDir,
        config: params.config,
        additionalConfig: mcpLoopbackRuntime
            ? prepareDeps.createMcpLoopbackServerConfig(mcpLoopbackRuntime.port)
            : undefined,
        env: mcpLoopbackRuntime
            ? {
                OPENCLAW_MCP_TOKEN: mcpLoopbackRuntime.token,
                OPENCLAW_MCP_AGENT_ID: sessionAgentId ?? "",
                OPENCLAW_MCP_ACCOUNT_ID: params.agentAccountId ?? "",
                OPENCLAW_MCP_SESSION_KEY: params.sessionKey ?? "",
                OPENCLAW_MCP_MESSAGE_CHANNEL: params.messageProvider ?? "",
                OPENCLAW_MCP_SENDER_IS_OWNER: params.senderIsOwner === true ? "true" : "false",
            }
            : undefined,
        warn: (message) => log_js_1.cliBackendLog.warn(message),
    });
    const reusableCliSession = params.cliSessionBinding
        ? (0, cli_session_js_1.resolveCliSessionReuse)({
            binding: params.cliSessionBinding,
            authProfileId: params.authProfileId,
            authEpoch,
            extraSystemPromptHash,
            mcpConfigHash: preparedBackend.mcpConfigHash,
        })
        : params.cliSessionId
            ? { sessionId: params.cliSessionId }
            : {};
    if (reusableCliSession.invalidatedReason) {
        log_js_1.cliBackendLog.info(`cli session reset: provider=${params.provider} reason=${reusableCliSession.invalidatedReason}`);
    }
    const heartbeatPrompt = (0, heartbeat_system_prompt_js_1.resolveHeartbeatPromptForSystemPrompt)({
        config: params.config,
        agentId: sessionAgentId,
        defaultAgentId,
    });
    const docsPath = await prepareDeps.resolveOpenClawDocsPath({
        workspaceDir,
        argv1: process.argv[1],
        cwd: process.cwd(),
        moduleUrl: import.meta.url,
    });
    const skillsPrompt = (0, skills_js_1.resolveSkillsPromptForRun)({
        skillsSnapshot: params.skillsSnapshot,
        workspaceDir,
        config: params.config,
        agentId: sessionAgentId,
    });
    const builtSystemPrompt = (0, system_prompt_override_js_1.resolveSystemPromptOverride)({
        config: params.config,
        agentId: sessionAgentId,
    }) ??
        (0, helpers_js_1.buildSystemPrompt)({
            workspaceDir,
            config: params.config,
            defaultThinkLevel: params.thinkLevel,
            extraSystemPrompt,
            ownerNumbers: params.ownerNumbers,
            heartbeatPrompt,
            docsPath: docsPath ?? undefined,
            skillsPrompt,
            tools: [],
            contextFiles,
            modelDisplay,
            agentId: sessionAgentId,
        });
    const transformedSystemPrompt = backendResolved.transformSystemPrompt?.({
        config: params.config,
        workspaceDir,
        provider: params.provider,
        modelId,
        modelDisplay,
        agentId: sessionAgentId,
        systemPrompt: builtSystemPrompt,
    }) ?? builtSystemPrompt;
    const systemPrompt = (0, plugin_text_transforms_js_1.applyPluginTextReplacements)(transformedSystemPrompt, backendResolved.textTransforms?.input);
    const systemPromptReport = (0, system_prompt_report_js_1.buildSystemPromptReport)({
        source: "run",
        generatedAt: Date.now(),
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        provider: params.provider,
        model: modelId,
        workspaceDir,
        bootstrapMaxChars,
        bootstrapTotalMaxChars,
        bootstrapTruncation: (0, bootstrap_budget_js_1.buildBootstrapTruncationReportMeta)({
            analysis: bootstrapAnalysis,
            warningMode: bootstrapPromptWarningMode,
            warning: bootstrapPromptWarning,
        }),
        sandbox: { mode: "off", sandboxed: false },
        systemPrompt,
        bootstrapFiles,
        injectedFiles: contextFiles,
        skillsPrompt,
        tools: [],
    });
    return {
        params,
        started,
        workspaceDir,
        backendResolved,
        preparedBackend,
        reusableCliSession,
        modelId,
        normalizedModel,
        systemPrompt,
        systemPromptReport,
        bootstrapPromptWarningLines: bootstrapPromptWarning.lines,
        heartbeatPrompt,
        authEpoch,
        extraSystemPromptHash,
    };
}
