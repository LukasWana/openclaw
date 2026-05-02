"use strict";
var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var _EmbeddedBlockChunker_instances, _EmbeddedBlockChunker_buffer, _EmbeddedBlockChunker_chunking, _EmbeddedBlockChunker_emitBreakResult, _EmbeddedBlockChunker_pickSoftBreakIndex, _EmbeddedBlockChunker_pickBreakIndex;
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmbeddedBlockChunker = void 0;
const fences_js_1 = require("../markdown/fences.js");
function findSafeSentenceBreakIndex(text, fenceSpans, minChars, offset = 0) {
    const matches = text.matchAll(/[.!?](?=\s|$)/g);
    let sentenceIdx = -1;
    for (const match of matches) {
        const at = match.index ?? -1;
        if (at < minChars) {
            continue;
        }
        const candidate = at + 1;
        if ((0, fences_js_1.isSafeFenceBreak)(fenceSpans, offset + candidate)) {
            sentenceIdx = candidate;
        }
    }
    return sentenceIdx >= minChars ? sentenceIdx : -1;
}
function findSafeParagraphBreakIndex(params) {
    const { text, fenceSpans, minChars, reverse, offset = 0 } = params;
    let paragraphIdx = reverse ? text.lastIndexOf("\n\n") : text.indexOf("\n\n");
    while (reverse ? paragraphIdx >= minChars : paragraphIdx !== -1) {
        const candidates = [paragraphIdx, paragraphIdx + 1];
        for (const candidate of candidates) {
            if (candidate < minChars) {
                continue;
            }
            if (candidate < 0 || candidate >= text.length) {
                continue;
            }
            if ((0, fences_js_1.isSafeFenceBreak)(fenceSpans, offset + candidate)) {
                return candidate;
            }
        }
        paragraphIdx = reverse
            ? text.lastIndexOf("\n\n", paragraphIdx - 1)
            : text.indexOf("\n\n", paragraphIdx + 2);
    }
    return -1;
}
function findSafeNewlineBreakIndex(params) {
    const { text, fenceSpans, minChars, reverse, offset = 0 } = params;
    let newlineIdx = reverse ? text.lastIndexOf("\n") : text.indexOf("\n");
    while (reverse ? newlineIdx >= minChars : newlineIdx !== -1) {
        if (newlineIdx >= minChars && (0, fences_js_1.isSafeFenceBreak)(fenceSpans, offset + newlineIdx)) {
            return newlineIdx;
        }
        newlineIdx = reverse
            ? text.lastIndexOf("\n", newlineIdx - 1)
            : text.indexOf("\n", newlineIdx + 1);
    }
    return -1;
}
function findFenceCloseLineStart(buffer, fence, offset = 0) {
    const relativeFenceEnd = Math.min(buffer.length, Math.max(0, fence.end - offset));
    if (relativeFenceEnd <= 0) {
        return -1;
    }
    const lastNewline = buffer.lastIndexOf("\n", relativeFenceEnd - 1);
    return lastNewline >= 0 ? lastNewline + 1 : -1;
}
class EmbeddedBlockChunker {
    constructor(chunking) {
        _EmbeddedBlockChunker_instances.add(this);
        _EmbeddedBlockChunker_buffer.set(this, "");
        _EmbeddedBlockChunker_chunking.set(this, void 0);
        __classPrivateFieldSet(this, _EmbeddedBlockChunker_chunking, chunking, "f");
    }
    append(text) {
        if (!text) {
            return;
        }
        __classPrivateFieldSet(this, _EmbeddedBlockChunker_buffer, __classPrivateFieldGet(this, _EmbeddedBlockChunker_buffer, "f") + text, "f");
    }
    reset() {
        __classPrivateFieldSet(this, _EmbeddedBlockChunker_buffer, "", "f");
    }
    get bufferedText() {
        return __classPrivateFieldGet(this, _EmbeddedBlockChunker_buffer, "f");
    }
    hasBuffered() {
        return __classPrivateFieldGet(this, _EmbeddedBlockChunker_buffer, "f").length > 0;
    }
    drain(params) {
        // KNOWN: We cannot split inside fenced code blocks (Markdown breaks + UI glitches).
        // When forced (maxChars), we close + reopen the fence to keep Markdown valid.
        const { force, emit } = params;
        const minChars = Math.max(1, Math.floor(__classPrivateFieldGet(this, _EmbeddedBlockChunker_chunking, "f").minChars));
        const maxChars = Math.max(minChars, Math.floor(__classPrivateFieldGet(this, _EmbeddedBlockChunker_chunking, "f").maxChars));
        if (__classPrivateFieldGet(this, _EmbeddedBlockChunker_buffer, "f").length < minChars && !force) {
            return;
        }
        if (force && __classPrivateFieldGet(this, _EmbeddedBlockChunker_buffer, "f").length <= maxChars) {
            if (__classPrivateFieldGet(this, _EmbeddedBlockChunker_buffer, "f").trim().length > 0) {
                emit(__classPrivateFieldGet(this, _EmbeddedBlockChunker_buffer, "f"));
            }
            __classPrivateFieldSet(this, _EmbeddedBlockChunker_buffer, "", "f");
            return;
        }
        const source = __classPrivateFieldGet(this, _EmbeddedBlockChunker_buffer, "f");
        const fenceSpans = (0, fences_js_1.parseFenceSpans)(source);
        let start = 0;
        let reopenFence;
        while (start < source.length) {
            const reopenPrefix = reopenFence ? `${reopenFence.openLine}\n` : "";
            const remainingLength = reopenPrefix.length + (source.length - start);
            if (!force && remainingLength < minChars) {
                break;
            }
            if (__classPrivateFieldGet(this, _EmbeddedBlockChunker_chunking, "f").flushOnParagraph && !force) {
                const paragraphBreak = findNextParagraphBreak(source, fenceSpans, start, minChars);
                const paragraphLimit = Math.max(1, maxChars - reopenPrefix.length);
                if (paragraphBreak && paragraphBreak.index - start <= paragraphLimit) {
                    const chunk = `${reopenPrefix}${source.slice(start, paragraphBreak.index)}`;
                    if (chunk.trim().length > 0) {
                        emit(chunk);
                    }
                    start = skipLeadingNewlines(source, paragraphBreak.index + paragraphBreak.length);
                    reopenFence = undefined;
                    continue;
                }
                if (remainingLength < maxChars) {
                    break;
                }
            }
            const view = source.slice(start);
            const breakResult = force && remainingLength <= maxChars
                ? __classPrivateFieldGet(this, _EmbeddedBlockChunker_instances, "m", _EmbeddedBlockChunker_pickSoftBreakIndex).call(this, view, fenceSpans, 1, start)
                : __classPrivateFieldGet(this, _EmbeddedBlockChunker_instances, "m", _EmbeddedBlockChunker_pickBreakIndex).call(this, view, fenceSpans, force ? 1 : undefined, start);
            if (breakResult.index <= 0) {
                if (force) {
                    emit(`${reopenPrefix}${source.slice(start)}`);
                    start = source.length;
                    reopenFence = undefined;
                }
                break;
            }
            const consumed = __classPrivateFieldGet(this, _EmbeddedBlockChunker_instances, "m", _EmbeddedBlockChunker_emitBreakResult).call(this, {
                breakResult,
                emit,
                reopenPrefix,
                source,
                start,
            });
            if (consumed === null) {
                continue;
            }
            start = consumed.start;
            reopenFence = consumed.reopenFence;
            const nextLength = (reopenFence ? `${reopenFence.openLine}\n`.length : 0) + (source.length - start);
            if (nextLength < minChars && !force) {
                break;
            }
            if (nextLength < maxChars && !force && !__classPrivateFieldGet(this, _EmbeddedBlockChunker_chunking, "f").flushOnParagraph) {
                break;
            }
        }
        __classPrivateFieldSet(this, _EmbeddedBlockChunker_buffer, reopenFence
            ? `${reopenFence.openLine}\n${source.slice(start)}`
            : stripLeadingNewlines(source.slice(start)), "f");
    }
}
exports.EmbeddedBlockChunker = EmbeddedBlockChunker;
_EmbeddedBlockChunker_buffer = new WeakMap(), _EmbeddedBlockChunker_chunking = new WeakMap(), _EmbeddedBlockChunker_instances = new WeakSet(), _EmbeddedBlockChunker_emitBreakResult = function _EmbeddedBlockChunker_emitBreakResult(params) {
    const { breakResult, emit, reopenPrefix, source, start } = params;
    const breakIdx = breakResult.index;
    if (breakIdx <= 0) {
        return null;
    }
    const absoluteBreakIdx = start + breakIdx;
    let rawChunk = `${reopenPrefix}${source.slice(start, absoluteBreakIdx)}`;
    if (rawChunk.trim().length === 0) {
        return { start: skipLeadingNewlines(source, absoluteBreakIdx), reopenFence: undefined };
    }
    const fenceSplit = breakResult.fenceSplit;
    if (fenceSplit) {
        const closeFence = rawChunk.endsWith("\n")
            ? `${fenceSplit.closeFenceLine}\n`
            : `\n${fenceSplit.closeFenceLine}\n`;
        rawChunk = `${rawChunk}${closeFence}`;
    }
    emit(rawChunk);
    if (fenceSplit) {
        return { start: absoluteBreakIdx, reopenFence: fenceSplit.fence };
    }
    const nextStart = absoluteBreakIdx < source.length && /\s/.test(source[absoluteBreakIdx])
        ? absoluteBreakIdx + 1
        : absoluteBreakIdx;
    return { start: skipLeadingNewlines(source, nextStart), reopenFence: undefined };
}, _EmbeddedBlockChunker_pickSoftBreakIndex = function _EmbeddedBlockChunker_pickSoftBreakIndex(buffer, fenceSpans, minCharsOverride, offset = 0) {
    const minChars = Math.max(1, Math.floor(minCharsOverride ?? __classPrivateFieldGet(this, _EmbeddedBlockChunker_chunking, "f").minChars));
    if (buffer.length < minChars) {
        return { index: -1 };
    }
    const preference = __classPrivateFieldGet(this, _EmbeddedBlockChunker_chunking, "f").breakPreference ?? "paragraph";
    if (preference === "paragraph") {
        const paragraphIdx = findSafeParagraphBreakIndex({
            text: buffer,
            fenceSpans,
            minChars,
            reverse: false,
            offset,
        });
        if (paragraphIdx !== -1) {
            return { index: paragraphIdx };
        }
    }
    if (preference === "paragraph" || preference === "newline") {
        const newlineIdx = findSafeNewlineBreakIndex({
            text: buffer,
            fenceSpans,
            minChars,
            reverse: false,
            offset,
        });
        if (newlineIdx !== -1) {
            return { index: newlineIdx };
        }
    }
    if (preference !== "newline") {
        const sentenceIdx = findSafeSentenceBreakIndex(buffer, fenceSpans, minChars, offset);
        if (sentenceIdx !== -1) {
            return { index: sentenceIdx };
        }
    }
    return { index: -1 };
}, _EmbeddedBlockChunker_pickBreakIndex = function _EmbeddedBlockChunker_pickBreakIndex(buffer, fenceSpans, minCharsOverride, offset = 0) {
    const minChars = Math.max(1, Math.floor(minCharsOverride ?? __classPrivateFieldGet(this, _EmbeddedBlockChunker_chunking, "f").minChars));
    const maxChars = Math.max(minChars, Math.floor(__classPrivateFieldGet(this, _EmbeddedBlockChunker_chunking, "f").maxChars));
    if (buffer.length < minChars) {
        return { index: -1 };
    }
    const window = buffer.slice(0, Math.min(maxChars, buffer.length));
    const preference = __classPrivateFieldGet(this, _EmbeddedBlockChunker_chunking, "f").breakPreference ?? "paragraph";
    if (preference === "paragraph") {
        const paragraphIdx = findSafeParagraphBreakIndex({
            text: window,
            fenceSpans,
            minChars,
            reverse: true,
            offset,
        });
        if (paragraphIdx !== -1) {
            return { index: paragraphIdx };
        }
    }
    if (preference === "paragraph" || preference === "newline") {
        const newlineIdx = findSafeNewlineBreakIndex({
            text: window,
            fenceSpans,
            minChars,
            reverse: true,
            offset,
        });
        if (newlineIdx !== -1) {
            return { index: newlineIdx };
        }
    }
    if (preference !== "newline") {
        const sentenceIdx = findSafeSentenceBreakIndex(window, fenceSpans, minChars, offset);
        if (sentenceIdx !== -1) {
            return { index: sentenceIdx };
        }
    }
    if (preference === "newline" && buffer.length < maxChars) {
        return { index: -1 };
    }
    for (let i = window.length - 1; i >= minChars; i--) {
        if (/\s/.test(window[i]) && (0, fences_js_1.isSafeFenceBreak)(fenceSpans, offset + i)) {
            return { index: i };
        }
    }
    if (buffer.length >= maxChars) {
        if ((0, fences_js_1.isSafeFenceBreak)(fenceSpans, offset + maxChars)) {
            return { index: maxChars };
        }
        const fence = (0, fences_js_1.findFenceSpanAt)(fenceSpans, offset + maxChars);
        if (fence) {
            const closeFenceStart = findFenceCloseLineStart(buffer, fence, offset);
            if (closeFenceStart >= minChars && closeFenceStart < maxChars) {
                return {
                    index: closeFenceStart,
                    fenceSplit: {
                        closeFenceLine: `${fence.indent}${fence.marker}`,
                        reopenFenceLine: fence.openLine,
                        fence,
                    },
                };
            }
            return {
                index: maxChars,
                fenceSplit: {
                    closeFenceLine: `${fence.indent}${fence.marker}`,
                    reopenFenceLine: fence.openLine,
                    fence,
                },
            };
        }
        return { index: maxChars };
    }
    return { index: -1 };
};
function skipLeadingNewlines(value, start = 0) {
    let i = start;
    while (i < value.length && value[i] === "\n") {
        i++;
    }
    return i;
}
function stripLeadingNewlines(value) {
    const start = skipLeadingNewlines(value);
    return start > 0 ? value.slice(start) : value;
}
function findNextParagraphBreak(buffer, fenceSpans, startIndex = 0, minCharsFromStart = 1) {
    if (startIndex < 0) {
        return null;
    }
    const re = /\n[\t ]*\n+/g;
    re.lastIndex = startIndex;
    let match;
    while ((match = re.exec(buffer)) !== null) {
        const index = match.index ?? -1;
        if (index < 0) {
            continue;
        }
        if (index - startIndex < minCharsFromStart) {
            continue;
        }
        if (!(0, fences_js_1.isSafeFenceBreak)(fenceSpans, index)) {
            continue;
        }
        return { index, length: match[0].length };
    }
    return null;
}
