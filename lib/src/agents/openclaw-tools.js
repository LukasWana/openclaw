"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.createOpenClawTools = createOpenClawTools;
const call_js_1 = require("../gateway/call.js");
const runtime_js_1 = require("../secrets/runtime.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const agent_scope_js_1 = require("./agent-scope.js");
const openclaw_plugin_tools_js_1 = require("./openclaw-plugin-tools.js");
const openclaw_tools_nodes_workspace_guard_js_1 = require("./openclaw-tools.nodes-workspace-guard.js");
const openclaw_tools_registration_js_1 = require("./openclaw-tools.registration.js");
const agents_list_tool_js_1 = require("./tools/agents-list-tool.js");
const canvas_tool_js_1 = require("./tools/canvas-tool.js");
const cron_tool_js_1 = require("./tools/cron-tool.js");
const gateway_tool_js_1 = require("./tools/gateway-tool.js");
const image_generate_tool_js_1 = require("./tools/image-generate-tool.js");
const image_tool_js_1 = require("./tools/image-tool.js");
const message_tool_js_1 = require("./tools/message-tool.js");
const music_generate_tool_js_1 = require("./tools/music-generate-tool.js");
const nodes_tool_js_1 = require("./tools/nodes-tool.js");
const pdf_tool_js_1 = require("./tools/pdf-tool.js");
const session_status_tool_js_1 = require("./tools/session-status-tool.js");
const sessions_history_tool_js_1 = require("./tools/sessions-history-tool.js");
const sessions_list_tool_js_1 = require("./tools/sessions-list-tool.js");
const sessions_send_tool_js_1 = require("./tools/sessions-send-tool.js");
const sessions_spawn_tool_js_1 = require("./tools/sessions-spawn-tool.js");
const sessions_yield_tool_js_1 = require("./tools/sessions-yield-tool.js");
const subagents_tool_js_1 = require("./tools/subagents-tool.js");
const tts_tool_js_1 = require("./tools/tts-tool.js");
const update_plan_tool_js_1 = require("./tools/update-plan-tool.js");
const video_generate_tool_js_1 = require("./tools/video-generate-tool.js");
const web_tools_js_1 = require("./tools/web-tools.js");
const workspace_dir_js_1 = require("./workspace-dir.js");
const defaultOpenClawToolsDeps = {
    callGateway: call_js_1.callGateway,
};
let openClawToolsDeps = defaultOpenClawToolsDeps;
function createOpenClawTools(options) {
    const resolvedConfig = options?.config ?? openClawToolsDeps.config;
    const { sessionAgentId } = (0, agent_scope_js_1.resolveSessionAgentIds)({
        sessionKey: options?.agentSessionKey,
        config: resolvedConfig,
        agentId: options?.requesterAgentIdOverride,
    });
    // Fall back to the session agent workspace so plugin loading stays workspace-stable
    // even when a caller forgets to thread workspaceDir explicitly.
    const inferredWorkspaceDir = options?.workspaceDir || !resolvedConfig
        ? undefined
        : (0, agent_scope_js_1.resolveAgentWorkspaceDir)(resolvedConfig, sessionAgentId);
    const workspaceDir = (0, workspace_dir_js_1.resolveWorkspaceRoot)(options?.workspaceDir ?? inferredWorkspaceDir);
    const spawnWorkspaceDir = (0, workspace_dir_js_1.resolveWorkspaceRoot)(options?.spawnWorkspaceDir ?? options?.workspaceDir ?? inferredWorkspaceDir);
    const deliveryContext = (0, delivery_context_js_1.normalizeDeliveryContext)({
        channel: options?.agentChannel,
        to: options?.agentTo,
        accountId: options?.agentAccountId,
        threadId: options?.agentThreadId,
    });
    const runtimeWebTools = (0, runtime_js_1.getActiveRuntimeWebToolsMetadata)();
    const sandbox = options?.sandboxRoot && options?.sandboxFsBridge
        ? { root: options.sandboxRoot, bridge: options.sandboxFsBridge }
        : undefined;
    const imageTool = options?.agentDir?.trim()
        ? (0, image_tool_js_1.createImageTool)({
            config: options?.config,
            agentDir: options.agentDir,
            workspaceDir,
            sandbox,
            fsPolicy: options?.fsPolicy,
            modelHasVision: options?.modelHasVision,
        })
        : null;
    const imageGenerateTool = (0, image_generate_tool_js_1.createImageGenerateTool)({
        config: options?.config,
        agentDir: options?.agentDir,
        workspaceDir,
        sandbox,
        fsPolicy: options?.fsPolicy,
    });
    const videoGenerateTool = (0, video_generate_tool_js_1.createVideoGenerateTool)({
        config: options?.config,
        agentDir: options?.agentDir,
        agentSessionKey: options?.agentSessionKey,
        requesterOrigin: deliveryContext ?? undefined,
        workspaceDir,
        sandbox,
        fsPolicy: options?.fsPolicy,
    });
    const musicGenerateTool = (0, music_generate_tool_js_1.createMusicGenerateTool)({
        config: options?.config,
        agentDir: options?.agentDir,
        agentSessionKey: options?.agentSessionKey,
        requesterOrigin: deliveryContext ?? undefined,
        workspaceDir,
        sandbox,
        fsPolicy: options?.fsPolicy,
    });
    const pdfTool = options?.agentDir?.trim()
        ? (0, pdf_tool_js_1.createPdfTool)({
            config: options?.config,
            agentDir: options.agentDir,
            workspaceDir,
            sandbox,
            fsPolicy: options?.fsPolicy,
        })
        : null;
    const webSearchTool = (0, web_tools_js_1.createWebSearchTool)({
        config: options?.config,
        sandboxed: options?.sandboxed,
        runtimeWebSearch: runtimeWebTools?.search,
    });
    const webFetchTool = (0, web_tools_js_1.createWebFetchTool)({
        config: options?.config,
        sandboxed: options?.sandboxed,
        runtimeWebFetch: runtimeWebTools?.fetch,
    });
    const messageTool = options?.disableMessageTool
        ? null
        : (0, message_tool_js_1.createMessageTool)({
            agentAccountId: options?.agentAccountId,
            agentSessionKey: options?.agentSessionKey,
            sessionId: options?.sessionId,
            config: options?.config,
            currentChannelId: options?.currentChannelId,
            currentChannelProvider: options?.agentChannel,
            currentThreadTs: options?.currentThreadTs,
            currentMessageId: options?.currentMessageId,
            replyToMode: options?.replyToMode,
            hasRepliedRef: options?.hasRepliedRef,
            sandboxRoot: options?.sandboxRoot,
            requireExplicitTarget: options?.requireExplicitMessageTarget,
            requesterSenderId: options?.requesterSenderId ?? undefined,
            senderIsOwner: options?.senderIsOwner,
        });
    const nodesToolBase = (0, nodes_tool_js_1.createNodesTool)({
        agentSessionKey: options?.agentSessionKey,
        agentChannel: options?.agentChannel,
        agentAccountId: options?.agentAccountId,
        currentChannelId: options?.currentChannelId,
        currentThreadTs: options?.currentThreadTs,
        config: options?.config,
        modelHasVision: options?.modelHasVision,
        allowMediaInvokeCommands: options?.allowMediaInvokeCommands,
    });
    const nodesTool = (0, openclaw_tools_nodes_workspace_guard_js_1.applyNodesToolWorkspaceGuard)(nodesToolBase, {
        fsPolicy: options?.fsPolicy,
        sandboxContainerWorkdir: options?.sandboxContainerWorkdir,
        sandboxRoot: options?.sandboxRoot,
        workspaceDir,
    });
    const tools = [
        (0, canvas_tool_js_1.createCanvasTool)({ config: options?.config }),
        nodesTool,
        (0, cron_tool_js_1.createCronTool)({
            agentSessionKey: options?.agentSessionKey,
        }),
        ...(messageTool ? [messageTool] : []),
        (0, tts_tool_js_1.createTtsTool)({
            agentChannel: options?.agentChannel,
            config: options?.config,
        }),
        ...(0, openclaw_tools_registration_js_1.collectPresentOpenClawTools)([imageGenerateTool, musicGenerateTool, videoGenerateTool]),
        (0, gateway_tool_js_1.createGatewayTool)({
            agentSessionKey: options?.agentSessionKey,
            config: options?.config,
        }),
        (0, agents_list_tool_js_1.createAgentsListTool)({
            agentSessionKey: options?.agentSessionKey,
            requesterAgentIdOverride: options?.requesterAgentIdOverride,
        }),
        ...((0, openclaw_tools_registration_js_1.isUpdatePlanToolEnabledForOpenClawTools)({
            config: resolvedConfig,
            agentSessionKey: options?.agentSessionKey,
            agentId: options?.requesterAgentIdOverride,
            modelProvider: options?.modelProvider,
            modelId: options?.modelId,
        })
            ? [(0, update_plan_tool_js_1.createUpdatePlanTool)()]
            : []),
        (0, sessions_list_tool_js_1.createSessionsListTool)({
            agentSessionKey: options?.agentSessionKey,
            sandboxed: options?.sandboxed,
            config: resolvedConfig,
            callGateway: openClawToolsDeps.callGateway,
        }),
        (0, sessions_history_tool_js_1.createSessionsHistoryTool)({
            agentSessionKey: options?.agentSessionKey,
            sandboxed: options?.sandboxed,
            config: resolvedConfig,
            callGateway: openClawToolsDeps.callGateway,
        }),
        (0, sessions_send_tool_js_1.createSessionsSendTool)({
            agentSessionKey: options?.agentSessionKey,
            agentChannel: options?.agentChannel,
            sandboxed: options?.sandboxed,
            config: resolvedConfig,
            callGateway: openClawToolsDeps.callGateway,
        }),
        (0, sessions_yield_tool_js_1.createSessionsYieldTool)({
            sessionId: options?.sessionId,
            onYield: options?.onYield,
        }),
        (0, sessions_spawn_tool_js_1.createSessionsSpawnTool)({
            agentSessionKey: options?.agentSessionKey,
            agentChannel: options?.agentChannel,
            agentAccountId: options?.agentAccountId,
            agentTo: options?.agentTo,
            agentThreadId: options?.agentThreadId,
            agentGroupId: options?.agentGroupId,
            agentGroupChannel: options?.agentGroupChannel,
            agentGroupSpace: options?.agentGroupSpace,
            sandboxed: options?.sandboxed,
            requesterAgentIdOverride: options?.requesterAgentIdOverride,
            workspaceDir: spawnWorkspaceDir,
        }),
        (0, subagents_tool_js_1.createSubagentsTool)({
            agentSessionKey: options?.agentSessionKey,
        }),
        (0, session_status_tool_js_1.createSessionStatusTool)({
            agentSessionKey: options?.agentSessionKey,
            config: resolvedConfig,
            sandboxed: options?.sandboxed,
        }),
        ...(0, openclaw_tools_registration_js_1.collectPresentOpenClawTools)([webSearchTool, webFetchTool, imageTool, pdfTool]),
    ];
    if (options?.disablePluginTools) {
        return tools;
    }
    const wrappedPluginTools = (0, openclaw_plugin_tools_js_1.resolveOpenClawPluginToolsForOptions)({
        options,
        resolvedConfig,
        existingToolNames: new Set(tools.map((tool) => tool.name)),
    });
    return [...tools, ...wrappedPluginTools];
}
exports.__testing = {
    setDepsForTest(overrides) {
        openClawToolsDeps = overrides
            ? {
                ...defaultOpenClawToolsDeps,
                ...overrides,
            }
            : defaultOpenClawToolsDeps;
    },
};
