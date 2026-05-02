"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadBundledChannelSecretContractApi = loadBundledChannelSecretContractApi;
exports.loadBundledChannelSecurityContractApi = loadBundledChannelSecurityContractApi;
const public_surface_loader_js_1 = require("../plugins/public-surface-loader.js");
function loadBundledChannelPublicArtifact(channelId, artifactBasenames) {
    for (const artifactBasename of artifactBasenames) {
        try {
            return (0, public_surface_loader_js_1.loadBundledPluginPublicArtifactModuleSync)({
                dirName: channelId,
                artifactBasename,
            });
        }
        catch (error) {
            if (error instanceof Error &&
                error.message.startsWith("Unable to resolve bundled plugin public surface ")) {
                continue;
            }
            if (process.env.OPENCLAW_DEBUG_CHANNEL_CONTRACT_API === "1") {
                const detail = error instanceof Error ? error.message : String(error);
                process.stderr.write(`[channel-contract-api] failed to load ${channelId}/${artifactBasename}: ${detail}\n`);
            }
        }
    }
    return undefined;
}
function loadBundledChannelSecretContractApi(channelId) {
    return loadBundledChannelPublicArtifact(channelId, ["secret-contract-api.js", "contract-api.js"]);
}
function loadBundledChannelSecurityContractApi(channelId) {
    return loadBundledChannelPublicArtifact(channelId, ["security-contract-api.js"]);
}
