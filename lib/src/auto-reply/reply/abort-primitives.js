"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isAbortTrigger = isAbortTrigger;
exports.isAbortRequestText = isAbortRequestText;
exports.getAbortMemory = getAbortMemory;
exports.setAbortMemory = setAbortMemory;
exports.getAbortMemorySizeForTest = getAbortMemorySizeForTest;
exports.resetAbortMemoryForTest = resetAbortMemoryForTest;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const commands_registry_normalize_js_1 = require("../commands-registry-normalize.js");
const ABORT_TRIGGERS = new Set([
    "stop",
    "esc",
    "abort",
    "wait",
    "exit",
    "interrupt",
    "detente",
    "deten",
    "detén",
    "arrete",
    "arrête",
    "停止",
    "やめて",
    "止めて",
    "रुको",
    "توقف",
    "стоп",
    "остановись",
    "останови",
    "остановить",
    "прекрати",
    "halt",
    "anhalten",
    "aufhören",
    "hoer auf",
    "stopp",
    "pare",
    "stop openclaw",
    "openclaw stop",
    "stop action",
    "stop current action",
    "stop run",
    "stop current run",
    "stop agent",
    "stop the agent",
    "stop don't do anything",
    "stop dont do anything",
    "stop do not do anything",
    "stop doing anything",
    "do not do that",
    "please stop",
    "stop please",
]);
const ABORT_MEMORY = new Map();
const ABORT_MEMORY_MAX = 2000;
const TRAILING_ABORT_PUNCTUATION_RE = /[.!?…,，。;；:：'"’”)\]}]+$/u;
function normalizeAbortTriggerText(text) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(text)
        .replace(/[’`]/g, "'")
        .replace(/\s+/g, " ")
        .replace(TRAILING_ABORT_PUNCTUATION_RE, "")
        .trim();
}
function isAbortTrigger(text) {
    if (!text) {
        return false;
    }
    const normalized = normalizeAbortTriggerText(text);
    return ABORT_TRIGGERS.has(normalized);
}
function isAbortRequestText(text, options) {
    if (!text) {
        return false;
    }
    const normalized = (0, commands_registry_normalize_js_1.normalizeCommandBody)(text, options).trim();
    if (!normalized) {
        return false;
    }
    const normalizedLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalized);
    return (normalizedLower === "/stop" ||
        normalizeAbortTriggerText(normalizedLower) === "/stop" ||
        isAbortTrigger(normalizedLower));
}
function getAbortMemory(key) {
    const normalized = key.trim();
    if (!normalized) {
        return undefined;
    }
    return ABORT_MEMORY.get(normalized);
}
function pruneAbortMemory() {
    if (ABORT_MEMORY.size <= ABORT_MEMORY_MAX) {
        return;
    }
    const excess = ABORT_MEMORY.size - ABORT_MEMORY_MAX;
    let removed = 0;
    for (const entryKey of ABORT_MEMORY.keys()) {
        ABORT_MEMORY.delete(entryKey);
        removed += 1;
        if (removed >= excess) {
            break;
        }
    }
}
function setAbortMemory(key, value) {
    const normalized = key.trim();
    if (!normalized) {
        return;
    }
    if (!value) {
        ABORT_MEMORY.delete(normalized);
        return;
    }
    if (ABORT_MEMORY.has(normalized)) {
        ABORT_MEMORY.delete(normalized);
    }
    ABORT_MEMORY.set(normalized, true);
    pruneAbortMemory();
}
function getAbortMemorySizeForTest() {
    return ABORT_MEMORY.size;
}
function resetAbortMemoryForTest() {
    ABORT_MEMORY.clear();
}
