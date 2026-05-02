"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_MEMORY_MULTIMODAL_MAX_FILE_BYTES = exports.MEMORY_MULTIMODAL_MODALITIES = void 0;
exports.normalizeMemoryMultimodalModalities = normalizeMemoryMultimodalModalities;
exports.normalizeMemoryMultimodalSettings = normalizeMemoryMultimodalSettings;
exports.isMemoryMultimodalEnabled = isMemoryMultimodalEnabled;
exports.getMemoryMultimodalExtensions = getMemoryMultimodalExtensions;
exports.buildMemoryMultimodalLabel = buildMemoryMultimodalLabel;
exports.buildCaseInsensitiveExtensionGlob = buildCaseInsensitiveExtensionGlob;
exports.classifyMemoryMultimodalPath = classifyMemoryMultimodalPath;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const MEMORY_MULTIMODAL_SPECS = {
    image: {
        labelPrefix: "Image file",
        extensions: [".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif"],
    },
    audio: {
        labelPrefix: "Audio file",
        extensions: [".mp3", ".wav", ".ogg", ".opus", ".m4a", ".aac", ".flac"],
    },
};
exports.MEMORY_MULTIMODAL_MODALITIES = Object.keys(MEMORY_MULTIMODAL_SPECS);
exports.DEFAULT_MEMORY_MULTIMODAL_MAX_FILE_BYTES = 10 * 1024 * 1024;
function normalizeMemoryMultimodalModalities(raw) {
    if (raw === undefined || raw.includes("all")) {
        return [...exports.MEMORY_MULTIMODAL_MODALITIES];
    }
    const normalized = new Set();
    for (const value of raw) {
        if (value === "image" || value === "audio") {
            normalized.add(value);
        }
    }
    return Array.from(normalized);
}
function normalizeMemoryMultimodalSettings(raw) {
    const enabled = raw.enabled === true;
    const maxFileBytes = typeof raw.maxFileBytes === "number" && Number.isFinite(raw.maxFileBytes)
        ? Math.max(1, Math.floor(raw.maxFileBytes))
        : exports.DEFAULT_MEMORY_MULTIMODAL_MAX_FILE_BYTES;
    return {
        enabled,
        modalities: enabled ? normalizeMemoryMultimodalModalities(raw.modalities) : [],
        maxFileBytes,
    };
}
function isMemoryMultimodalEnabled(settings) {
    return settings.enabled && settings.modalities.length > 0;
}
function getMemoryMultimodalExtensions(modality) {
    return MEMORY_MULTIMODAL_SPECS[modality].extensions;
}
function buildMemoryMultimodalLabel(modality, normalizedPath) {
    return `${MEMORY_MULTIMODAL_SPECS[modality].labelPrefix}: ${normalizedPath}`;
}
function buildCaseInsensitiveExtensionGlob(extension) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(extension).replace(/^\./, "");
    if (!normalized) {
        return "*";
    }
    const parts = Array.from(normalized, (char) => {
        const lower = (0, string_coerce_js_1.lowercasePreservingWhitespace)(char);
        return `[${lower}${char.toUpperCase()}]`;
    });
    return `*.${parts.join("")}`;
}
function classifyMemoryMultimodalPath(filePath, settings) {
    if (!isMemoryMultimodalEnabled(settings)) {
        return null;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(filePath);
    for (const modality of settings.modalities) {
        for (const extension of getMemoryMultimodalExtensions(modality)) {
            if (lower.endsWith(extension)) {
                return modality;
            }
        }
    }
    return null;
}
