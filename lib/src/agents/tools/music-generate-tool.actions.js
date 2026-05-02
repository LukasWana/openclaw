"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMusicGenerateListActionResult = createMusicGenerateListActionResult;
exports.createMusicGenerateStatusActionResult = createMusicGenerateStatusActionResult;
exports.createMusicGenerateDuplicateGuardResult = createMusicGenerateDuplicateGuardResult;
const capabilities_js_1 = require("../../music-generation/capabilities.js");
const runtime_js_1 = require("../../music-generation/runtime.js");
const music_generation_task_status_js_1 = require("../music-generation-task-status.js");
const media_generate_tool_actions_shared_js_1 = require("./media-generate-tool-actions-shared.js");
function summarizeMusicGenerationCapabilities(provider) {
    const supportedModes = (0, capabilities_js_1.listSupportedMusicGenerationModes)(provider);
    const generate = provider.capabilities.generate;
    const edit = provider.capabilities.edit;
    const capabilities = [
        supportedModes.length > 0 ? `modes=${supportedModes.join("/")}` : null,
        generate?.maxTracks ? `maxTracks=${generate.maxTracks}` : null,
        edit?.maxInputImages ? `maxInputImages=${edit.maxInputImages}` : null,
        generate?.maxDurationSeconds ? `maxDurationSeconds=${generate.maxDurationSeconds}` : null,
        generate?.supportsLyrics ? "lyrics" : null,
        generate?.supportsInstrumental ? "instrumental" : null,
        generate?.supportsDuration ? "duration" : null,
        generate?.supportsFormat ? "format" : null,
        generate?.supportedFormats?.length
            ? `supportedFormats=${generate.supportedFormats.join("/")}`
            : null,
        generate?.supportedFormatsByModel && Object.keys(generate.supportedFormatsByModel).length > 0
            ? `supportedFormatsByModel=${Object.entries(generate.supportedFormatsByModel)
                .map(([modelId, formats]) => `${modelId}:${formats.join("/")}`)
                .join("; ")}`
            : null,
    ]
        .filter((entry) => Boolean(entry))
        .join(", ");
    return capabilities;
}
function createMusicGenerateListActionResult(config) {
    const providers = (0, runtime_js_1.listRuntimeMusicGenerationProviders)({ config });
    return (0, media_generate_tool_actions_shared_js_1.createMediaGenerateProviderListActionResult)({
        providers,
        emptyText: "No music-generation providers are registered.",
        listModes: capabilities_js_1.listSupportedMusicGenerationModes,
        summarizeCapabilities: summarizeMusicGenerationCapabilities,
    });
}
const musicGenerateTaskStatusActions = (0, media_generate_tool_actions_shared_js_1.createMediaGenerateTaskStatusActions)({
    inactiveText: "No active music generation task is currently running for this session.",
    findActiveTask: (sessionKey) => (0, music_generation_task_status_js_1.findActiveMusicGenerationTaskForSession)(sessionKey) ?? undefined,
    buildStatusText: music_generation_task_status_js_1.buildMusicGenerationTaskStatusText,
    buildStatusDetails: music_generation_task_status_js_1.buildMusicGenerationTaskStatusDetails,
});
function createMusicGenerateStatusActionResult(sessionKey) {
    return musicGenerateTaskStatusActions.createStatusActionResult(sessionKey);
}
function createMusicGenerateDuplicateGuardResult(sessionKey) {
    return musicGenerateTaskStatusActions.createDuplicateGuardResult(sessionKey);
}
