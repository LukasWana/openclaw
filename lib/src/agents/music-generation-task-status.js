"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MUSIC_GENERATION_TASK_KIND = void 0;
exports.isActiveMusicGenerationTask = isActiveMusicGenerationTask;
exports.getMusicGenerationTaskProviderId = getMusicGenerationTaskProviderId;
exports.findActiveMusicGenerationTaskForSession = findActiveMusicGenerationTaskForSession;
exports.buildMusicGenerationTaskStatusDetails = buildMusicGenerationTaskStatusDetails;
exports.buildMusicGenerationTaskStatusText = buildMusicGenerationTaskStatusText;
exports.buildActiveMusicGenerationTaskPromptContextForSession = buildActiveMusicGenerationTaskPromptContextForSession;
const media_generation_task_status_shared_js_1 = require("./media-generation-task-status-shared.js");
exports.MUSIC_GENERATION_TASK_KIND = "music_generation";
const MUSIC_GENERATION_SOURCE_PREFIX = "music_generate";
function isActiveMusicGenerationTask(task) {
    return (0, media_generation_task_status_shared_js_1.isActiveMediaGenerationTask)({
        task,
        taskKind: exports.MUSIC_GENERATION_TASK_KIND,
    });
}
function getMusicGenerationTaskProviderId(task) {
    return (0, media_generation_task_status_shared_js_1.getMediaGenerationTaskProviderId)(task, MUSIC_GENERATION_SOURCE_PREFIX);
}
function findActiveMusicGenerationTaskForSession(sessionKey) {
    return (0, media_generation_task_status_shared_js_1.findActiveMediaGenerationTaskForSession)({
        sessionKey,
        taskKind: exports.MUSIC_GENERATION_TASK_KIND,
        sourcePrefix: MUSIC_GENERATION_SOURCE_PREFIX,
    });
}
function buildMusicGenerationTaskStatusDetails(task) {
    return (0, media_generation_task_status_shared_js_1.buildMediaGenerationTaskStatusDetails)({
        task,
        sourcePrefix: MUSIC_GENERATION_SOURCE_PREFIX,
    });
}
function buildMusicGenerationTaskStatusText(task, params) {
    return (0, media_generation_task_status_shared_js_1.buildMediaGenerationTaskStatusText)({
        task,
        sourcePrefix: MUSIC_GENERATION_SOURCE_PREFIX,
        nounLabel: "Music generation",
        toolName: "music_generate",
        completionLabel: "music",
        duplicateGuard: params?.duplicateGuard,
    });
}
function buildActiveMusicGenerationTaskPromptContextForSession(sessionKey) {
    return (0, media_generation_task_status_shared_js_1.buildActiveMediaGenerationTaskPromptContextForSession)({
        sessionKey,
        taskKind: exports.MUSIC_GENERATION_TASK_KIND,
        sourcePrefix: MUSIC_GENERATION_SOURCE_PREFIX,
        nounLabel: "Music generation",
        toolName: "music_generate",
        completionLabel: "music tracks",
    });
}
