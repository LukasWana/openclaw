"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureDir = ensureDir;
exports.normalizeRelPath = normalizeRelPath;
exports.normalizeExtraMemoryPaths = normalizeExtraMemoryPaths;
exports.isMemoryPath = isMemoryPath;
exports.listMemoryFiles = listMemoryFiles;
exports.hashText = hashText;
exports.buildFileEntry = buildFileEntry;
exports.buildMultimodalChunkForIndexing = buildMultimodalChunkForIndexing;
exports.chunkMarkdown = chunkMarkdown;
exports.remapChunkLines = remapChunkLines;
exports.parseEmbedding = parseEmbedding;
exports.cosineSimilarity = cosineSimilarity;
exports.runWithConcurrency = runWithConcurrency;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const mime_js_1 = require("../../media/mime.js");
const cjk_chars_js_1 = require("../../utils/cjk-chars.js");
const run_with_concurrency_js_1 = require("../../utils/run-with-concurrency.js");
const embedding_input_limits_js_1 = require("./embedding-input-limits.js");
const embedding_inputs_js_1 = require("./embedding-inputs.js");
const fs_utils_js_1 = require("./fs-utils.js");
const multimodal_js_1 = require("./multimodal.js");
const DISABLED_MULTIMODAL_SETTINGS = {
    enabled: false,
    modalities: [],
    maxFileBytes: 0,
};
function ensureDir(dir) {
    try {
        node_fs_1.default.mkdirSync(dir, { recursive: true });
    }
    catch { }
    return dir;
}
function normalizeRelPath(value) {
    const trimmed = value.trim().replace(/^[./]+/, "");
    return trimmed.replace(/\\/g, "/");
}
function normalizeExtraMemoryPaths(workspaceDir, extraPaths) {
    if (!extraPaths?.length) {
        return [];
    }
    const resolved = extraPaths
        .map((value) => value.trim())
        .filter(Boolean)
        .map((value) => node_path_1.default.isAbsolute(value) ? node_path_1.default.resolve(value) : node_path_1.default.resolve(workspaceDir, value));
    return Array.from(new Set(resolved));
}
function isMemoryPath(relPath) {
    const normalized = normalizeRelPath(relPath);
    if (!normalized) {
        return false;
    }
    if (normalized === "MEMORY.md" || normalized === "memory.md" || normalized === "DREAMS.md") {
        return true;
    }
    return normalized.startsWith("memory/");
}
function isAllowedMemoryFilePath(filePath, multimodal) {
    if (filePath.endsWith(".md")) {
        return true;
    }
    return ((0, multimodal_js_1.classifyMemoryMultimodalPath)(filePath, multimodal ?? DISABLED_MULTIMODAL_SETTINGS) !== null);
}
async function walkDir(dir, files, multimodal) {
    const entries = await promises_1.default.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
        const full = node_path_1.default.join(dir, entry.name);
        if (entry.isSymbolicLink()) {
            continue;
        }
        if (entry.isDirectory()) {
            await walkDir(full, files, multimodal);
            continue;
        }
        if (!entry.isFile()) {
            continue;
        }
        if (!isAllowedMemoryFilePath(full, multimodal)) {
            continue;
        }
        files.push(full);
    }
}
async function listMemoryFiles(workspaceDir, extraPaths, multimodal) {
    const result = [];
    const memoryFile = node_path_1.default.join(workspaceDir, "MEMORY.md");
    const altMemoryFile = node_path_1.default.join(workspaceDir, "memory.md");
    const memoryDir = node_path_1.default.join(workspaceDir, "memory");
    const addMarkdownFile = async (absPath) => {
        try {
            const stat = await promises_1.default.lstat(absPath);
            if (stat.isSymbolicLink() || !stat.isFile()) {
                return;
            }
            if (!absPath.endsWith(".md")) {
                return;
            }
            result.push(absPath);
        }
        catch { }
    };
    await addMarkdownFile(memoryFile);
    await addMarkdownFile(altMemoryFile);
    try {
        const dirStat = await promises_1.default.lstat(memoryDir);
        if (!dirStat.isSymbolicLink() && dirStat.isDirectory()) {
            await walkDir(memoryDir, result);
        }
    }
    catch { }
    const normalizedExtraPaths = normalizeExtraMemoryPaths(workspaceDir, extraPaths);
    if (normalizedExtraPaths.length > 0) {
        for (const inputPath of normalizedExtraPaths) {
            try {
                const stat = await promises_1.default.lstat(inputPath);
                if (stat.isSymbolicLink()) {
                    continue;
                }
                if (stat.isDirectory()) {
                    await walkDir(inputPath, result, multimodal);
                    continue;
                }
                if (stat.isFile() && isAllowedMemoryFilePath(inputPath, multimodal)) {
                    result.push(inputPath);
                }
            }
            catch { }
        }
    }
    if (result.length <= 1) {
        return result;
    }
    const seen = new Set();
    const deduped = [];
    for (const entry of result) {
        let key = entry;
        try {
            key = await promises_1.default.realpath(entry);
        }
        catch { }
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        deduped.push(entry);
    }
    return deduped;
}
function hashText(value) {
    return node_crypto_1.default.createHash("sha256").update(value).digest("hex");
}
async function buildFileEntry(absPath, workspaceDir, multimodal) {
    let stat;
    try {
        stat = await promises_1.default.stat(absPath);
    }
    catch (err) {
        if ((0, fs_utils_js_1.isFileMissingError)(err)) {
            return null;
        }
        throw err;
    }
    const normalizedPath = node_path_1.default.relative(workspaceDir, absPath).replace(/\\/g, "/");
    const multimodalSettings = multimodal ?? DISABLED_MULTIMODAL_SETTINGS;
    const modality = (0, multimodal_js_1.classifyMemoryMultimodalPath)(absPath, multimodalSettings);
    if (modality) {
        if (stat.size > multimodalSettings.maxFileBytes) {
            return null;
        }
        let buffer;
        try {
            buffer = await promises_1.default.readFile(absPath);
        }
        catch (err) {
            if ((0, fs_utils_js_1.isFileMissingError)(err)) {
                return null;
            }
            throw err;
        }
        const mimeType = await (0, mime_js_1.detectMime)({ buffer: buffer.subarray(0, 512), filePath: absPath });
        if (!mimeType || !mimeType.startsWith(`${modality}/`)) {
            return null;
        }
        const contentText = (0, multimodal_js_1.buildMemoryMultimodalLabel)(modality, normalizedPath);
        const dataHash = node_crypto_1.default.createHash("sha256").update(buffer).digest("hex");
        const chunkHash = hashText(JSON.stringify({
            path: normalizedPath,
            contentText,
            mimeType,
            dataHash,
        }));
        return {
            path: normalizedPath,
            absPath,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            hash: chunkHash,
            dataHash,
            kind: "multimodal",
            contentText,
            modality,
            mimeType,
        };
    }
    let content;
    try {
        content = await promises_1.default.readFile(absPath, "utf-8");
    }
    catch (err) {
        if ((0, fs_utils_js_1.isFileMissingError)(err)) {
            return null;
        }
        throw err;
    }
    const hash = hashText(content);
    return {
        path: normalizedPath,
        absPath,
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        hash,
        kind: "markdown",
    };
}
async function loadMultimodalEmbeddingInput(entry) {
    if (entry.kind !== "multimodal" || !entry.contentText || !entry.mimeType) {
        return null;
    }
    let stat;
    try {
        stat = await promises_1.default.stat(entry.absPath);
    }
    catch (err) {
        if ((0, fs_utils_js_1.isFileMissingError)(err)) {
            return null;
        }
        throw err;
    }
    if (stat.size !== entry.size) {
        return null;
    }
    let buffer;
    try {
        buffer = await promises_1.default.readFile(entry.absPath);
    }
    catch (err) {
        if ((0, fs_utils_js_1.isFileMissingError)(err)) {
            return null;
        }
        throw err;
    }
    const dataHash = node_crypto_1.default.createHash("sha256").update(buffer).digest("hex");
    if (entry.dataHash && entry.dataHash !== dataHash) {
        return null;
    }
    return {
        text: entry.contentText,
        parts: [
            { type: "text", text: entry.contentText },
            {
                type: "inline-data",
                mimeType: entry.mimeType,
                data: buffer.toString("base64"),
            },
        ],
    };
}
async function buildMultimodalChunkForIndexing(entry) {
    const embeddingInput = await loadMultimodalEmbeddingInput(entry);
    if (!embeddingInput) {
        return null;
    }
    return {
        chunk: {
            startLine: 1,
            endLine: 1,
            text: entry.contentText ?? embeddingInput.text,
            hash: entry.hash,
            embeddingInput,
        },
        structuredInputBytes: (0, embedding_input_limits_js_1.estimateStructuredEmbeddingInputBytes)(embeddingInput),
    };
}
function chunkMarkdown(content, chunking) {
    const lines = content.split("\n");
    if (lines.length === 0) {
        return [];
    }
    const maxChars = Math.max(32, chunking.tokens * cjk_chars_js_1.CHARS_PER_TOKEN_ESTIMATE);
    const overlapChars = Math.max(0, chunking.overlap * cjk_chars_js_1.CHARS_PER_TOKEN_ESTIMATE);
    const chunks = [];
    let current = [];
    let currentChars = 0;
    const flush = () => {
        if (current.length === 0) {
            return;
        }
        const firstEntry = current[0];
        const lastEntry = current[current.length - 1];
        if (!firstEntry || !lastEntry) {
            return;
        }
        const text = current.map((entry) => entry.line).join("\n");
        const startLine = firstEntry.lineNo;
        const endLine = lastEntry.lineNo;
        chunks.push({
            startLine,
            endLine,
            text,
            hash: hashText(text),
            embeddingInput: (0, embedding_inputs_js_1.buildTextEmbeddingInput)(text),
        });
    };
    const carryOverlap = () => {
        if (overlapChars <= 0 || current.length === 0) {
            current = [];
            currentChars = 0;
            return;
        }
        let acc = 0;
        const kept = [];
        for (let i = current.length - 1; i >= 0; i -= 1) {
            const entry = current[i];
            if (!entry) {
                continue;
            }
            acc += (0, cjk_chars_js_1.estimateStringChars)(entry.line) + 1;
            kept.unshift(entry);
            if (acc >= overlapChars) {
                break;
            }
        }
        current = kept;
        currentChars = kept.reduce((sum, entry) => sum + (0, cjk_chars_js_1.estimateStringChars)(entry.line) + 1, 0);
    };
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i] ?? "";
        const lineNo = i + 1;
        const segments = [];
        if (line.length === 0) {
            segments.push("");
        }
        else {
            // First pass: slice at maxChars (preserves original behaviour for Latin).
            // Second pass: if a segment's *weighted* size still exceeds the budget
            // (happens for CJK-heavy text where 1 char ≈ 1 token), re-split it at
            // chunking.tokens so the chunk stays within the token budget.
            for (let start = 0; start < line.length; start += maxChars) {
                const coarse = line.slice(start, start + maxChars);
                if ((0, cjk_chars_js_1.estimateStringChars)(coarse) > maxChars) {
                    const fineStep = Math.max(1, chunking.tokens);
                    for (let j = 0; j < coarse.length;) {
                        let end = Math.min(j + fineStep, coarse.length);
                        // Avoid splitting inside a UTF-16 surrogate pair (CJK Extension B+).
                        if (end < coarse.length) {
                            const code = coarse.charCodeAt(end - 1);
                            if (code >= 0xd800 && code <= 0xdbff) {
                                end += 1; // include the low surrogate
                            }
                        }
                        segments.push(coarse.slice(j, end));
                        j = end; // advance cursor to the adjusted boundary
                    }
                }
                else {
                    segments.push(coarse);
                }
            }
        }
        for (const segment of segments) {
            const lineSize = (0, cjk_chars_js_1.estimateStringChars)(segment) + 1;
            if (currentChars + lineSize > maxChars && current.length > 0) {
                flush();
                carryOverlap();
            }
            current.push({ line: segment, lineNo });
            currentChars += lineSize;
        }
    }
    flush();
    return chunks;
}
/**
 * Remap chunk startLine/endLine from content-relative positions to original
 * source file positions using a lineMap.  Each entry in lineMap gives the
 * 1-indexed source line for the corresponding 0-indexed content line.
 *
 * This is used for session JSONL files where buildSessionEntry() flattens
 * messages into a plain-text string before chunking.  Without remapping the
 * stored line numbers would reference positions in the flattened text rather
 * than the original JSONL file.
 */
function remapChunkLines(chunks, lineMap) {
    if (!lineMap || lineMap.length === 0) {
        return;
    }
    for (const chunk of chunks) {
        // startLine/endLine are 1-indexed; lineMap is 0-indexed by content line
        chunk.startLine = lineMap[chunk.startLine - 1] ?? chunk.startLine;
        chunk.endLine = lineMap[chunk.endLine - 1] ?? chunk.endLine;
    }
}
function parseEmbedding(raw) {
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    }
    catch {
        return [];
    }
}
function cosineSimilarity(a, b) {
    if (a.length === 0 || b.length === 0) {
        return 0;
    }
    const len = Math.min(a.length, b.length);
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < len; i += 1) {
        const av = a[i] ?? 0;
        const bv = b[i] ?? 0;
        dot += av * bv;
        normA += av * av;
        normB += bv * bv;
    }
    if (normA === 0 || normB === 0) {
        return 0;
    }
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
async function runWithConcurrency(tasks, limit) {
    const { results, firstError, hasError } = await (0, run_with_concurrency_js_1.runTasksWithConcurrency)({
        tasks,
        limit,
        errorMode: "stop",
    });
    if (hasError) {
        throw firstError;
    }
    return results;
}
