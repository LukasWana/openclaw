"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractPdfContent = extractPdfContent;
let canvasModulePromise = null;
let pdfJsModulePromise = null;
async function loadCanvasModule() {
    if (!canvasModulePromise) {
        canvasModulePromise = Promise.resolve().then(() => __importStar(require("@napi-rs/canvas"))).catch((err) => {
            canvasModulePromise = null;
            throw new Error(`Optional dependency @napi-rs/canvas is required for PDF image extraction: ${String(err)}`);
        });
    }
    return canvasModulePromise;
}
async function loadPdfJsModule() {
    if (!pdfJsModulePromise) {
        pdfJsModulePromise = Promise.resolve().then(() => __importStar(require("pdfjs-dist/legacy/build/pdf.mjs"))).catch((err) => {
            pdfJsModulePromise = null;
            throw new Error(`Optional dependency pdfjs-dist is required for PDF extraction: ${String(err)}`);
        });
    }
    return pdfJsModulePromise;
}
async function extractPdfContent(params) {
    const { buffer, maxPages, maxPixels, minTextChars, pageNumbers, onImageExtractionError } = params;
    const { getDocument } = await loadPdfJsModule();
    const pdf = await getDocument({ data: new Uint8Array(buffer), disableWorker: true }).promise;
    const effectivePages = pageNumbers
        ? pageNumbers.filter((p) => p >= 1 && p <= pdf.numPages).slice(0, maxPages)
        : Array.from({ length: Math.min(pdf.numPages, maxPages) }, (_, i) => i + 1);
    const textParts = [];
    for (const pageNum of effectivePages) {
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        const pageText = textContent.items
            .map((item) => ("str" in item ? item.str : ""))
            .filter(Boolean)
            .join(" ");
        if (pageText) {
            textParts.push(pageText);
        }
    }
    const text = textParts.join("\n\n");
    if (text.trim().length >= minTextChars) {
        return { text, images: [] };
    }
    let canvasModule;
    try {
        canvasModule = await loadCanvasModule();
    }
    catch (err) {
        onImageExtractionError?.(err);
        return { text, images: [] };
    }
    const { createCanvas } = canvasModule;
    const images = [];
    const pixelBudget = Math.max(1, maxPixels);
    for (const pageNum of effectivePages) {
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 1 });
        const pagePixels = viewport.width * viewport.height;
        const scale = Math.min(1, Math.sqrt(pixelBudget / Math.max(1, pagePixels)));
        const scaled = page.getViewport({ scale: Math.max(0.1, scale) });
        const canvas = createCanvas(Math.ceil(scaled.width), Math.ceil(scaled.height));
        await page.render({
            canvas: canvas,
            viewport: scaled,
        }).promise;
        const png = canvas.toBuffer("image/png");
        images.push({ type: "image", data: png.toString("base64"), mimeType: "image/png" });
    }
    return { text, images };
}
