"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.failMusicGenerationTaskRun = exports.completeMusicGenerationTaskRun = exports.recordMusicGenerationTaskProgress = exports.createMusicGenerationTaskRun = void 0;
exports.wakeMusicGenerationTaskCompletion = wakeMusicGenerationTaskCompletion;
const music_generation_task_status_js_1 = require("../music-generation-task-status.js");
const media_generate_background_shared_js_1 = require("./media-generate-background-shared.js");
const musicGenerationTaskLifecycle = (0, media_generate_background_shared_js_1.createMediaGenerationTaskLifecycle)({
    toolName: "music_generate",
    taskKind: music_generation_task_status_js_1.MUSIC_GENERATION_TASK_KIND,
    label: "Music generation",
    queuedProgressSummary: "Queued music generation",
    generatedLabel: "track",
    failureProgressSummary: "Music generation failed",
    eventSource: "music_generation",
    announceType: "music generation task",
    completionLabel: "music",
});
const createMusicGenerationTaskRun = (...params) => musicGenerationTaskLifecycle.createTaskRun(...params);
exports.createMusicGenerationTaskRun = createMusicGenerationTaskRun;
const recordMusicGenerationTaskProgress = (...params) => musicGenerationTaskLifecycle.recordTaskProgress(...params);
exports.recordMusicGenerationTaskProgress = recordMusicGenerationTaskProgress;
const completeMusicGenerationTaskRun = (...params) => musicGenerationTaskLifecycle.completeTaskRun(...params);
exports.completeMusicGenerationTaskRun = completeMusicGenerationTaskRun;
const failMusicGenerationTaskRun = (...params) => musicGenerationTaskLifecycle.failTaskRun(...params);
exports.failMusicGenerationTaskRun = failMusicGenerationTaskRun;
async function wakeMusicGenerationTaskCompletion(params) {
    await musicGenerationTaskLifecycle.wakeTaskCompletion(params);
}
