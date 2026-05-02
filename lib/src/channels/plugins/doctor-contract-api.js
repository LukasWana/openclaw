"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadBundledChannelDoctorContractApi = loadBundledChannelDoctorContractApi;
const public_surface_loader_js_1 = require("../../plugins/public-surface-loader.js");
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
        }
    }
    return undefined;
}
function loadBundledChannelDoctorContractApi(channelId) {
    return loadBundledChannelPublicArtifact(channelId, ["doctor-contract-api.js", "contract-api.js"]);
}
