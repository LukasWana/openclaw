"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createVideoGenerateListActionResult = createVideoGenerateListActionResult;
exports.createVideoGenerateStatusActionResult = createVideoGenerateStatusActionResult;
exports.createVideoGenerateDuplicateGuardResult = createVideoGenerateDuplicateGuardResult;
const capabilities_js_1 = require("../../video-generation/capabilities.js");
const runtime_js_1 = require("../../video-generation/runtime.js");
const video_generation_task_status_js_1 = require("../video-generation-task-status.js");
const media_generate_tool_actions_shared_js_1 = require("./media-generate-tool-actions-shared.js");
function summarizeVideoGenerationCapabilities(provider) {
    const supportedModes = (0, capabilities_js_1.listSupportedVideoGenerationModes)(provider);
    const generate = provider.capabilities.generate;
    const imageToVideo = provider.capabilities.imageToVideo;
    const videoToVideo = provider.capabilities.videoToVideo;
    // providerOptions may be declared at the mode level (generate) or at the flat
    // provider-capabilities level. The runtime checks both; surface the union so
    // the agent sees a single merged view of which opaque keys each provider
    // actually accepts.
    const declaredProviderOptions = {};
    for (const [key, type] of Object.entries(provider.capabilities.providerOptions ?? {})) {
        declaredProviderOptions[key] = type;
    }
    for (const [key, type] of Object.entries(generate?.providerOptions ?? {})) {
        declaredProviderOptions[key] = type;
    }
    for (const [key, type] of Object.entries(imageToVideo?.providerOptions ?? {})) {
        declaredProviderOptions[key] = type;
    }
    for (const [key, type] of Object.entries(videoToVideo?.providerOptions ?? {})) {
        declaredProviderOptions[key] = type;
    }
    const maxInputAudios = generate?.maxInputAudios ??
        imageToVideo?.maxInputAudios ??
        videoToVideo?.maxInputAudios ??
        provider.capabilities.maxInputAudios;
    const capabilities = [
        supportedModes.length > 0 ? `modes=${supportedModes.join("/")}` : null,
        generate?.maxVideos ? `maxVideos=${generate.maxVideos}` : null,
        imageToVideo?.maxInputImages ? `maxInputImages=${imageToVideo.maxInputImages}` : null,
        videoToVideo?.maxInputVideos ? `maxInputVideos=${videoToVideo.maxInputVideos}` : null,
        typeof maxInputAudios === "number" && maxInputAudios > 0
            ? `maxInputAudios=${maxInputAudios}`
            : null,
        generate?.maxDurationSeconds ? `maxDurationSeconds=${generate.maxDurationSeconds}` : null,
        generate?.supportedDurationSeconds?.length
            ? `supportedDurationSeconds=${generate.supportedDurationSeconds.join("/")}`
            : null,
        generate?.supportedDurationSecondsByModel &&
            Object.keys(generate.supportedDurationSecondsByModel).length > 0
            ? `supportedDurationSecondsByModel=${Object.entries(generate.supportedDurationSecondsByModel)
                .map(([modelId, durations]) => `${modelId}:${durations.join("/")}`)
                .join("; ")}`
            : null,
        generate?.supportsResolution ? "resolution" : null,
        generate?.supportsAspectRatio ? "aspectRatio" : null,
        generate?.supportsSize ? "size" : null,
        generate?.supportsAudio ? "audio" : null,
        generate?.supportsWatermark ? "watermark" : null,
        Object.keys(declaredProviderOptions).length > 0
            ? `providerOptions={${Object.entries(declaredProviderOptions)
                .map(([key, type]) => `${key}:${type}`)
                .join(", ")}}`
            : null,
    ]
        .filter((entry) => Boolean(entry))
        .join(", ");
    return capabilities;
}
function createVideoGenerateListActionResult(config) {
    const providers = (0, runtime_js_1.listRuntimeVideoGenerationProviders)({ config });
    return (0, media_generate_tool_actions_shared_js_1.createMediaGenerateProviderListActionResult)({
        providers,
        emptyText: "No video-generation providers are registered.",
        listModes: capabilities_js_1.listSupportedVideoGenerationModes,
        summarizeCapabilities: summarizeVideoGenerationCapabilities,
    });
}
const videoGenerateTaskStatusActions = (0, media_generate_tool_actions_shared_js_1.createMediaGenerateTaskStatusActions)({
    inactiveText: "No active video generation task is currently running for this session.",
    findActiveTask: (sessionKey) => (0, video_generation_task_status_js_1.findActiveVideoGenerationTaskForSession)(sessionKey) ?? undefined,
    buildStatusText: video_generation_task_status_js_1.buildVideoGenerationTaskStatusText,
    buildStatusDetails: video_generation_task_status_js_1.buildVideoGenerationTaskStatusDetails,
});
function createVideoGenerateStatusActionResult(sessionKey) {
    return videoGenerateTaskStatusActions.createStatusActionResult(sessionKey);
}
function createVideoGenerateDuplicateGuardResult(sessionKey) {
    return videoGenerateTaskStatusActions.createDuplicateGuardResult(sessionKey);
}
