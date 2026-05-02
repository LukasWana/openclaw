"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProviderScopedAuthProfile = resolveProviderScopedAuthProfile;
exports.resolveRunAuthProfile = resolveRunAuthProfile;
function resolveProviderScopedAuthProfile(params) {
    const authProfileId = params.provider === params.primaryProvider ? params.authProfileId : undefined;
    return {
        authProfileId,
        authProfileIdSource: authProfileId ? params.authProfileIdSource : undefined,
    };
}
function resolveRunAuthProfile(run, provider) {
    return resolveProviderScopedAuthProfile({
        provider,
        primaryProvider: run.provider,
        authProfileId: run.authProfileId,
        authProfileIdSource: run.authProfileIdSource,
    });
}
