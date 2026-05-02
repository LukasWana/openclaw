"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePdfModelConfigForTool = exports.PdfToolSchema = void 0;
exports.createPdfTool = createPdfTool;
const pi_ai_1 = require("@mariozechner/pi-ai");
const typebox_1 = require("@sinclair/typebox");
const pdf_extract_js_1 = require("../../media/pdf-extract.js");
const web_media_js_1 = require("../../media/web-media.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const media_tool_shared_js_1 = require("./media-tool-shared.js");
const pdf_native_providers_js_1 = require("./pdf-native-providers.js");
const pdf_tool_helpers_js_1 = require("./pdf-tool.helpers.js");
const pdf_tool_model_config_js_1 = require("./pdf-tool.model-config.js");
const tool_runtime_helpers_js_1 = require("./tool-runtime.helpers.js");
const DEFAULT_PROMPT = "Analyze this PDF document.";
const DEFAULT_MAX_PDFS = 10;
const DEFAULT_MAX_BYTES_MB = 10;
const DEFAULT_MAX_PAGES = 20;
const PDF_MIN_TEXT_CHARS = 200;
const PDF_MAX_PIXELS = 4000000;
exports.PdfToolSchema = typebox_1.Type.Object({
    prompt: typebox_1.Type.Optional(typebox_1.Type.String()),
    pdf: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Single PDF path or URL." })),
    pdfs: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String(), {
        description: "Multiple PDF paths or URLs (up to 10).",
    })),
    pages: typebox_1.Type.Optional(typebox_1.Type.String({
        description: 'Page range to process, e.g. "1-5", "1,3,5-7". Defaults to all pages.',
    })),
    model: typebox_1.Type.Optional(typebox_1.Type.String()),
    maxBytesMb: typebox_1.Type.Optional(typebox_1.Type.Number()),
});
// ---------------------------------------------------------------------------
// Model resolution (mirrors image tool pattern)
// ---------------------------------------------------------------------------
var pdf_tool_model_config_js_2 = require("./pdf-tool.model-config.js");
Object.defineProperty(exports, "resolvePdfModelConfigForTool", { enumerable: true, get: function () { return pdf_tool_model_config_js_2.resolvePdfModelConfigForTool; } });
// ---------------------------------------------------------------------------
// Build context for extraction fallback path
// ---------------------------------------------------------------------------
function buildPdfExtractionContext(prompt, extractions) {
    const content = [];
    // Add extracted text and images
    for (let i = 0; i < extractions.length; i++) {
        const extraction = extractions[i];
        if (extraction.text.trim()) {
            const label = extractions.length > 1 ? `[PDF ${i + 1} text]\n` : "[PDF text]\n";
            content.push({ type: "text", text: label + extraction.text });
        }
        for (const img of extraction.images) {
            content.push({ type: "image", data: img.data, mimeType: img.mimeType });
        }
    }
    // Add the user prompt
    content.push({ type: "text", text: prompt });
    return {
        messages: [{ role: "user", content, timestamp: Date.now() }],
    };
}
async function runPdfPrompt(params) {
    const effectiveCfg = (0, media_tool_shared_js_1.applyImageModelConfigDefaults)(params.cfg, params.pdfModelConfig);
    await (0, tool_runtime_helpers_js_1.ensureOpenClawModelsJson)(effectiveCfg, params.agentDir);
    const authStorage = (0, tool_runtime_helpers_js_1.discoverAuthStorage)(params.agentDir);
    const modelRegistry = (0, tool_runtime_helpers_js_1.discoverModels)(authStorage, params.agentDir);
    let extractionCache = null;
    const getExtractions = async () => {
        if (!extractionCache) {
            extractionCache = await params.getExtractions();
        }
        return extractionCache;
    };
    const result = await (0, tool_runtime_helpers_js_1.runWithImageModelFallback)({
        cfg: effectiveCfg,
        modelOverride: params.modelOverride,
        run: async (provider, modelId) => {
            const model = (0, media_tool_shared_js_1.resolveModelFromRegistry)({ modelRegistry, provider, modelId });
            const apiKey = await (0, media_tool_shared_js_1.resolveModelRuntimeApiKey)({
                model,
                cfg: effectiveCfg,
                agentDir: params.agentDir,
                authStorage,
            });
            if ((0, pdf_tool_helpers_js_1.providerSupportsNativePdf)(provider)) {
                if (params.pageNumbers && params.pageNumbers.length > 0) {
                    throw new Error(`pages is not supported with native PDF providers (${provider}/${modelId}). Remove pages, or use a non-native model for page filtering.`);
                }
                const pdfs = params.pdfBuffers.map((p) => ({
                    base64: p.base64,
                    filename: p.filename,
                }));
                if (provider === "anthropic") {
                    const text = await (0, pdf_native_providers_js_1.anthropicAnalyzePdf)({
                        apiKey,
                        modelId,
                        prompt: params.prompt,
                        pdfs,
                        maxTokens: (0, pdf_tool_helpers_js_1.resolvePdfToolMaxTokens)(model.maxTokens),
                        baseUrl: model.baseUrl,
                    });
                    return { text, provider, model: modelId, native: true };
                }
                if (provider === "google") {
                    const text = await (0, pdf_native_providers_js_1.geminiAnalyzePdf)({
                        apiKey,
                        modelId,
                        prompt: params.prompt,
                        pdfs,
                        baseUrl: model.baseUrl,
                    });
                    return { text, provider, model: modelId, native: true };
                }
            }
            const extractions = await getExtractions();
            const hasImages = extractions.some((e) => e.images.length > 0);
            if (hasImages && !model.input?.includes("image")) {
                const hasText = extractions.some((e) => e.text.trim().length > 0);
                if (!hasText) {
                    throw new Error(`Model ${provider}/${modelId} does not support images and PDF has no extractable text.`);
                }
                const textOnlyExtractions = extractions.map((e) => ({
                    text: e.text,
                    images: [],
                }));
                const context = buildPdfExtractionContext(params.prompt, textOnlyExtractions);
                const message = await (0, pi_ai_1.complete)(model, context, {
                    apiKey,
                    maxTokens: (0, pdf_tool_helpers_js_1.resolvePdfToolMaxTokens)(model.maxTokens),
                });
                const text = (0, pdf_tool_helpers_js_1.coercePdfAssistantText)({ message, provider, model: modelId });
                return { text, provider, model: modelId, native: false };
            }
            const context = buildPdfExtractionContext(params.prompt, extractions);
            const message = await (0, pi_ai_1.complete)(model, context, {
                apiKey,
                maxTokens: (0, pdf_tool_helpers_js_1.resolvePdfToolMaxTokens)(model.maxTokens),
            });
            const text = (0, pdf_tool_helpers_js_1.coercePdfAssistantText)({ message, provider, model: modelId });
            return { text, provider, model: modelId, native: false };
        },
    });
    return {
        text: result.result.text,
        provider: result.result.provider,
        model: result.result.model,
        native: result.result.native,
        attempts: result.attempts.map((a) => ({
            provider: a.provider,
            model: a.model,
            error: a.error,
        })),
    };
}
// ---------------------------------------------------------------------------
// PDF tool factory
// ---------------------------------------------------------------------------
function createPdfTool(options) {
    const agentDir = options?.agentDir?.trim();
    if (!agentDir) {
        const explicit = (0, pdf_tool_helpers_js_1.coercePdfModelConfig)(options?.config);
        if (explicit.primary?.trim() || (explicit.fallbacks?.length ?? 0) > 0) {
            throw new Error("createPdfTool requires agentDir when enabled");
        }
        return null;
    }
    const pdfModelConfig = (0, pdf_tool_model_config_js_1.resolvePdfModelConfigForTool)({ cfg: options?.config, agentDir });
    if (!pdfModelConfig) {
        return null;
    }
    const maxBytesMbDefault = options?.config?.agents?.defaults?.pdfMaxBytesMb;
    const maxPagesDefault = options?.config?.agents?.defaults
        ?.pdfMaxPages;
    const configuredMaxBytesMb = typeof maxBytesMbDefault === "number" && Number.isFinite(maxBytesMbDefault)
        ? maxBytesMbDefault
        : DEFAULT_MAX_BYTES_MB;
    const configuredMaxPages = typeof maxPagesDefault === "number" && Number.isFinite(maxPagesDefault)
        ? Math.floor(maxPagesDefault)
        : DEFAULT_MAX_PAGES;
    const description = "Analyze one or more PDF documents with a model. Supports native PDF analysis for Anthropic and Google models, with text/image extraction fallback for other providers. Use pdf for a single path/URL, or pdfs for multiple (up to 10). Provide a prompt describing what to analyze.";
    return {
        label: "PDF",
        name: "pdf",
        description,
        parameters: exports.PdfToolSchema,
        execute: async (_toolCallId, args) => {
            const record = args && typeof args === "object" ? args : {};
            // MARK: - Normalize pdf + pdfs input
            const pdfInputs = (0, pdf_tool_helpers_js_1.resolvePdfInputs)(record);
            // Enforce max PDFs cap
            if (pdfInputs.length > DEFAULT_MAX_PDFS) {
                return {
                    content: [
                        {
                            type: "text",
                            text: `Too many PDFs: ${pdfInputs.length} provided, maximum is ${DEFAULT_MAX_PDFS}. Please reduce the number.`,
                        },
                    ],
                    details: { error: "too_many_pdfs", count: pdfInputs.length, max: DEFAULT_MAX_PDFS },
                };
            }
            const { prompt: promptRaw, modelOverride } = (0, media_tool_shared_js_1.resolvePromptAndModelOverride)(record, DEFAULT_PROMPT);
            const maxBytesMbRaw = typeof record.maxBytesMb === "number" ? record.maxBytesMb : undefined;
            const maxBytesMb = typeof maxBytesMbRaw === "number" && Number.isFinite(maxBytesMbRaw) && maxBytesMbRaw > 0
                ? maxBytesMbRaw
                : configuredMaxBytesMb;
            const maxBytes = Math.floor(maxBytesMb * 1024 * 1024);
            // Parse page range
            const pagesRaw = (0, string_coerce_js_1.normalizeOptionalString)(record.pages);
            const sandboxConfig = options?.sandbox && options.sandbox.root.trim()
                ? {
                    root: options.sandbox.root.trim(),
                    bridge: options.sandbox.bridge,
                    workspaceOnly: options.fsPolicy?.workspaceOnly === true,
                }
                : null;
            // MARK: - Load each PDF
            const loadedPdfs = [];
            for (const pdfRaw of pdfInputs) {
                const trimmed = pdfRaw.trim();
                const isHttpUrl = /^https?:\/\//i.test(trimmed);
                const isFileUrl = /^file:/i.test(trimmed);
                const isDataUrl = /^data:/i.test(trimmed);
                const looksLikeWindowsDrive = /^[a-zA-Z]:[\\/]/.test(trimmed);
                const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
                if (hasScheme && !looksLikeWindowsDrive && !isFileUrl && !isHttpUrl && !isDataUrl) {
                    return {
                        content: [
                            {
                                type: "text",
                                text: `Unsupported PDF reference: ${pdfRaw}. Use a file path, file:// URL, or http(s) URL.`,
                            },
                        ],
                        details: { error: "unsupported_pdf_reference", pdf: pdfRaw },
                    };
                }
                if (sandboxConfig && isHttpUrl) {
                    throw new Error("Sandboxed PDF tool does not allow remote URLs.");
                }
                const resolvedPdf = (() => {
                    if (sandboxConfig) {
                        return trimmed;
                    }
                    if (trimmed.startsWith("~")) {
                        return (0, utils_js_1.resolveUserPath)(trimmed);
                    }
                    return trimmed;
                })();
                const resolvedPathInfo = sandboxConfig
                    ? await (0, tool_runtime_helpers_js_1.resolveSandboxedBridgeMediaPath)({
                        sandbox: sandboxConfig,
                        mediaPath: resolvedPdf,
                        inboundFallbackDir: "media/inbound",
                    })
                    : {
                        resolved: resolvedPdf.startsWith("file://")
                            ? resolvedPdf.slice("file://".length)
                            : resolvedPdf,
                    };
                const localRoots = (0, media_tool_shared_js_1.resolveMediaToolLocalRoots)(options?.workspaceDir, {
                    workspaceOnly: options?.fsPolicy?.workspaceOnly === true,
                }, [resolvedPathInfo.resolved]);
                const media = sandboxConfig
                    ? await (0, web_media_js_1.loadWebMediaRaw)(resolvedPathInfo.resolved, {
                        maxBytes,
                        sandboxValidated: true,
                        readFile: (0, tool_runtime_helpers_js_1.createSandboxBridgeReadFile)({ sandbox: sandboxConfig }),
                    })
                    : await (0, web_media_js_1.loadWebMediaRaw)(resolvedPathInfo.resolved, {
                        maxBytes,
                        localRoots,
                    });
                if (media.kind !== "document") {
                    // Check MIME type more specifically
                    const ct = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(media.contentType);
                    if (!ct.includes("pdf") && !ct.includes("application/pdf")) {
                        throw new Error(`Expected PDF but got ${media.contentType ?? media.kind}: ${pdfRaw}`);
                    }
                }
                const base64 = media.buffer.toString("base64");
                const filename = media.fileName ??
                    (isHttpUrl
                        ? (new URL(trimmed).pathname.split("/").pop() ?? "document.pdf")
                        : "document.pdf");
                loadedPdfs.push({
                    base64,
                    buffer: media.buffer,
                    filename,
                    resolvedPath: resolvedPathInfo.resolved,
                    ...(resolvedPathInfo.rewrittenFrom
                        ? { rewrittenFrom: resolvedPathInfo.rewrittenFrom }
                        : {}),
                });
            }
            const pageNumbers = pagesRaw ? (0, pdf_tool_helpers_js_1.parsePageRange)(pagesRaw, configuredMaxPages) : undefined;
            const getExtractions = async () => {
                const extractedAll = [];
                for (const pdf of loadedPdfs) {
                    const extracted = await (0, pdf_extract_js_1.extractPdfContent)({
                        buffer: pdf.buffer,
                        maxPages: configuredMaxPages,
                        maxPixels: PDF_MAX_PIXELS,
                        minTextChars: PDF_MIN_TEXT_CHARS,
                        pageNumbers,
                    });
                    extractedAll.push(extracted);
                }
                return extractedAll;
            };
            const result = await runPdfPrompt({
                cfg: options?.config,
                agentDir,
                pdfModelConfig,
                modelOverride,
                prompt: promptRaw,
                pdfBuffers: loadedPdfs.map((p) => ({ base64: p.base64, filename: p.filename })),
                pageNumbers,
                getExtractions,
            });
            const pdfDetails = loadedPdfs.length === 1
                ? {
                    pdf: loadedPdfs[0].resolvedPath,
                    ...(loadedPdfs[0].rewrittenFrom
                        ? { rewrittenFrom: loadedPdfs[0].rewrittenFrom }
                        : {}),
                }
                : {
                    pdfs: loadedPdfs.map((p) => ({
                        pdf: p.resolvedPath,
                        ...(p.rewrittenFrom ? { rewrittenFrom: p.rewrittenFrom } : {}),
                    })),
                };
            return (0, media_tool_shared_js_1.buildTextToolResult)(result, { native: result.native, ...pdfDetails });
        },
    };
}
