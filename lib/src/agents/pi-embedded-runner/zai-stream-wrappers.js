"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createZaiToolStreamWrapper = void 0;
exports.createToolStreamWrapper = createToolStreamWrapper;
const pi_ai_1 = require("@mariozechner/pi-ai");
const stream_payload_utils_js_1 = require("./stream-payload-utils.js");
/**
 * Inject `tool_stream=true` so tool-call deltas stream in real time.
 * Providers can disable this by setting `params.tool_stream=false`.
 */
function createToolStreamWrapper(baseStreamFn, enabled) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        if (!enabled) {
            return underlying(model, context, options);
        }
        return (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, options, (payloadObj) => {
            payloadObj.tool_stream = true;
        });
    };
}
exports.createZaiToolStreamWrapper = createToolStreamWrapper;
