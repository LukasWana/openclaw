"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBundledChannelGatewayAuthBypassPaths = resolveBundledChannelGatewayAuthBypassPaths;
const public_surface_loader_js_1 = require("../../plugins/public-surface-loader.js");
const GATEWAY_AUTH_API_ARTIFACT_BASENAME = "gateway-auth-api.js";
const MISSING_PUBLIC_SURFACE_PREFIX = "Unable to resolve bundled plugin public surface ";
function loadBundledChannelGatewayAuthApi(channelId) {
    try {
        return (0, public_surface_loader_js_1.loadBundledPluginPublicArtifactModuleSync)({
            dirName: channelId,
            artifactBasename: GATEWAY_AUTH_API_ARTIFACT_BASENAME,
        });
    }
    catch (error) {
        if (error instanceof Error && error.message.startsWith(MISSING_PUBLIC_SURFACE_PREFIX)) {
            return undefined;
        }
        throw error;
    }
}
function resolveBundledChannelGatewayAuthBypassPaths(params) {
    const api = loadBundledChannelGatewayAuthApi(params.channelId);
    const paths = api?.resolveGatewayAuthBypassPaths?.({ cfg: params.cfg }) ?? [];
    return paths.flatMap((path) => (typeof path === "string" && path.trim() ? [path.trim()] : []));
}
