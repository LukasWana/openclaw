"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TELEGRAM_VOICE_MIME_TYPES = exports.TELEGRAM_VOICE_AUDIO_EXTENSIONS = void 0;
exports.isTelegramVoiceCompatibleAudio = isTelegramVoiceCompatibleAudio;
exports.isVoiceCompatibleAudio = isVoiceCompatibleAudio;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const mime_js_1 = require("./mime.js");
exports.TELEGRAM_VOICE_AUDIO_EXTENSIONS = new Set([".oga", ".ogg", ".opus", ".mp3", ".m4a"]);
/**
 * MIME types compatible with voice messages.
 * Telegram sendVoice supports OGG/Opus, MP3, and M4A.
 * https://core.telegram.org/bots/api#sendvoice
 */
exports.TELEGRAM_VOICE_MIME_TYPES = new Set([
    "audio/ogg",
    "audio/opus",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/x-m4a",
    "audio/m4a",
]);
function isTelegramVoiceCompatibleAudio(opts) {
    const mime = (0, mime_js_1.normalizeMimeType)(opts.contentType);
    if (mime && exports.TELEGRAM_VOICE_MIME_TYPES.has(mime)) {
        return true;
    }
    const fileName = (0, string_coerce_js_1.normalizeOptionalString)(opts.fileName);
    if (!fileName) {
        return false;
    }
    const ext = (0, mime_js_1.getFileExtension)(fileName);
    if (!ext) {
        return false;
    }
    return exports.TELEGRAM_VOICE_AUDIO_EXTENSIONS.has(ext);
}
/**
 * Backward-compatible alias used across plugin/runtime call sites.
 * Keeps existing behavior while making Telegram-specific policy explicit.
 */
function isVoiceCompatibleAudio(opts) {
    return isTelegramVoiceCompatibleAudio(opts);
}
