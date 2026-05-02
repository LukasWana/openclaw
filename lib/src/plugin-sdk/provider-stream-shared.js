"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createZaiToolStreamWrapper = exports.createToolStreamWrapper = exports.streamWithPayloadPatch = exports.resolveMoonshotThinkingType = exports.createMoonshotThinkingWrapper = exports.isAnthropicBedrockModel = exports.createBedrockNoCacheWrapper = exports.applyAnthropicEphemeralCacheControlMarkers = exports.hasCopilotVisionInput = exports.buildCopilotDynamicHeaders = exports.resolveAnthropicPayloadPolicy = exports.applyAnthropicPayloadPolicyToParams = void 0;
exports.composeProviderStreamWrappers = composeProviderStreamWrappers;
exports.defaultToolStreamExtraParams = defaultToolStreamExtraParams;
exports.decodeHtmlEntitiesInObject = decodeHtmlEntitiesInObject;
exports.createHtmlEntityToolCallArgumentDecodingWrapper = createHtmlEntityToolCallArgumentDecodingWrapper;
const pi_ai_1 = require("@mariozechner/pi-ai");
function composeProviderStreamWrappers(baseStreamFn, ...wrappers) {
    return wrappers.reduce((streamFn, wrapper) => (wrapper ? wrapper(streamFn) : streamFn), baseStreamFn);
}
function defaultToolStreamExtraParams(extraParams) {
    if (extraParams?.tool_stream !== undefined) {
        return extraParams;
    }
    return {
        ...extraParams,
        tool_stream: true,
    };
}
const HTML_ENTITY_RE = /&(?:amp|lt|gt|quot|apos|#39|#x[0-9a-f]+|#\d+);/i;
function decodeHtmlEntities(value) {
    return value
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&apos;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
        .replace(/&#(\d+);/gi, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10)));
}
function decodeHtmlEntitiesInObject(value) {
    if (typeof value === "string") {
        return HTML_ENTITY_RE.test(value) ? decodeHtmlEntities(value) : value;
    }
    if (Array.isArray(value)) {
        return value.map(decodeHtmlEntitiesInObject);
    }
    if (value && typeof value === "object") {
        const result = {};
        for (const [key, entry] of Object.entries(value)) {
            result[key] = decodeHtmlEntitiesInObject(entry);
        }
        return result;
    }
    return value;
}
function decodeToolCallArgumentsHtmlEntitiesInMessage(message) {
    if (!message || typeof message !== "object") {
        return;
    }
    const content = message.content;
    if (!Array.isArray(content)) {
        return;
    }
    for (const block of content) {
        if (!block || typeof block !== "object") {
            continue;
        }
        const typedBlock = block;
        if (typedBlock.type !== "toolCall" || !typedBlock.arguments) {
            continue;
        }
        if (typeof typedBlock.arguments === "object") {
            typedBlock.arguments = decodeHtmlEntitiesInObject(typedBlock.arguments);
        }
    }
}
function wrapStreamDecodeToolCallArgumentHtmlEntities(stream) {
    const originalResult = stream.result.bind(stream);
    stream.result = async () => {
        const message = await originalResult();
        decodeToolCallArgumentsHtmlEntitiesInMessage(message);
        return message;
    };
    const originalAsyncIterator = stream[Symbol.asyncIterator].bind(stream);
    stream[Symbol.asyncIterator] =
        function () {
            const iterator = originalAsyncIterator();
            return {
                async next() {
                    const result = await iterator.next();
                    if (!result.done && result.value && typeof result.value === "object") {
                        const event = result.value;
                        decodeToolCallArgumentsHtmlEntitiesInMessage(event.partial);
                        decodeToolCallArgumentsHtmlEntitiesInMessage(event.message);
                    }
                    return result;
                },
                async return(value) {
                    return iterator.return?.(value) ?? { done: true, value: undefined };
                },
                async throw(error) {
                    return iterator.throw?.(error) ?? { done: true, value: undefined };
                },
            };
        };
    return stream;
}
function createHtmlEntityToolCallArgumentDecodingWrapper(baseStreamFn) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        const maybeStream = underlying(model, context, options);
        if (maybeStream && typeof maybeStream === "object" && "then" in maybeStream) {
            return Promise.resolve(maybeStream).then((stream) => wrapStreamDecodeToolCallArgumentHtmlEntities(stream));
        }
        return wrapStreamDecodeToolCallArgumentHtmlEntities(maybeStream);
    };
}
var anthropic_payload_policy_js_1 = require("../agents/anthropic-payload-policy.js");
Object.defineProperty(exports, "applyAnthropicPayloadPolicyToParams", { enumerable: true, get: function () { return anthropic_payload_policy_js_1.applyAnthropicPayloadPolicyToParams; } });
Object.defineProperty(exports, "resolveAnthropicPayloadPolicy", { enumerable: true, get: function () { return anthropic_payload_policy_js_1.resolveAnthropicPayloadPolicy; } });
var copilot_dynamic_headers_js_1 = require("../agents/copilot-dynamic-headers.js");
Object.defineProperty(exports, "buildCopilotDynamicHeaders", { enumerable: true, get: function () { return copilot_dynamic_headers_js_1.buildCopilotDynamicHeaders; } });
Object.defineProperty(exports, "hasCopilotVisionInput", { enumerable: true, get: function () { return copilot_dynamic_headers_js_1.hasCopilotVisionInput; } });
var anthropic_cache_control_payload_js_1 = require("../agents/pi-embedded-runner/anthropic-cache-control-payload.js");
Object.defineProperty(exports, "applyAnthropicEphemeralCacheControlMarkers", { enumerable: true, get: function () { return anthropic_cache_control_payload_js_1.applyAnthropicEphemeralCacheControlMarkers; } });
var bedrock_stream_wrappers_js_1 = require("../agents/pi-embedded-runner/bedrock-stream-wrappers.js");
Object.defineProperty(exports, "createBedrockNoCacheWrapper", { enumerable: true, get: function () { return bedrock_stream_wrappers_js_1.createBedrockNoCacheWrapper; } });
Object.defineProperty(exports, "isAnthropicBedrockModel", { enumerable: true, get: function () { return bedrock_stream_wrappers_js_1.isAnthropicBedrockModel; } });
var moonshot_thinking_stream_wrappers_js_1 = require("../agents/pi-embedded-runner/moonshot-thinking-stream-wrappers.js");
Object.defineProperty(exports, "createMoonshotThinkingWrapper", { enumerable: true, get: function () { return moonshot_thinking_stream_wrappers_js_1.createMoonshotThinkingWrapper; } });
Object.defineProperty(exports, "resolveMoonshotThinkingType", { enumerable: true, get: function () { return moonshot_thinking_stream_wrappers_js_1.resolveMoonshotThinkingType; } });
var stream_payload_utils_js_1 = require("../agents/pi-embedded-runner/stream-payload-utils.js");
Object.defineProperty(exports, "streamWithPayloadPatch", { enumerable: true, get: function () { return stream_payload_utils_js_1.streamWithPayloadPatch; } });
var zai_stream_wrappers_js_1 = require("../agents/pi-embedded-runner/zai-stream-wrappers.js");
Object.defineProperty(exports, "createToolStreamWrapper", { enumerable: true, get: function () { return zai_stream_wrappers_js_1.createToolStreamWrapper; } });
Object.defineProperty(exports, "createZaiToolStreamWrapper", { enumerable: true, get: function () { return zai_stream_wrappers_js_1.createZaiToolStreamWrapper; } });
