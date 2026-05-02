"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ONBOARDING_DEFAULT_TOOLS_PROFILE = exports.ONBOARDING_DEFAULT_DM_SCOPE = void 0;
exports.applyLocalSetupWorkspaceConfig = applyLocalSetupWorkspaceConfig;
exports.ONBOARDING_DEFAULT_DM_SCOPE = "per-channel-peer";
exports.ONBOARDING_DEFAULT_TOOLS_PROFILE = "coding";
function applyLocalSetupWorkspaceConfig(baseConfig, workspaceDir) {
    return {
        ...baseConfig,
        agents: {
            ...baseConfig.agents,
            defaults: {
                ...baseConfig.agents?.defaults,
                workspace: workspaceDir,
            },
        },
        gateway: {
            ...baseConfig.gateway,
            mode: "local",
        },
        session: {
            ...baseConfig.session,
            dmScope: baseConfig.session?.dmScope ?? exports.ONBOARDING_DEFAULT_DM_SCOPE,
        },
        tools: {
            ...baseConfig.tools,
            profile: baseConfig.tools?.profile ?? exports.ONBOARDING_DEFAULT_TOOLS_PROFILE,
        },
    };
}
