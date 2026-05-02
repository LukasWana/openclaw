"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTtsTool = createTtsTool;
const typebox_1 = require("@sinclair/typebox");
const tokens_js_1 = require("../../auto-reply/tokens.js");
const config_js_1 = require("../../config/config.js");
const tts_js_1 = require("../../tts/tts.js");
const common_js_1 = require("./common.js");
const TtsToolSchema = typebox_1.Type.Object({
    text: typebox_1.Type.String({ description: "Text to convert to speech." }),
    channel: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Optional channel id to pick output format (e.g. telegram)." })),
});
function createTtsTool(opts) {
    return {
        label: "TTS",
        name: "tts",
        displaySummary: "Convert text to speech and return audio.",
        description: `Convert text to speech. Audio is delivered automatically from the tool result — reply with ${tokens_js_1.SILENT_REPLY_TOKEN} after a successful call to avoid duplicate messages.`,
        parameters: TtsToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const text = (0, common_js_1.readStringParam)(params, "text", { required: true });
            const channel = (0, common_js_1.readStringParam)(params, "channel");
            const cfg = opts?.config ?? (0, config_js_1.loadConfig)();
            const result = await (0, tts_js_1.textToSpeech)({
                text,
                cfg,
                channel: channel ?? opts?.agentChannel,
            });
            if (result.success && result.audioPath) {
                return {
                    content: [{ type: "text", text: "Generated audio reply." }],
                    details: {
                        audioPath: result.audioPath,
                        provider: result.provider,
                        media: {
                            mediaUrl: result.audioPath,
                            ...(result.voiceCompatible ? { audioAsVoice: true } : {}),
                        },
                    },
                };
            }
            return {
                content: [
                    {
                        type: "text",
                        text: result.error ?? "TTS conversion failed",
                    },
                ],
                details: { error: result.error },
            };
        },
    };
}
