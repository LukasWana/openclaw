"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createEmptyPluginRegistry = createEmptyPluginRegistry;
function createEmptyPluginRegistry() {
    return {
        plugins: [],
        tools: [],
        hooks: [],
        typedHooks: [],
        channels: [],
        channelSetups: [],
        providers: [],
        cliBackends: [],
        textTransforms: [],
        speechProviders: [],
        realtimeTranscriptionProviders: [],
        realtimeVoiceProviders: [],
        mediaUnderstandingProviders: [],
        imageGenerationProviders: [],
        videoGenerationProviders: [],
        musicGenerationProviders: [],
        webFetchProviders: [],
        webSearchProviders: [],
        memoryEmbeddingProviders: [],
        agentHarnesses: [],
        gatewayHandlers: {},
        gatewayMethodScopes: {},
        httpRoutes: [],
        cliRegistrars: [],
        reloads: [],
        nodeHostCommands: [],
        securityAuditCollectors: [],
        services: [],
        commands: [],
        conversationBindingResolvedHandlers: [],
        diagnostics: [],
    };
}
