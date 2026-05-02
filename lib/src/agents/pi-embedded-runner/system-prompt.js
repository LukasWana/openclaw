"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildEmbeddedSystemPrompt = buildEmbeddedSystemPrompt;
exports.createSystemPromptOverride = createSystemPromptOverride;
exports.applySystemPromptOverrideToSession = applySystemPromptOverrideToSession;
const system_prompt_js_1 = require("../system-prompt.js");
function buildEmbeddedSystemPrompt(params) {
    return (0, system_prompt_js_1.buildAgentSystemPrompt)({
        workspaceDir: params.workspaceDir,
        defaultThinkLevel: params.defaultThinkLevel,
        reasoningLevel: params.reasoningLevel,
        extraSystemPrompt: params.extraSystemPrompt,
        ownerNumbers: params.ownerNumbers,
        ownerDisplay: params.ownerDisplay,
        ownerDisplaySecret: params.ownerDisplaySecret,
        reasoningTagHint: params.reasoningTagHint,
        heartbeatPrompt: params.heartbeatPrompt,
        skillsPrompt: params.skillsPrompt,
        docsPath: params.docsPath,
        ttsHint: params.ttsHint,
        workspaceNotes: params.workspaceNotes,
        reactionGuidance: params.reactionGuidance,
        promptMode: params.promptMode,
        acpEnabled: params.acpEnabled,
        runtimeInfo: params.runtimeInfo,
        messageToolHints: params.messageToolHints,
        sandboxInfo: params.sandboxInfo,
        toolNames: params.tools.map((tool) => tool.name),
        modelAliasLines: params.modelAliasLines,
        userTimezone: params.userTimezone,
        userTime: params.userTime,
        userTimeFormat: params.userTimeFormat,
        contextFiles: params.contextFiles,
        includeMemorySection: params.includeMemorySection,
        memoryCitationsMode: params.memoryCitationsMode,
        promptContribution: params.promptContribution,
    });
}
function createSystemPromptOverride(systemPrompt) {
    const override = systemPrompt.trim();
    return (_defaultPrompt) => override;
}
function applySystemPromptOverrideToSession(session, override) {
    const prompt = typeof override === "function" ? override() : override.trim();
    session.agent.state.systemPrompt = prompt;
    const mutableSession = session;
    mutableSession._baseSystemPrompt = prompt;
    mutableSession._rebuildSystemPrompt = () => prompt;
}
