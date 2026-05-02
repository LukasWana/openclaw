"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRuntimeMedia = createRuntimeMedia;
const audio_js_1 = require("../../media/audio.js");
const constants_js_1 = require("../../media/constants.js");
const image_ops_js_1 = require("../../media/image-ops.js");
const mime_js_1 = require("../../media/mime.js");
const web_media_js_1 = require("../../media/web-media.js");
function createRuntimeMedia() {
    return {
        loadWebMedia: web_media_js_1.loadWebMedia,
        detectMime: mime_js_1.detectMime,
        mediaKindFromMime: constants_js_1.mediaKindFromMime,
        isVoiceCompatibleAudio: audio_js_1.isVoiceCompatibleAudio,
        getImageMetadata: image_ops_js_1.getImageMetadata,
        resizeToJpeg: image_ops_js_1.resizeToJpeg,
    };
}
