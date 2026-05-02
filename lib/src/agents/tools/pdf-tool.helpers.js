"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePdfInputs = resolvePdfInputs;
exports.providerSupportsNativePdf = providerSupportsNativePdf;
exports.parsePageRange = parsePageRange;
exports.coercePdfAssistantText = coercePdfAssistantText;
exports.coercePdfModelConfig = coercePdfModelConfig;
exports.resolvePdfToolMaxTokens = resolvePdfToolMaxTokens;
const model_input_js_1 = require("../../config/model-input.js");
const bundled_defaults_js_1 = require("../../media-understanding/bundled-defaults.js");
const pi_embedded_utils_js_1 = require("../pi-embedded-utils.js");
function resolvePdfInputs(record) {
    const pdfCandidates = [];
    if (typeof record.pdf === "string") {
        pdfCandidates.push(record.pdf);
    }
    if (Array.isArray(record.pdfs)) {
        pdfCandidates.push(...record.pdfs.filter((v) => typeof v === "string"));
    }
    const seenPdfs = new Set();
    const pdfInputs = [];
    for (const candidate of pdfCandidates) {
        const trimmed = candidate.trim();
        if (!trimmed || seenPdfs.has(trimmed)) {
            continue;
        }
        seenPdfs.add(trimmed);
        pdfInputs.push(trimmed);
    }
    if (pdfInputs.length === 0) {
        throw new Error("pdf required: provide a path or URL to a PDF document");
    }
    return pdfInputs;
}
/**
 * Check whether a provider supports native PDF document input.
 */
function providerSupportsNativePdf(provider) {
    return (0, bundled_defaults_js_1.bundledProviderSupportsNativePdfDocument)(provider);
}
/**
 * Parse a page range string (e.g. "1-5", "3", "1-3,7-9") into an array of 1-based page numbers.
 */
function parsePageRange(range, maxPages) {
    const pages = new Set();
    const parts = range.split(",").map((p) => p.trim());
    for (const part of parts) {
        if (!part) {
            continue;
        }
        const dashMatch = /^(\d+)\s*-\s*(\d+)$/.exec(part);
        if (dashMatch) {
            const start = Number(dashMatch[1]);
            const end = Number(dashMatch[2]);
            if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < start) {
                throw new Error(`Invalid page range: "${part}"`);
            }
            for (let i = start; i <= Math.min(end, maxPages); i++) {
                pages.add(i);
            }
        }
        else {
            const num = Number(part);
            if (!Number.isFinite(num) || num < 1) {
                throw new Error(`Invalid page number: "${part}"`);
            }
            if (num <= maxPages) {
                pages.add(num);
            }
        }
    }
    return Array.from(pages).toSorted((a, b) => a - b);
}
function coercePdfAssistantText(params) {
    const label = `${params.provider}/${params.model}`;
    const errorMessage = params.message.errorMessage?.trim();
    const fail = (message) => {
        throw new Error(message ? `PDF model failed (${label}): ${message}` : `PDF model failed (${label})`);
    };
    if (params.message.stopReason === "error" || params.message.stopReason === "aborted") {
        fail(errorMessage);
    }
    if (errorMessage) {
        fail(errorMessage);
    }
    const text = (0, pi_embedded_utils_js_1.extractAssistantText)(params.message);
    const trimmed = text.trim();
    if (trimmed) {
        return trimmed;
    }
    throw new Error(`PDF model returned no text (${label}).`);
}
function coercePdfModelConfig(cfg) {
    const primary = (0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg?.agents?.defaults?.pdfModel);
    const fallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(cfg?.agents?.defaults?.pdfModel);
    const modelConfig = {};
    if (primary?.trim()) {
        modelConfig.primary = primary.trim();
    }
    if (fallbacks.length > 0) {
        modelConfig.fallbacks = fallbacks;
    }
    return modelConfig;
}
function resolvePdfToolMaxTokens(modelMaxTokens, requestedMaxTokens = 4096) {
    if (typeof modelMaxTokens !== "number" ||
        !Number.isFinite(modelMaxTokens) ||
        modelMaxTokens <= 0) {
        return requestedMaxTokens;
    }
    return Math.min(requestedMaxTokens, modelMaxTokens);
}
