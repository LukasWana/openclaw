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
exports.__testing = void 0;
exports.resolveToolLoopDetectionConfig = resolveToolLoopDetectionConfig;
exports.createOpenClawCodingTools = createOpenClawCodingTools;
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const exec_safe_bin_runtime_policy_js_1 = require("../infra/exec-safe-bin-runtime-policy.js");
const logger_js_1 = require("../logger.js");
const tools_js_1 = require("../plugins/tools.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const agent_scope_js_1 = require("./agent-scope.js");
const apply_patch_js_1 = require("./apply-patch.js");
const bash_tools_descriptions_js_1 = require("./bash-tools.descriptions.js");
const bash_tools_schemas_js_1 = require("./bash-tools.schemas.js");
const channel_tools_js_1 = require("./channel-tools.js");
const codex_native_web_search_js_1 = require("./codex-native-web-search.js");
const image_sanitization_js_1 = require("./image-sanitization.js");
const openclaw_tools_js_1 = require("./openclaw-tools.js");
const pi_tools_abort_js_1 = require("./pi-tools.abort.js");
const pi_tools_before_tool_call_js_1 = require("./pi-tools.before-tool-call.js");
const pi_tools_deferred_followup_js_1 = require("./pi-tools.deferred-followup.js");
const pi_tools_message_provider_policy_js_1 = require("./pi-tools.message-provider-policy.js");
const pi_tools_policy_js_1 = require("./pi-tools.policy.js");
const pi_tools_read_js_1 = require("./pi-tools.read.js");
const pi_tools_schema_js_1 = require("./pi-tools.schema.js");
const tool_description_presets_js_1 = require("./tool-description-presets.js");
const tool_fs_policy_js_1 = require("./tool-fs-policy.js");
const tool_policy_pipeline_js_1 = require("./tool-policy-pipeline.js");
const tool_policy_js_1 = require("./tool-policy.js");
const workspace_dir_js_1 = require("./workspace-dir.js");
function isOpenAIProvider(provider) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(provider);
    return normalized === "openai" || normalized === "openai-codex";
}
const MEMORY_FLUSH_ALLOWED_TOOL_NAMES = new Set(["read", "write"]);
function createLazyExecTool(defaults) {
    let loadedTool;
    const loadTool = async () => {
        if (!loadedTool) {
            const { createExecTool } = await Promise.resolve().then(() => __importStar(require("./bash-tools.js")));
            loadedTool = createExecTool(defaults);
        }
        return loadedTool;
    };
    return {
        name: "exec",
        label: "exec",
        displaySummary: tool_description_presets_js_1.EXEC_TOOL_DISPLAY_SUMMARY,
        get description() {
            return (0, bash_tools_descriptions_js_1.describeExecTool)({
                agentId: defaults?.agentId,
                hasCronTool: defaults?.hasCronTool === true,
            });
        },
        parameters: bash_tools_schemas_js_1.execSchema,
        execute: async (...args) => (await loadTool()).execute(...args),
    };
}
function createLazyProcessTool(defaults) {
    let loadedTool;
    const loadTool = async () => {
        if (!loadedTool) {
            const { createProcessTool } = await Promise.resolve().then(() => __importStar(require("./bash-tools.js")));
            loadedTool = createProcessTool(defaults);
        }
        return loadedTool;
    };
    return {
        name: "process",
        label: "process",
        displaySummary: tool_description_presets_js_1.PROCESS_TOOL_DISPLAY_SUMMARY,
        description: (0, bash_tools_descriptions_js_1.describeProcessTool)({ hasCronTool: defaults?.hasCronTool === true }),
        parameters: bash_tools_schemas_js_1.processSchema,
        execute: async (...args) => (await loadTool()).execute(...args),
    };
}
function applyModelProviderToolPolicy(tools, params) {
    if (params?.config?.agents?.defaults?.experimental?.localModelLean === true) {
        const leanDeny = new Set(["browser", "cron", "message"]);
        tools = tools.filter((tool) => !leanDeny.has(tool.name));
    }
    if ((0, codex_native_web_search_js_1.shouldSuppressManagedWebSearchTool)({
        config: params?.config,
        modelProvider: params?.modelProvider,
        modelApi: params?.modelApi,
        agentDir: params?.agentDir,
    })) {
        return tools.filter((tool) => tool.name !== "web_search");
    }
    return tools;
}
function isApplyPatchAllowedForModel(params) {
    const allowModels = Array.isArray(params.allowModels) ? params.allowModels : [];
    if (allowModels.length === 0) {
        return true;
    }
    const modelId = params.modelId?.trim();
    if (!modelId) {
        return false;
    }
    const normalizedModelId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId);
    const provider = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.modelProvider);
    const normalizedFull = provider && !normalizedModelId.includes("/")
        ? `${provider}/${normalizedModelId}`
        : normalizedModelId;
    return allowModels.some((entry) => {
        const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry);
        if (!normalized) {
            return false;
        }
        return normalized === normalizedModelId || normalized === normalizedFull;
    });
}
function resolveExecConfig(params) {
    const cfg = params.cfg;
    const globalExec = cfg?.tools?.exec;
    const agentExec = cfg && params.agentId ? (0, agent_scope_js_1.resolveAgentConfig)(cfg, params.agentId)?.tools?.exec : undefined;
    return {
        host: agentExec?.host ?? globalExec?.host,
        security: agentExec?.security ?? globalExec?.security,
        ask: agentExec?.ask ?? globalExec?.ask,
        node: agentExec?.node ?? globalExec?.node,
        pathPrepend: agentExec?.pathPrepend ?? globalExec?.pathPrepend,
        safeBins: agentExec?.safeBins ?? globalExec?.safeBins,
        strictInlineEval: agentExec?.strictInlineEval ?? globalExec?.strictInlineEval,
        safeBinTrustedDirs: agentExec?.safeBinTrustedDirs ?? globalExec?.safeBinTrustedDirs,
        safeBinProfiles: (0, exec_safe_bin_runtime_policy_js_1.resolveMergedSafeBinProfileFixtures)({
            global: globalExec,
            local: agentExec,
        }),
        backgroundMs: agentExec?.backgroundMs ?? globalExec?.backgroundMs,
        timeoutSec: agentExec?.timeoutSec ?? globalExec?.timeoutSec,
        approvalRunningNoticeMs: agentExec?.approvalRunningNoticeMs ?? globalExec?.approvalRunningNoticeMs,
        cleanupMs: agentExec?.cleanupMs ?? globalExec?.cleanupMs,
        notifyOnExit: agentExec?.notifyOnExit ?? globalExec?.notifyOnExit,
        notifyOnExitEmptySuccess: agentExec?.notifyOnExitEmptySuccess ?? globalExec?.notifyOnExitEmptySuccess,
        applyPatch: agentExec?.applyPatch ?? globalExec?.applyPatch,
    };
}
function resolveToolLoopDetectionConfig(params) {
    const global = params.cfg?.tools?.loopDetection;
    const agent = params.agentId && params.cfg
        ? (0, agent_scope_js_1.resolveAgentConfig)(params.cfg, params.agentId)?.tools?.loopDetection
        : undefined;
    if (!agent) {
        return global;
    }
    if (!global) {
        return agent;
    }
    return {
        ...global,
        ...agent,
        detectors: {
            ...global.detectors,
            ...agent.detectors,
        },
    };
}
exports.__testing = {
    cleanToolSchemaForGemini: pi_tools_schema_js_1.cleanToolSchemaForGemini,
    getToolParamsRecord: pi_tools_read_js_1.getToolParamsRecord,
    wrapToolParamValidation: pi_tools_read_js_1.wrapToolParamValidation,
    assertRequiredParams: pi_tools_read_js_1.assertRequiredParams,
    applyModelProviderToolPolicy,
};
function createOpenClawCodingTools(options) {
    const execToolName = "exec";
    const sandbox = options?.sandbox?.enabled ? options.sandbox : undefined;
    const isMemoryFlushRun = options?.trigger === "memory";
    if (isMemoryFlushRun && !options?.memoryFlushWritePath) {
        throw new Error("memoryFlushWritePath required for memory-triggered tool runs");
    }
    const memoryFlushWritePath = isMemoryFlushRun ? options.memoryFlushWritePath : undefined;
    const { agentId, globalPolicy, globalProviderPolicy, agentPolicy, agentProviderPolicy, profile, providerProfile, profileAlsoAllow, providerProfileAlsoAllow, } = (0, pi_tools_policy_js_1.resolveEffectiveToolPolicy)({
        config: options?.config,
        sessionKey: options?.sessionKey,
        agentId: options?.agentId,
        modelProvider: options?.modelProvider,
        modelId: options?.modelId,
    });
    // Prefer the already-resolved sandbox context policy. Recomputing from
    // sessionKey/config can lose the real sandbox agent when callers pass a
    // legacy alias like `main` instead of an agent session key.
    const sandboxToolPolicy = sandbox?.tools;
    const groupPolicy = (0, pi_tools_policy_js_1.resolveGroupToolPolicy)({
        config: options?.config,
        sessionKey: options?.sessionKey,
        spawnedBy: options?.spawnedBy,
        messageProvider: options?.messageProvider,
        groupId: options?.groupId,
        groupChannel: options?.groupChannel,
        groupSpace: options?.groupSpace,
        accountId: options?.agentAccountId,
        senderId: options?.senderId,
        senderName: options?.senderName,
        senderUsername: options?.senderUsername,
        senderE164: options?.senderE164,
    });
    const profilePolicy = (0, tool_policy_js_1.resolveToolProfilePolicy)(profile);
    const providerProfilePolicy = (0, tool_policy_js_1.resolveToolProfilePolicy)(providerProfile);
    const profilePolicyWithAlsoAllow = (0, tool_policy_js_1.mergeAlsoAllowPolicy)(profilePolicy, profileAlsoAllow);
    const providerProfilePolicyWithAlsoAllow = (0, tool_policy_js_1.mergeAlsoAllowPolicy)(providerProfilePolicy, providerProfileAlsoAllow);
    // Prefer sessionKey for process isolation scope to prevent cross-session process visibility/killing.
    // Fallback to agentId if no sessionKey is available (e.g. legacy or global contexts).
    const scopeKey = options?.exec?.scopeKey ?? options?.sessionKey ?? (agentId ? `agent:${agentId}` : undefined);
    const subagentPolicy = (0, session_key_js_1.isSubagentSessionKey)(options?.sessionKey) && options?.sessionKey
        ? (0, pi_tools_policy_js_1.resolveSubagentToolPolicyForSession)(options.config, options.sessionKey)
        : undefined;
    const allowBackground = (0, pi_tools_policy_js_1.isToolAllowedByPolicies)("process", [
        profilePolicyWithAlsoAllow,
        providerProfilePolicyWithAlsoAllow,
        globalPolicy,
        globalProviderPolicy,
        agentPolicy,
        agentProviderPolicy,
        groupPolicy,
        sandboxToolPolicy,
        subagentPolicy,
    ]);
    const execConfig = resolveExecConfig({ cfg: options?.config, agentId });
    const fsConfig = (0, tool_fs_policy_js_1.resolveToolFsConfig)({ cfg: options?.config, agentId });
    const fsPolicy = (0, tool_fs_policy_js_1.createToolFsPolicy)({
        workspaceOnly: isMemoryFlushRun || fsConfig.workspaceOnly,
    });
    const sandboxRoot = sandbox?.workspaceDir;
    const sandboxFsBridge = sandbox?.fsBridge;
    const allowWorkspaceWrites = sandbox?.workspaceAccess !== "ro";
    const workspaceRoot = (0, workspace_dir_js_1.resolveWorkspaceRoot)(options?.workspaceDir);
    const workspaceOnly = fsPolicy.workspaceOnly;
    const applyPatchConfig = execConfig.applyPatch;
    // Secure by default: apply_patch is workspace-contained unless explicitly disabled.
    // (tools.fs.workspaceOnly is a separate umbrella flag for read/write/edit/apply_patch.)
    const applyPatchWorkspaceOnly = workspaceOnly || applyPatchConfig?.workspaceOnly !== false;
    const applyPatchEnabled = applyPatchConfig?.enabled !== false &&
        isOpenAIProvider(options?.modelProvider) &&
        isApplyPatchAllowedForModel({
            modelProvider: options?.modelProvider,
            modelId: options?.modelId,
            allowModels: applyPatchConfig?.allowModels,
        });
    if (sandboxRoot && !sandboxFsBridge) {
        throw new Error("Sandbox filesystem bridge is unavailable.");
    }
    const imageSanitization = (0, image_sanitization_js_1.resolveImageSanitizationLimits)(options?.config);
    const base = pi_coding_agent_1.codingTools.flatMap((tool) => {
        if (tool.name === pi_coding_agent_1.readTool.name) {
            if (sandboxRoot) {
                const sandboxed = (0, pi_tools_read_js_1.createSandboxedReadTool)({
                    root: sandboxRoot,
                    bridge: sandboxFsBridge,
                    modelContextWindowTokens: options?.modelContextWindowTokens,
                    imageSanitization,
                });
                return [
                    workspaceOnly
                        ? (0, pi_tools_read_js_1.wrapToolWorkspaceRootGuardWithOptions)(sandboxed, sandboxRoot, {
                            containerWorkdir: sandbox.containerWorkdir,
                        })
                        : sandboxed,
                ];
            }
            const freshReadTool = (0, pi_coding_agent_1.createReadTool)(workspaceRoot);
            const wrapped = (0, pi_tools_read_js_1.createOpenClawReadTool)(freshReadTool, {
                modelContextWindowTokens: options?.modelContextWindowTokens,
                imageSanitization,
            });
            return [workspaceOnly ? (0, pi_tools_read_js_1.wrapToolWorkspaceRootGuard)(wrapped, workspaceRoot) : wrapped];
        }
        if (tool.name === "bash" || tool.name === execToolName) {
            return [];
        }
        if (tool.name === "write") {
            if (sandboxRoot) {
                return [];
            }
            const wrapped = (0, pi_tools_read_js_1.createHostWorkspaceWriteTool)(workspaceRoot, { workspaceOnly });
            return [workspaceOnly ? (0, pi_tools_read_js_1.wrapToolWorkspaceRootGuard)(wrapped, workspaceRoot) : wrapped];
        }
        if (tool.name === "edit") {
            if (sandboxRoot) {
                return [];
            }
            const wrapped = (0, pi_tools_read_js_1.createHostWorkspaceEditTool)(workspaceRoot, { workspaceOnly });
            return [workspaceOnly ? (0, pi_tools_read_js_1.wrapToolWorkspaceRootGuard)(wrapped, workspaceRoot) : wrapped];
        }
        return [tool];
    });
    const { cleanupMs: cleanupMsOverride, ...execDefaults } = options?.exec ?? {};
    const execTool = createLazyExecTool({
        ...execDefaults,
        host: options?.exec?.host ?? execConfig.host,
        security: options?.exec?.security ?? execConfig.security,
        ask: options?.exec?.ask ?? execConfig.ask,
        trigger: options?.trigger,
        node: options?.exec?.node ?? execConfig.node,
        pathPrepend: options?.exec?.pathPrepend ?? execConfig.pathPrepend,
        safeBins: options?.exec?.safeBins ?? execConfig.safeBins,
        strictInlineEval: options?.exec?.strictInlineEval ?? execConfig.strictInlineEval,
        safeBinTrustedDirs: options?.exec?.safeBinTrustedDirs ?? execConfig.safeBinTrustedDirs,
        safeBinProfiles: options?.exec?.safeBinProfiles ?? execConfig.safeBinProfiles,
        agentId,
        cwd: workspaceRoot,
        allowBackground,
        scopeKey,
        sessionKey: options?.sessionKey,
        messageProvider: options?.messageProvider,
        currentChannelId: options?.currentChannelId,
        currentThreadTs: options?.currentThreadTs,
        accountId: options?.agentAccountId,
        backgroundMs: options?.exec?.backgroundMs ?? execConfig.backgroundMs,
        timeoutSec: options?.exec?.timeoutSec ?? execConfig.timeoutSec,
        approvalRunningNoticeMs: options?.exec?.approvalRunningNoticeMs ?? execConfig.approvalRunningNoticeMs,
        notifyOnExit: options?.exec?.notifyOnExit ?? execConfig.notifyOnExit,
        notifyOnExitEmptySuccess: options?.exec?.notifyOnExitEmptySuccess ?? execConfig.notifyOnExitEmptySuccess,
        sandbox: sandbox
            ? {
                containerName: sandbox.containerName,
                workspaceDir: sandbox.workspaceDir,
                containerWorkdir: sandbox.containerWorkdir,
                env: sandbox.backend?.env ?? sandbox.docker.env,
                buildExecSpec: sandbox.backend?.buildExecSpec.bind(sandbox.backend),
                finalizeExec: sandbox.backend?.finalizeExec?.bind(sandbox.backend),
            }
            : undefined,
    });
    const processTool = createLazyProcessTool({
        cleanupMs: cleanupMsOverride ?? execConfig.cleanupMs,
        scopeKey,
    });
    const applyPatchTool = !applyPatchEnabled || (sandboxRoot && !allowWorkspaceWrites)
        ? null
        : (0, apply_patch_js_1.createApplyPatchTool)({
            cwd: sandboxRoot ?? workspaceRoot,
            sandbox: sandboxRoot && allowWorkspaceWrites
                ? { root: sandboxRoot, bridge: sandboxFsBridge }
                : undefined,
            workspaceOnly: applyPatchWorkspaceOnly,
        });
    const tools = [
        ...base,
        ...(sandboxRoot
            ? allowWorkspaceWrites
                ? [
                    workspaceOnly
                        ? (0, pi_tools_read_js_1.wrapToolWorkspaceRootGuardWithOptions)((0, pi_tools_read_js_1.createSandboxedEditTool)({ root: sandboxRoot, bridge: sandboxFsBridge }), sandboxRoot, {
                            containerWorkdir: sandbox.containerWorkdir,
                        })
                        : (0, pi_tools_read_js_1.createSandboxedEditTool)({ root: sandboxRoot, bridge: sandboxFsBridge }),
                    workspaceOnly
                        ? (0, pi_tools_read_js_1.wrapToolWorkspaceRootGuardWithOptions)((0, pi_tools_read_js_1.createSandboxedWriteTool)({ root: sandboxRoot, bridge: sandboxFsBridge }), sandboxRoot, {
                            containerWorkdir: sandbox.containerWorkdir,
                        })
                        : (0, pi_tools_read_js_1.createSandboxedWriteTool)({ root: sandboxRoot, bridge: sandboxFsBridge }),
                ]
                : []
            : []),
        ...(applyPatchTool ? [applyPatchTool] : []),
        execTool,
        processTool,
        // Channel docking: include channel-defined agent tools (login, etc.).
        ...(0, channel_tools_js_1.listChannelAgentTools)({ cfg: options?.config }),
        ...(0, openclaw_tools_js_1.createOpenClawTools)({
            sandboxBrowserBridgeUrl: sandbox?.browser?.bridgeUrl,
            allowHostBrowserControl: sandbox ? sandbox.browserAllowHostControl : true,
            agentSessionKey: options?.sessionKey,
            agentChannel: (0, message_channel_js_1.resolveGatewayMessageChannel)(options?.messageProvider),
            agentAccountId: options?.agentAccountId,
            agentTo: options?.messageTo,
            agentThreadId: options?.messageThreadId,
            agentGroupId: options?.groupId ?? null,
            agentGroupChannel: options?.groupChannel ?? null,
            agentGroupSpace: options?.groupSpace ?? null,
            agentDir: options?.agentDir,
            sandboxRoot,
            sandboxContainerWorkdir: sandbox?.containerWorkdir,
            sandboxFsBridge,
            fsPolicy,
            workspaceDir: workspaceRoot,
            spawnWorkspaceDir: options?.spawnWorkspaceDir
                ? (0, workspace_dir_js_1.resolveWorkspaceRoot)(options.spawnWorkspaceDir)
                : undefined,
            sandboxed: !!sandbox,
            config: options?.config,
            pluginToolAllowlist: (0, tool_policy_js_1.collectExplicitAllowlist)([
                profilePolicy,
                providerProfilePolicy,
                globalPolicy,
                globalProviderPolicy,
                agentPolicy,
                agentProviderPolicy,
                groupPolicy,
                sandboxToolPolicy,
                subagentPolicy,
            ]),
            currentChannelId: options?.currentChannelId,
            currentThreadTs: options?.currentThreadTs,
            currentMessageId: options?.currentMessageId,
            modelProvider: options?.modelProvider,
            modelId: options?.modelId,
            replyToMode: options?.replyToMode,
            hasRepliedRef: options?.hasRepliedRef,
            modelHasVision: options?.modelHasVision,
            requireExplicitMessageTarget: options?.requireExplicitMessageTarget,
            disableMessageTool: options?.disableMessageTool,
            requesterAgentIdOverride: agentId,
            requesterSenderId: options?.senderId,
            senderIsOwner: options?.senderIsOwner,
            sessionId: options?.sessionId,
            onYield: options?.onYield,
            allowGatewaySubagentBinding: options?.allowGatewaySubagentBinding,
        }),
    ];
    const toolsForMemoryFlush = isMemoryFlushRun && memoryFlushWritePath
        ? tools.flatMap((tool) => {
            if (!MEMORY_FLUSH_ALLOWED_TOOL_NAMES.has(tool.name)) {
                return [];
            }
            if (tool.name === "write") {
                return [
                    (0, pi_tools_read_js_1.wrapToolMemoryFlushAppendOnlyWrite)(tool, {
                        root: sandboxRoot ?? workspaceRoot,
                        relativePath: memoryFlushWritePath,
                        containerWorkdir: sandbox?.containerWorkdir,
                        sandbox: sandboxRoot && sandboxFsBridge
                            ? { root: sandboxRoot, bridge: sandboxFsBridge }
                            : undefined,
                    }),
                ];
            }
            return [tool];
        })
        : tools;
    const toolsForMessageProvider = (0, pi_tools_message_provider_policy_js_1.filterToolsByMessageProvider)(toolsForMemoryFlush, options?.messageProvider);
    const toolsForModelProvider = applyModelProviderToolPolicy(toolsForMessageProvider, {
        config: options?.config,
        modelProvider: options?.modelProvider,
        modelApi: options?.modelApi,
        modelId: options?.modelId,
        agentDir: options?.agentDir,
        modelCompat: options?.modelCompat,
    });
    // Security: treat unknown/undefined as unauthorized (opt-in, not opt-out)
    const senderIsOwner = options?.senderIsOwner === true;
    const toolsByAuthorization = (0, tool_policy_js_1.applyOwnerOnlyToolPolicy)(toolsForModelProvider, senderIsOwner);
    const subagentFiltered = (0, tool_policy_pipeline_js_1.applyToolPolicyPipeline)({
        tools: toolsByAuthorization,
        toolMeta: (tool) => (0, tools_js_1.getPluginToolMeta)(tool),
        warn: logger_js_1.logWarn,
        steps: [
            ...(0, tool_policy_pipeline_js_1.buildDefaultToolPolicyPipelineSteps)({
                profilePolicy: profilePolicyWithAlsoAllow,
                profile,
                profileUnavailableCoreWarningAllowlist: profilePolicy?.allow,
                providerProfilePolicy: providerProfilePolicyWithAlsoAllow,
                providerProfile,
                providerProfileUnavailableCoreWarningAllowlist: providerProfilePolicy?.allow,
                globalPolicy,
                globalProviderPolicy,
                agentPolicy,
                agentProviderPolicy,
                groupPolicy,
                agentId,
            }),
            { policy: sandboxToolPolicy, label: "sandbox tools.allow" },
            { policy: subagentPolicy, label: "subagent tools.allow" },
        ],
    });
    // Always normalize tool JSON Schemas before handing them to pi-agent/pi-ai.
    // Without this, some providers (notably OpenAI) will reject root-level union schemas.
    // Provider-specific cleaning: Gemini needs constraint keywords stripped, but Anthropic expects them.
    const normalized = subagentFiltered.map((tool) => (0, pi_tools_schema_js_1.normalizeToolParameters)(tool, {
        modelProvider: options?.modelProvider,
        modelId: options?.modelId,
        modelCompat: options?.modelCompat,
    }));
    const withHooks = normalized.map((tool) => (0, pi_tools_before_tool_call_js_1.wrapToolWithBeforeToolCallHook)(tool, {
        agentId,
        sessionKey: options?.sessionKey,
        sessionId: options?.sessionId,
        runId: options?.runId,
        loopDetection: resolveToolLoopDetectionConfig({ cfg: options?.config, agentId }),
    }));
    const withAbort = options?.abortSignal
        ? withHooks.map((tool) => (0, pi_tools_abort_js_1.wrapToolWithAbortSignal)(tool, options.abortSignal))
        : withHooks;
    const withDeferredFollowupDescriptions = (0, pi_tools_deferred_followup_js_1.applyDeferredFollowupToolDescriptions)(withAbort, {
        agentId,
    });
    // NOTE: Keep canonical (lowercase) tool names here.
    // pi-ai's Anthropic OAuth transport remaps tool names to Claude Code-style names
    // on the wire and maps them back for tool dispatch.
    return withDeferredFollowupDescriptions;
}
