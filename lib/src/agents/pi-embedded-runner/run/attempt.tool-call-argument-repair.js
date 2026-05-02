"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decodeHtmlEntitiesInObject = void 0;
exports.wrapStreamFnRepairMalformedToolCallArguments = wrapStreamFnRepairMalformedToolCallArguments;
exports.shouldRepairMalformedAnthropicToolCallArguments = shouldRepairMalformedAnthropicToolCallArguments;
exports.wrapStreamFnDecodeXaiToolCallArguments = wrapStreamFnDecodeXaiToolCallArguments;
const provider_stream_shared_js_1 = require("../../../plugin-sdk/provider-stream-shared.js");
Object.defineProperty(exports, "decodeHtmlEntitiesInObject", { enumerable: true, get: function () { return provider_stream_shared_js_1.decodeHtmlEntitiesInObject; } });
const model_selection_js_1 = require("../../model-selection.js");
const logger_js_1 = require("../logger.js");
function isToolCallBlockType(type) {
    return type === "toolCall" || type === "toolUse" || type === "functionCall";
}
function extractBalancedJsonPrefix(raw) {
    let start = 0;
    while (start < raw.length) {
        const char = raw[start];
        if (char === "{" || char === "[") {
            break;
        }
        start += 1;
    }
    if (start >= raw.length) {
        return null;
    }
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < raw.length; i += 1) {
        const char = raw[i];
        if (char === undefined) {
            break;
        }
        if (inString) {
            if (escaped) {
                escaped = false;
            }
            else if (char === "\\") {
                escaped = true;
            }
            else if (char === '"') {
                inString = false;
            }
            continue;
        }
        if (char === '"') {
            inString = true;
            continue;
        }
        if (char === "{" || char === "[") {
            depth += 1;
            continue;
        }
        if (char === "}" || char === "]") {
            depth -= 1;
            if (depth === 0) {
                return { json: raw.slice(start, i + 1), startIndex: start };
            }
        }
    }
    return null;
}
const MAX_TOOLCALL_REPAIR_BUFFER_CHARS = 64000;
const MAX_TOOLCALL_REPAIR_LEADING_CHARS = 96;
const MAX_TOOLCALL_REPAIR_TRAILING_CHARS = 3;
const TOOLCALL_REPAIR_ALLOWED_LEADING_RE = /^[a-z0-9\s"'`.:/_\\-]+$/i;
const TOOLCALL_REPAIR_ALLOWED_TRAILING_RE = /^[^\s{}[\]":,\\]{1,3}$/;
function shouldAttemptMalformedToolCallRepair(partialJson, delta) {
    if (/[}\]]/.test(delta)) {
        return true;
    }
    const trimmedDelta = delta.trim();
    return (trimmedDelta.length > 0 &&
        trimmedDelta.length <= MAX_TOOLCALL_REPAIR_TRAILING_CHARS &&
        /[}\]]/.test(partialJson));
}
function isAllowedToolCallRepairLeadingPrefix(prefix) {
    if (!prefix) {
        return true;
    }
    if (prefix.length > MAX_TOOLCALL_REPAIR_LEADING_CHARS) {
        return false;
    }
    if (!TOOLCALL_REPAIR_ALLOWED_LEADING_RE.test(prefix)) {
        return false;
    }
    return /^[.:'"`-]/.test(prefix) || /^(?:functions?|tools?)[._:/-]?/i.test(prefix);
}
function tryExtractUsableToolCallArguments(raw) {
    if (!raw.trim()) {
        return undefined;
    }
    try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? {
                args: parsed,
                kind: "preserved",
                leadingPrefix: "",
                trailingSuffix: "",
            }
            : undefined;
    }
    catch {
        const extracted = extractBalancedJsonPrefix(raw);
        if (!extracted) {
            return undefined;
        }
        const leadingPrefix = raw.slice(0, extracted.startIndex).trim();
        if (!isAllowedToolCallRepairLeadingPrefix(leadingPrefix)) {
            return undefined;
        }
        const suffix = raw.slice(extracted.startIndex + extracted.json.length).trim();
        if (leadingPrefix.length === 0 && suffix.length === 0) {
            return undefined;
        }
        if (suffix.length > MAX_TOOLCALL_REPAIR_TRAILING_CHARS ||
            (suffix.length > 0 && !TOOLCALL_REPAIR_ALLOWED_TRAILING_RE.test(suffix))) {
            return undefined;
        }
        try {
            const parsed = JSON.parse(extracted.json);
            return parsed && typeof parsed === "object" && !Array.isArray(parsed)
                ? {
                    args: parsed,
                    kind: "repaired",
                    leadingPrefix,
                    trailingSuffix: suffix,
                }
                : undefined;
        }
        catch {
            return undefined;
        }
    }
}
function repairToolCallArgumentsInMessage(message, contentIndex, repairedArgs) {
    if (!message || typeof message !== "object") {
        return;
    }
    const content = message.content;
    if (!Array.isArray(content)) {
        return;
    }
    const block = content[contentIndex];
    if (!block || typeof block !== "object") {
        return;
    }
    const typedBlock = block;
    if (!isToolCallBlockType(typedBlock.type)) {
        return;
    }
    typedBlock.arguments = repairedArgs;
}
function hasMeaningfulToolCallArgumentsInMessage(message, contentIndex) {
    if (!message || typeof message !== "object") {
        return false;
    }
    const content = message.content;
    if (!Array.isArray(content)) {
        return false;
    }
    const block = content[contentIndex];
    if (!block || typeof block !== "object") {
        return false;
    }
    const typedBlock = block;
    if (!isToolCallBlockType(typedBlock.type)) {
        return false;
    }
    return (typedBlock.arguments !== null &&
        typeof typedBlock.arguments === "object" &&
        !Array.isArray(typedBlock.arguments) &&
        Object.keys(typedBlock.arguments).length > 0);
}
function clearToolCallArgumentsInMessage(message, contentIndex) {
    if (!message || typeof message !== "object") {
        return;
    }
    const content = message.content;
    if (!Array.isArray(content)) {
        return;
    }
    const block = content[contentIndex];
    if (!block || typeof block !== "object") {
        return;
    }
    const typedBlock = block;
    if (!isToolCallBlockType(typedBlock.type)) {
        return;
    }
    typedBlock.arguments = {};
}
function repairMalformedToolCallArgumentsInMessage(message, repairedArgsByIndex) {
    if (!message || typeof message !== "object") {
        return;
    }
    const content = message.content;
    if (!Array.isArray(content)) {
        return;
    }
    for (const [index, repairedArgs] of repairedArgsByIndex.entries()) {
        repairToolCallArgumentsInMessage(message, index, repairedArgs);
    }
}
function wrapStreamRepairMalformedToolCallArguments(stream) {
    const partialJsonByIndex = new Map();
    const repairedArgsByIndex = new Map();
    const hadPreexistingArgsByIndex = new Set();
    const disabledIndices = new Set();
    const loggedRepairIndices = new Set();
    const originalResult = stream.result.bind(stream);
    stream.result = async () => {
        const message = await originalResult();
        repairMalformedToolCallArgumentsInMessage(message, repairedArgsByIndex);
        partialJsonByIndex.clear();
        repairedArgsByIndex.clear();
        hadPreexistingArgsByIndex.clear();
        disabledIndices.clear();
        loggedRepairIndices.clear();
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
                        if (typeof event.contentIndex === "number" &&
                            Number.isInteger(event.contentIndex) &&
                            event.type === "toolcall_delta" &&
                            typeof event.delta === "string") {
                            if (disabledIndices.has(event.contentIndex)) {
                                return result;
                            }
                            const nextPartialJson = (partialJsonByIndex.get(event.contentIndex) ?? "") + event.delta;
                            if (nextPartialJson.length > MAX_TOOLCALL_REPAIR_BUFFER_CHARS) {
                                partialJsonByIndex.delete(event.contentIndex);
                                repairedArgsByIndex.delete(event.contentIndex);
                                disabledIndices.add(event.contentIndex);
                                return result;
                            }
                            partialJsonByIndex.set(event.contentIndex, nextPartialJson);
                            const shouldReevaluateRepair = shouldAttemptMalformedToolCallRepair(nextPartialJson, event.delta) ||
                                repairedArgsByIndex.has(event.contentIndex);
                            if (shouldReevaluateRepair) {
                                const hadRepairState = repairedArgsByIndex.has(event.contentIndex);
                                const repair = tryExtractUsableToolCallArguments(nextPartialJson);
                                if (repair) {
                                    if (!hadRepairState &&
                                        (hasMeaningfulToolCallArgumentsInMessage(event.partial, event.contentIndex) ||
                                            hasMeaningfulToolCallArgumentsInMessage(event.message, event.contentIndex))) {
                                        hadPreexistingArgsByIndex.add(event.contentIndex);
                                    }
                                    repairedArgsByIndex.set(event.contentIndex, repair.args);
                                    repairToolCallArgumentsInMessage(event.partial, event.contentIndex, repair.args);
                                    repairToolCallArgumentsInMessage(event.message, event.contentIndex, repair.args);
                                    if (!loggedRepairIndices.has(event.contentIndex) && repair.kind === "repaired") {
                                        loggedRepairIndices.add(event.contentIndex);
                                        logger_js_1.log.warn(`repairing Kimi tool call arguments with ${repair.leadingPrefix.length} leading chars and ${repair.trailingSuffix.length} trailing chars`);
                                    }
                                }
                                else {
                                    repairedArgsByIndex.delete(event.contentIndex);
                                    // Keep args that were already present on the streamed message, but
                                    // clear repair-only state so stale repaired args do not get replayed.
                                    const hadPreexistingArgs = hadPreexistingArgsByIndex.has(event.contentIndex) ||
                                        (!hadRepairState &&
                                            (hasMeaningfulToolCallArgumentsInMessage(event.partial, event.contentIndex) ||
                                                hasMeaningfulToolCallArgumentsInMessage(event.message, event.contentIndex)));
                                    if (!hadPreexistingArgs) {
                                        clearToolCallArgumentsInMessage(event.partial, event.contentIndex);
                                        clearToolCallArgumentsInMessage(event.message, event.contentIndex);
                                    }
                                }
                            }
                        }
                        if (typeof event.contentIndex === "number" &&
                            Number.isInteger(event.contentIndex) &&
                            event.type === "toolcall_end") {
                            const repairedArgs = repairedArgsByIndex.get(event.contentIndex);
                            if (repairedArgs) {
                                if (event.toolCall && typeof event.toolCall === "object") {
                                    event.toolCall.arguments = repairedArgs;
                                }
                                repairToolCallArgumentsInMessage(event.partial, event.contentIndex, repairedArgs);
                                repairToolCallArgumentsInMessage(event.message, event.contentIndex, repairedArgs);
                            }
                            partialJsonByIndex.delete(event.contentIndex);
                            hadPreexistingArgsByIndex.delete(event.contentIndex);
                            disabledIndices.delete(event.contentIndex);
                            loggedRepairIndices.delete(event.contentIndex);
                        }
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
function wrapStreamFnRepairMalformedToolCallArguments(baseFn) {
    return (model, context, options) => {
        const maybeStream = baseFn(model, context, options);
        if (maybeStream && typeof maybeStream === "object" && "then" in maybeStream) {
            return Promise.resolve(maybeStream).then((stream) => wrapStreamRepairMalformedToolCallArguments(stream));
        }
        return wrapStreamRepairMalformedToolCallArguments(maybeStream);
    };
}
function shouldRepairMalformedAnthropicToolCallArguments(provider) {
    return (0, model_selection_js_1.normalizeProviderId)(provider ?? "") === "kimi";
}
function wrapStreamFnDecodeXaiToolCallArguments(baseFn) {
    return (0, provider_stream_shared_js_1.createHtmlEntityToolCallArgumentDecodingWrapper)(baseFn);
}
