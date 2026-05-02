"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCommandsSystemPromptBundle = resolveCommandsSystemPromptBundle;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const bootstrap_files_js_1 = require("../../agents/bootstrap-files.js");
const exec_defaults_js_1 = require("../../agents/exec-defaults.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const sandbox_info_js_1 = require("../../agents/pi-embedded-runner/sandbox-info.js");
const pi_tools_js_1 = require("../../agents/pi-tools.js");
const sandbox_js_1 = require("../../agents/sandbox.js");
const skills_js_1 = require("../../agents/skills.js");
const refresh_state_js_1 = require("../../agents/skills/refresh-state.js");
const system_prompt_params_js_1 = require("../../agents/system-prompt-params.js");
const system_prompt_js_1 = require("../../agents/system-prompt.js");
const skills_remote_js_1 = require("../../infra/skills-remote.js");
const tts_js_1 = require("../../tts/tts.js");
async function resolveCommandsSystemPromptBundle(params) {
    const workspaceDir = params.workspaceDir;
    const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
    const { sessionAgentId } = (0, agent_scope_js_1.resolveSessionAgentIds)({
        sessionKey: params.sessionKey,
        config: params.cfg,
        agentId: params.agentId,
    });
    const { bootstrapFiles, contextFiles: injectedFiles } = await (0, bootstrap_files_js_1.resolveBootstrapContextForRun)({
        workspaceDir,
        config: params.cfg,
        sessionKey: params.sessionKey,
        sessionId: targetSessionEntry?.sessionId,
    });
    const sandboxRuntime = (0, sandbox_js_1.resolveSandboxRuntimeStatus)({
        cfg: params.cfg,
        sessionKey: params.sessionKey ?? params.ctx.SessionKey,
    });
    const skillsSnapshot = (() => {
        try {
            return (0, skills_js_1.buildWorkspaceSkillSnapshot)(workspaceDir, {
                config: params.cfg,
                agentId: sessionAgentId,
                eligibility: {
                    remote: (0, skills_remote_js_1.getRemoteSkillEligibility)({
                        advertiseExecNode: (0, exec_defaults_js_1.canExecRequestNode)({
                            cfg: params.cfg,
                            sessionEntry: targetSessionEntry,
                            sessionKey: params.sessionKey,
                            agentId: sessionAgentId,
                        }),
                    }),
                },
                snapshotVersion: (0, refresh_state_js_1.getSkillsSnapshotVersion)(workspaceDir),
            });
        }
        catch {
            return { prompt: "", skills: [], resolvedSkills: [] };
        }
    })();
    const skillsPrompt = skillsSnapshot.prompt ?? "";
    const tools = (() => {
        try {
            return (0, pi_tools_js_1.createOpenClawCodingTools)({
                config: params.cfg,
                agentId: sessionAgentId,
                workspaceDir,
                sessionKey: params.sessionKey,
                allowGatewaySubagentBinding: true,
                messageProvider: params.command.channel,
                groupId: targetSessionEntry?.groupId ?? undefined,
                groupChannel: targetSessionEntry?.groupChannel ?? undefined,
                groupSpace: targetSessionEntry?.space ?? undefined,
                spawnedBy: targetSessionEntry?.spawnedBy ?? undefined,
                senderId: params.command.senderId,
                senderName: params.ctx.SenderName,
                senderUsername: params.ctx.SenderUsername,
                senderE164: params.ctx.SenderE164,
                senderIsOwner: params.command.senderIsOwner,
                modelProvider: params.provider,
                modelId: params.model,
            });
        }
        catch {
            return [];
        }
    })();
    const toolNames = tools.map((t) => t.name);
    const defaultModelRef = (0, model_selection_js_1.resolveDefaultModelForAgent)({
        cfg: params.cfg,
        agentId: sessionAgentId,
    });
    const defaultModelLabel = `${defaultModelRef.provider}/${defaultModelRef.model}`;
    const { runtimeInfo, userTimezone, userTime, userTimeFormat } = (0, system_prompt_params_js_1.buildSystemPromptParams)({
        config: params.cfg,
        agentId: sessionAgentId,
        workspaceDir,
        cwd: process.cwd(),
        runtime: {
            host: "unknown",
            os: "unknown",
            arch: "unknown",
            node: process.version,
            model: `${params.provider}/${params.model}`,
            defaultModel: defaultModelLabel,
        },
    });
    const fullAccessState = (0, sandbox_info_js_1.resolveEmbeddedFullAccessState)({
        execElevated: {
            enabled: params.elevated.enabled,
            allowed: params.elevated.allowed,
            defaultLevel: (params.resolvedElevatedLevel ?? "off"),
        },
    });
    const sandboxInfo = sandboxRuntime.sandboxed
        ? {
            enabled: true,
            workspaceDir,
            workspaceAccess: "rw",
            elevated: {
                allowed: params.elevated.allowed,
                defaultLevel: (params.resolvedElevatedLevel ?? "off"),
                fullAccessAvailable: fullAccessState.available,
                ...(fullAccessState.blockedReason
                    ? { fullAccessBlockedReason: fullAccessState.blockedReason }
                    : {}),
            },
        }
        : { enabled: false };
    const ttsHint = params.cfg ? (0, tts_js_1.buildTtsSystemPromptHint)(params.cfg) : undefined;
    const systemPrompt = (0, system_prompt_js_1.buildAgentSystemPrompt)({
        workspaceDir,
        defaultThinkLevel: params.resolvedThinkLevel,
        reasoningLevel: params.resolvedReasoningLevel,
        extraSystemPrompt: undefined,
        ownerNumbers: undefined,
        reasoningTagHint: false,
        toolNames,
        modelAliasLines: [],
        userTimezone,
        userTime,
        userTimeFormat,
        contextFiles: injectedFiles,
        skillsPrompt,
        heartbeatPrompt: undefined,
        ttsHint,
        acpEnabled: params.cfg?.acp?.enabled !== false,
        runtimeInfo,
        sandboxInfo,
        memoryCitationsMode: params.cfg?.memory?.citations,
    });
    return { systemPrompt, tools, skillsPrompt, bootstrapFiles, injectedFiles, sandboxRuntime };
}
