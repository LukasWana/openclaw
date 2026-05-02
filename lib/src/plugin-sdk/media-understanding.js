"use strict";
// Public media-understanding helpers and types for provider plugins.
Object.defineProperty(exports, "__esModule", { value: true });
exports.transcribeOpenAiCompatibleAudio = exports.resolveMediaUnderstandingString = exports.coerceOpenAiCompatibleVideoText = exports.buildOpenAiCompatibleVideoRequestBody = exports.describeImagesWithModel = exports.describeImageWithModel = void 0;
var image_runtime_js_1 = require("../media-understanding/image-runtime.js");
Object.defineProperty(exports, "describeImageWithModel", { enumerable: true, get: function () { return image_runtime_js_1.describeImageWithModel; } });
Object.defineProperty(exports, "describeImagesWithModel", { enumerable: true, get: function () { return image_runtime_js_1.describeImagesWithModel; } });
var openai_compatible_video_ts_1 = require("../media-understanding/openai-compatible-video.ts");
Object.defineProperty(exports, "buildOpenAiCompatibleVideoRequestBody", { enumerable: true, get: function () { return openai_compatible_video_ts_1.buildOpenAiCompatibleVideoRequestBody; } });
Object.defineProperty(exports, "coerceOpenAiCompatibleVideoText", { enumerable: true, get: function () { return openai_compatible_video_ts_1.coerceOpenAiCompatibleVideoText; } });
Object.defineProperty(exports, "resolveMediaUnderstandingString", { enumerable: true, get: function () { return openai_compatible_video_ts_1.resolveMediaUnderstandingString; } });
var openai_compatible_audio_js_1 = require("../media-understanding/openai-compatible-audio.js");
Object.defineProperty(exports, "transcribeOpenAiCompatibleAudio", { enumerable: true, get: function () { return openai_compatible_audio_js_1.transcribeOpenAiCompatibleAudio; } });
