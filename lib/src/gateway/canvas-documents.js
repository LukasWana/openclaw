"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCanvasRootDir = resolveCanvasRootDir;
exports.resolveCanvasDocumentsDir = resolveCanvasDocumentsDir;
exports.resolveCanvasDocumentDir = resolveCanvasDocumentDir;
exports.buildCanvasDocumentEntryUrl = buildCanvasDocumentEntryUrl;
exports.buildCanvasDocumentAssetUrl = buildCanvasDocumentAssetUrl;
exports.resolveCanvasHttpPathToLocalPath = resolveCanvasHttpPathToLocalPath;
exports.createCanvasDocument = createCanvasDocument;
exports.loadCanvasDocumentManifest = loadCanvasDocumentManifest;
exports.resolveCanvasDocumentAssets = resolveCanvasDocumentAssets;
const node_crypto_1 = require("node:crypto");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const a2ui_js_1 = require("../canvas-host/a2ui.js");
const paths_js_1 = require("../config/paths.js");
const utils_js_1 = require("../utils.js");
const CANVAS_DOCUMENTS_DIR_NAME = "documents";
function isPdfPathLike(value) {
    return /\.pdf(?:[?#].*)?$/i.test(value.trim());
}
function buildPdfWrapper(url) {
    const escaped = escapeHtml(url);
    return `<!doctype html><html><body style="margin:0;background:#e5e7eb;"><object data="${escaped}" type="application/pdf" style="width:100%;height:100vh;border:0;"><iframe src="${escaped}" style="width:100%;height:100vh;border:0;"></iframe><p style="padding:16px;font:14px system-ui,sans-serif;">Unable to render PDF preview. <a href="${escaped}" target="_blank" rel="noopener noreferrer">Open PDF</a>.</p></object></body></html>`;
}
function escapeHtml(value) {
    return value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}
function normalizeLogicalPath(value) {
    const normalized = value.replaceAll("\\", "/").replace(/^\/+/, "");
    const parts = normalized.split("/").filter(Boolean);
    if (parts.length === 0 || parts.some((part) => part === "." || part === "..")) {
        throw new Error("canvas document logicalPath invalid");
    }
    return parts.join("/");
}
function canvasDocumentId() {
    return `cv_${(0, node_crypto_1.randomUUID)().replaceAll("-", "")}`;
}
function normalizeCanvasDocumentId(value) {
    const normalized = value.trim();
    if (!normalized ||
        normalized === "." ||
        normalized === ".." ||
        !/^[A-Za-z0-9._-]+$/.test(normalized)) {
        throw new Error("canvas document id invalid");
    }
    return normalized;
}
function resolveCanvasRootDir(rootDir, stateDir = (0, paths_js_1.resolveStateDir)()) {
    const resolved = rootDir?.trim() ? (0, utils_js_1.resolveUserPath)(rootDir) : node_path_1.default.join(stateDir, "canvas");
    return node_path_1.default.resolve(resolved);
}
function resolveCanvasDocumentsDir(rootDir, stateDir = (0, paths_js_1.resolveStateDir)()) {
    return node_path_1.default.join(resolveCanvasRootDir(rootDir, stateDir), CANVAS_DOCUMENTS_DIR_NAME);
}
function resolveCanvasDocumentDir(documentId, options) {
    return node_path_1.default.join(resolveCanvasDocumentsDir(options?.rootDir, options?.stateDir), documentId);
}
function buildCanvasDocumentEntryUrl(documentId, entrypoint) {
    const normalizedEntrypoint = normalizeLogicalPath(entrypoint);
    const encodedEntrypoint = normalizedEntrypoint
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/");
    return `${a2ui_js_1.CANVAS_HOST_PATH}/${CANVAS_DOCUMENTS_DIR_NAME}/${encodeURIComponent(documentId)}/${encodedEntrypoint}`;
}
function buildCanvasDocumentAssetUrl(documentId, logicalPath) {
    return buildCanvasDocumentEntryUrl(documentId, logicalPath);
}
function resolveCanvasHttpPathToLocalPath(requestPath, options) {
    const trimmed = requestPath.trim();
    const prefix = `${a2ui_js_1.CANVAS_HOST_PATH}/${CANVAS_DOCUMENTS_DIR_NAME}/`;
    if (!trimmed.startsWith(prefix)) {
        return null;
    }
    const pathWithoutQuery = trimmed.replace(/[?#].*$/, "");
    const relative = pathWithoutQuery.slice(prefix.length);
    const segments = relative
        .split("/")
        .map((segment) => {
        try {
            return decodeURIComponent(segment);
        }
        catch {
            return segment;
        }
    })
        .filter(Boolean);
    if (segments.length < 2) {
        return null;
    }
    const [rawDocumentId, ...entrySegments] = segments;
    try {
        const documentId = normalizeCanvasDocumentId(rawDocumentId);
        const normalizedEntrypoint = normalizeLogicalPath(entrySegments.join("/"));
        const documentsDir = node_path_1.default.resolve(resolveCanvasDocumentsDir(options?.rootDir, options?.stateDir));
        const candidatePath = node_path_1.default.resolve(resolveCanvasDocumentDir(documentId, options), normalizedEntrypoint);
        if (!(candidatePath === documentsDir || candidatePath.startsWith(`${documentsDir}${node_path_1.default.sep}`))) {
            return null;
        }
        return candidatePath;
    }
    catch {
        return null;
    }
}
async function writeManifest(rootDir, manifest) {
    await promises_1.default.writeFile(node_path_1.default.join(rootDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}
async function copyAssets(rootDir, assets, workspaceDir) {
    const copied = [];
    for (const asset of assets ?? []) {
        const logicalPath = normalizeLogicalPath(asset.logicalPath);
        const sourcePath = asset.sourcePath.startsWith("~")
            ? (0, utils_js_1.resolveUserPath)(asset.sourcePath)
            : node_path_1.default.isAbsolute(asset.sourcePath)
                ? node_path_1.default.resolve(asset.sourcePath)
                : node_path_1.default.resolve(workspaceDir, asset.sourcePath);
        const destination = node_path_1.default.join(rootDir, logicalPath);
        await promises_1.default.mkdir(node_path_1.default.dirname(destination), { recursive: true });
        await promises_1.default.copyFile(sourcePath, destination);
        copied.push({
            logicalPath,
            ...(asset.contentType ? { contentType: asset.contentType } : {}),
        });
    }
    return copied;
}
async function materializeEntrypoint(rootDir, input, workspaceDir) {
    const entrypoint = input.entrypoint;
    if (!entrypoint) {
        throw new Error("canvas document entrypoint required");
    }
    if (entrypoint.type === "html") {
        const fileName = "index.html";
        await promises_1.default.writeFile(node_path_1.default.join(rootDir, fileName), entrypoint.value, "utf8");
        return {
            localEntrypoint: fileName,
            entryUrl: buildCanvasDocumentEntryUrl(node_path_1.default.basename(rootDir), fileName),
        };
    }
    if (entrypoint.type === "url") {
        if (input.kind === "document" && isPdfPathLike(entrypoint.value)) {
            const fileName = "index.html";
            await promises_1.default.writeFile(node_path_1.default.join(rootDir, fileName), buildPdfWrapper(entrypoint.value), "utf8");
            return {
                localEntrypoint: fileName,
                externalUrl: entrypoint.value,
                entryUrl: buildCanvasDocumentEntryUrl(node_path_1.default.basename(rootDir), fileName),
            };
        }
        return {
            externalUrl: entrypoint.value,
            entryUrl: entrypoint.value,
        };
    }
    const resolvedPath = entrypoint.value.startsWith("~")
        ? (0, utils_js_1.resolveUserPath)(entrypoint.value)
        : node_path_1.default.isAbsolute(entrypoint.value)
            ? node_path_1.default.resolve(entrypoint.value)
            : node_path_1.default.resolve(workspaceDir, entrypoint.value);
    if (input.kind === "image" || input.kind === "video_asset") {
        const copiedName = node_path_1.default.basename(resolvedPath);
        await promises_1.default.copyFile(resolvedPath, node_path_1.default.join(rootDir, copiedName));
        const wrapper = input.kind === "image"
            ? `<!doctype html><html><body style="margin:0;background:#0f172a;display:flex;align-items:center;justify-content:center;"><img src="${escapeHtml(copiedName)}" style="max-width:100%;max-height:100vh;object-fit:contain;" /></body></html>`
            : `<!doctype html><html><body style="margin:0;background:#0f172a;"><video src="${escapeHtml(copiedName)}" controls autoplay style="width:100%;height:100vh;object-fit:contain;background:#000;"></video></body></html>`;
        await promises_1.default.writeFile(node_path_1.default.join(rootDir, "index.html"), wrapper, "utf8");
        return {
            localEntrypoint: "index.html",
            entryUrl: buildCanvasDocumentEntryUrl(node_path_1.default.basename(rootDir), "index.html"),
        };
    }
    const fileName = node_path_1.default.basename(resolvedPath);
    await promises_1.default.copyFile(resolvedPath, node_path_1.default.join(rootDir, fileName));
    if (input.kind === "document" && isPdfPathLike(fileName)) {
        await promises_1.default.writeFile(node_path_1.default.join(rootDir, "index.html"), buildPdfWrapper(fileName), "utf8");
        return {
            localEntrypoint: "index.html",
            entryUrl: buildCanvasDocumentEntryUrl(node_path_1.default.basename(rootDir), "index.html"),
        };
    }
    return {
        localEntrypoint: fileName,
        entryUrl: buildCanvasDocumentEntryUrl(node_path_1.default.basename(rootDir), fileName),
    };
}
async function createCanvasDocument(input, options) {
    const workspaceDir = options?.workspaceDir ?? process.cwd();
    const id = input.id?.trim() ? normalizeCanvasDocumentId(input.id) : canvasDocumentId();
    const rootDir = resolveCanvasDocumentDir(id, {
        stateDir: options?.stateDir,
        rootDir: options?.canvasRootDir,
    });
    await promises_1.default.rm(rootDir, { recursive: true, force: true }).catch(() => undefined);
    await promises_1.default.mkdir(rootDir, { recursive: true });
    const assets = await copyAssets(rootDir, input.assets, workspaceDir);
    const entry = await materializeEntrypoint(rootDir, input, workspaceDir);
    const manifest = {
        id,
        kind: input.kind,
        ...(input.title?.trim() ? { title: input.title.trim() } : {}),
        ...(typeof input.preferredHeight === "number"
            ? { preferredHeight: input.preferredHeight }
            : {}),
        ...(input.surface ? { surface: input.surface } : {}),
        createdAt: new Date().toISOString(),
        entryUrl: entry.entryUrl,
        ...(entry.localEntrypoint ? { localEntrypoint: entry.localEntrypoint } : {}),
        ...(entry.externalUrl ? { externalUrl: entry.externalUrl } : {}),
        assets,
    };
    await writeManifest(rootDir, manifest);
    return manifest;
}
async function loadCanvasDocumentManifest(documentId, options) {
    const id = normalizeCanvasDocumentId(documentId);
    const manifestPath = node_path_1.default.join(resolveCanvasDocumentDir(id, {
        stateDir: options?.stateDir,
        rootDir: options?.canvasRootDir,
    }), "manifest.json");
    try {
        const raw = await promises_1.default.readFile(manifestPath, "utf8");
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? parsed
            : null;
    }
    catch {
        return null;
    }
}
function resolveCanvasDocumentAssets(manifest, options) {
    const baseUrl = options?.baseUrl?.trim().replace(/\/+$/, "");
    const documentDir = resolveCanvasDocumentDir(manifest.id, {
        stateDir: options?.stateDir,
        rootDir: options?.canvasRootDir,
    });
    return manifest.assets.map((asset) => ({
        logicalPath: asset.logicalPath,
        ...(asset.contentType ? { contentType: asset.contentType } : {}),
        localPath: node_path_1.default.join(documentDir, asset.logicalPath),
        url: baseUrl
            ? `${baseUrl}${buildCanvasDocumentAssetUrl(manifest.id, asset.logicalPath)}`
            : buildCanvasDocumentAssetUrl(manifest.id, asset.logicalPath),
    }));
}
