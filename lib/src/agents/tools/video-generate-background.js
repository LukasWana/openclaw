"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.failVideoGenerationTaskRun = exports.completeVideoGenerationTaskRun = exports.recordVideoGenerationTaskProgress = exports.createVideoGenerationTaskRun = void 0;
exports.wakeVideoGenerationTaskCompletion = wakeVideoGenerationTaskCompletion;
const video_generation_task_status_js_1 = require("../video-generation-task-status.js");
const media_generate_background_shared_js_1 = require("./media-generate-background-shared.js");
const videoGenerationTaskLifecycle = (0, media_generate_background_shared_js_1.createMediaGenerationTaskLifecycle)({
    toolName: "video_generate",
    taskKind: video_generation_task_status_js_1.VIDEO_GENERATION_TASK_KIND,
    label: "Video generation",
    queuedProgressSummary: "Queued video generation",
    generatedLabel: "video",
    failureProgressSummary: "Video generation failed",
    eventSource: "video_generation",
    announceType: "video generation task",
    completionLabel: "video",
});
const createVideoGenerationTaskRun = (...params) => videoGenerationTaskLifecycle.createTaskRun(...params);
exports.createVideoGenerationTaskRun = createVideoGenerationTaskRun;
const recordVideoGenerationTaskProgress = (...params) => videoGenerationTaskLifecycle.recordTaskProgress(...params);
exports.recordVideoGenerationTaskProgress = recordVideoGenerationTaskProgress;
const completeVideoGenerationTaskRun = (...params) => videoGenerationTaskLifecycle.completeTaskRun(...params);
exports.completeVideoGenerationTaskRun = completeVideoGenerationTaskRun;
const failVideoGenerationTaskRun = (...params) => videoGenerationTaskLifecycle.failTaskRun(...params);
exports.failVideoGenerationTaskRun = failVideoGenerationTaskRun;
async function wakeVideoGenerationTaskCompletion(params) {
    await videoGenerationTaskLifecycle.wakeTaskCompletion(params);
}
