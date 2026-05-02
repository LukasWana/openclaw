"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_CONFIG_MIGRATIONS_AUDIO = void 0;
const legacy_shared_js_1 = require("../../../config/legacy.shared.js");
function applyLegacyAudioTranscriptionModel(params) {
    const mapped = (0, legacy_shared_js_1.mapLegacyAudioTranscription)(params.source);
    if (!mapped) {
        params.changes.push(params.invalidMessage);
        return;
    }
    const tools = (0, legacy_shared_js_1.ensureRecord)(params.raw, "tools");
    const media = (0, legacy_shared_js_1.ensureRecord)(tools, "media");
    const mediaAudio = (0, legacy_shared_js_1.ensureRecord)(media, "audio");
    const models = Array.isArray(mediaAudio.models) ? mediaAudio.models : [];
    if (models.length === 0) {
        mediaAudio.enabled = true;
        mediaAudio.models = [mapped];
        params.changes.push(params.movedMessage);
        return;
    }
    params.changes.push(params.alreadySetMessage);
}
exports.LEGACY_CONFIG_MIGRATIONS_AUDIO = [
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "audio.transcription-v2",
        describe: "Move audio.transcription to tools.media.audio.models",
        apply: (raw, changes) => {
            const audio = (0, legacy_shared_js_1.getRecord)(raw.audio);
            if (audio?.transcription === undefined) {
                return;
            }
            applyLegacyAudioTranscriptionModel({
                raw,
                source: audio.transcription,
                changes,
                movedMessage: "Moved audio.transcription → tools.media.audio.models.",
                alreadySetMessage: "Removed audio.transcription (tools.media.audio.models already set).",
                invalidMessage: "Removed audio.transcription (invalid or empty command).",
            });
            delete audio.transcription;
            if (Object.keys(audio).length === 0) {
                delete raw.audio;
            }
            else {
                raw.audio = audio;
            }
        },
    }),
];
