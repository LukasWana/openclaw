"use strict";
/**
 * Direct SDK/HTTP calls for providers that support native PDF document input.
 * This bypasses pi-ai's content type system which does not have a "document" type.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.anthropicAnalyzePdf = anthropicAnalyzePdf;
exports.geminiAnalyzePdf = geminiAnalyzePdf;
const provider_runtime_js_1 = require("../../plugins/provider-runtime.js");
const utils_js_1 = require("../../utils.js");
const normalize_secret_input_js_1 = require("../../utils/normalize-secret-input.js");
async function anthropicAnalyzePdf(params) {
    const apiKey = (0, normalize_secret_input_js_1.normalizeSecretInput)(params.apiKey);
    if (!apiKey) {
        throw new Error("Anthropic PDF: apiKey required");
    }
    const content = [];
    for (const pdf of params.pdfs) {
        content.push({
            type: "document",
            source: {
                type: "base64",
                media_type: "application/pdf",
                data: pdf.base64,
            },
        });
    }
    content.push({ type: "text", text: params.prompt });
    const baseUrl = (params.baseUrl ?? "https://api.anthropic.com").replace(/\/+$/, "");
    const res = await fetch(`${baseUrl}/v1/messages`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
            "anthropic-beta": "pdfs-2024-09-25",
        },
        body: JSON.stringify({
            model: params.modelId,
            max_tokens: params.maxTokens ?? 4096,
            messages: [{ role: "user", content }],
        }),
    });
    if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Anthropic PDF request failed (${res.status} ${res.statusText})${body ? `: ${body.slice(0, 400)}` : ""}`);
    }
    const json = (await res.json().catch(() => null));
    if (!(0, utils_js_1.isRecord)(json)) {
        throw new Error("Anthropic PDF response was not JSON.");
    }
    const responseContent = json.content;
    if (!Array.isArray(responseContent)) {
        throw new Error("Anthropic PDF response missing content array.");
    }
    const text = responseContent
        .filter((block) => block.type === "text" && typeof block.text === "string")
        .map((block) => block.text)
        .join("");
    if (!text.trim()) {
        throw new Error("Anthropic PDF returned no text.");
    }
    return text.trim();
}
async function geminiAnalyzePdf(params) {
    const apiKey = (0, normalize_secret_input_js_1.normalizeSecretInput)(params.apiKey);
    if (!apiKey) {
        throw new Error("Gemini PDF: apiKey required");
    }
    const parts = [];
    for (const pdf of params.pdfs) {
        parts.push({
            inline_data: {
                mime_type: "application/pdf",
                data: pdf.base64,
            },
        });
    }
    parts.push({ text: params.prompt });
    const transport = (0, provider_runtime_js_1.normalizeProviderTransportWithPlugin)({
        provider: "google",
        context: {
            provider: "google",
            api: "google-generative-ai",
            baseUrl: params.baseUrl,
        },
    }) ?? { baseUrl: params.baseUrl };
    const baseUrl = (transport.baseUrl ?? "https://generativelanguage.googleapis.com/v1beta").replace(/\/v1beta$/i, "");
    const url = `${baseUrl}/v1beta/models/${encodeURIComponent(params.modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            contents: [{ role: "user", parts }],
        }),
    });
    if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Gemini PDF request failed (${res.status} ${res.statusText})${body ? `: ${body.slice(0, 400)}` : ""}`);
    }
    const json = (await res.json().catch(() => null));
    if (!(0, utils_js_1.isRecord)(json)) {
        throw new Error("Gemini PDF response was not JSON.");
    }
    const candidates = json.candidates;
    if (!Array.isArray(candidates) || candidates.length === 0) {
        throw new Error("Gemini PDF returned no candidates.");
    }
    const textParts = candidates[0].content?.parts?.filter((p) => typeof p.text === "string") ?? [];
    const text = textParts.map((p) => p.text).join("");
    if (!text.trim()) {
        throw new Error("Gemini PDF returned no text.");
    }
    return text.trim();
}
