"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VIDEO_GENERATION_TASK_KIND = void 0;
exports.isActiveVideoGenerationTask = isActiveVideoGenerationTask;
exports.getVideoGenerationTaskProviderId = getVideoGenerationTaskProviderId;
exports.findActiveVideoGenerationTaskForSession = findActiveVideoGenerationTaskForSession;
exports.buildVideoGenerationTaskStatusDetails = buildVideoGenerationTaskStatusDetails;
exports.buildVideoGenerationTaskStatusText = buildVideoGenerationTaskStatusText;
exports.buildActiveVideoGenerationTaskPromptContextForSession = buildActiveVideoGenerationTaskPromptContextForSession;
const media_generation_task_status_shared_js_1 = require("./media-generation-task-status-shared.js");
exports.VIDEO_GENERATION_TASK_KIND = "video_generation";
const VIDEO_GENERATION_SOURCE_PREFIX = "video_generate";
function isActiveVideoGenerationTask(task) {
    return (0, media_generation_task_status_shared_js_1.isActiveMediaGenerationTask)({
        task,
        taskKind: exports.VIDEO_GENERATION_TASK_KIND,
    });
}
function getVideoGenerationTaskProviderId(task) {
    return (0, media_generation_task_status_shared_js_1.getMediaGenerationTaskProviderId)(task, VIDEO_GENERATION_SOURCE_PREFIX);
}
function findActiveVideoGenerationTaskForSession(sessionKey) {
    return (0, media_generation_task_status_shared_js_1.findActiveMediaGenerationTaskForSession)({
        sessionKey,
        taskKind: exports.VIDEO_GENERATION_TASK_KIND,
        sourcePrefix: VIDEO_GENERATION_SOURCE_PREFIX,
    });
}
function buildVideoGenerationTaskStatusDetails(task) {
    return (0, media_generation_task_status_shared_js_1.buildMediaGenerationTaskStatusDetails)({
        task,
        sourcePrefix: VIDEO_GENERATION_SOURCE_PREFIX,
    });
}
function buildVideoGenerationTaskStatusText(task, params) {
    return (0, media_generation_task_status_shared_js_1.buildMediaGenerationTaskStatusText)({
        task,
        sourcePrefix: VIDEO_GENERATION_SOURCE_PREFIX,
        nounLabel: "Video generation",
        toolName: "video_generate",
        completionLabel: "video",
        duplicateGuard: params?.duplicateGuard,
    });
}
function buildActiveVideoGenerationTaskPromptContextForSession(sessionKey) {
    return (0, media_generation_task_status_shared_js_1.buildActiveMediaGenerationTaskPromptContextForSession)({
        sessionKey,
        taskKind: exports.VIDEO_GENERATION_TASK_KIND,
        sourcePrefix: VIDEO_GENERATION_SOURCE_PREFIX,
        nounLabel: "Video generation",
        toolName: "video_generate",
        completionLabel: "videos",
    });
}
