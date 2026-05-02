"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mergePromptAttachmentImages = mergePromptAttachmentImages;
exports.splitPromptAndAttachmentRefs = splitPromptAndAttachmentRefs;
exports.detectImageReferences = detectImageReferences;
exports.loadImageFromRef = loadImageFromRef;
exports.modelSupportsImages = modelSupportsImages;
exports.detectAndLoadPromptImages = detectAndLoadPromptImages;
const node_path_1 = __importDefault(require("node:path"));
const errors_js_1 = require("../../../infra/errors.js");
const local_file_access_js_1 = require("../../../infra/local-file-access.js");
const store_js_1 = require("../../../media/store.js");
const web_media_js_1 = require("../../../media/web-media.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const utils_js_1 = require("../../../utils.js");
const sandbox_media_paths_js_1 = require("../../sandbox-media-paths.js");
const sandbox_paths_js_1 = require("../../sandbox-paths.js");
const tool_images_js_1 = require("../../tool-images.js");
const logger_js_1 = require("../logger.js");
/**
 * Common image file extensions for detection.
 */
const IMAGE_EXTENSION_NAMES = [
    "png",
    "jpg",
    "jpeg",
    "gif",
    "webp",
    "bmp",
    "tiff",
    "tif",
    "heic",
    "heif",
];
const IMAGE_EXTENSIONS = new Set(IMAGE_EXTENSION_NAMES.map((ext) => `.${ext}`));
const IMAGE_EXTENSION_PATTERN = IMAGE_EXTENSION_NAMES.join("|");
const MEDIA_ATTACHED_PATH_REGEX_SOURCE = "^\\s*(.+?\\.(?:" + IMAGE_EXTENSION_PATTERN + "))\\s*(?:\\(|$|\\|)";
const MESSAGE_IMAGE_REGEX_SOURCE = "\\[Image:\\s*source:\\s*([^\\]]+\\.(?:" + IMAGE_EXTENSION_PATTERN + "))\\]";
const FILE_URL_REGEX_SOURCE = "file://[^\\s<>\"'`\\]]+\\.(?:" + IMAGE_EXTENSION_PATTERN + ")";
const PATH_REGEX_SOURCE = "(?:^|\\s|[\"'`(])((\\.\\.?/|[~/])[^\\s\"'`()\\[\\]]*\\.(?:" + IMAGE_EXTENSION_PATTERN + "))";
/**
 * Matches the opaque media URI written by the Gateway's claim-check offload:
 *   media://inbound/<uuid-or-id>
 *
 * Uses an exclusion-based character class rather than a whitelist so that
 * Unicode filenames (e.g. Chinese characters) preserved by sanitizeFilename
 * in store.ts are matched correctly.
 *
 * Explicitly excluded from the ID segment:
 *   ]      — closes the surrounding [media attached: ...] bracket
 *   \s     — any whitespace (space, newline, tab) — terminates the token
 *   /      — forward slash path separator (traversal prevention)
 *   \      — back slash path separator (traversal prevention)
 *   \x00   — null byte (path injection prevention)
 *
 * resolveMediaBufferPath applies its own guards against these characters, but
 * excluding them here provides defence-in-depth at the parsing layer.
 *
 * Example valid IDs:
 *   "1c77ce17-20b9-4546-be64-6e36a9adcb2c.png"
 *   "photo---1c77ce17-20b9-4546-be64-6e36a9adcb2c.png"
 *   "图片---1c77ce17-20b9-4546-be64-6e36a9adcb2c.png"
 */
// eslint-disable-next-line no-control-regex
const MEDIA_URI_REGEX = /\bmedia:\/\/inbound\/([^\]\s/\\\x00]+)/;
/**
 * Checks if a file extension indicates an image file.
 */
function isImageExtension(filePath) {
    const ext = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(filePath));
    return IMAGE_EXTENSIONS.has(ext);
}
function normalizeRefForDedupe(raw) {
    return process.platform === "win32" ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw) : raw;
}
function mergePromptAttachmentImages(params) {
    const promptImages = [];
    const existingImages = params.existingImages ?? [];
    const offloadedImages = params.offloadedImages ?? [];
    if (params.imageOrder && params.imageOrder.length > 0) {
        let inlineIndex = 0;
        let offloadedIndex = 0;
        for (const entry of params.imageOrder) {
            if (entry === "inline") {
                const image = existingImages[inlineIndex++];
                if (image) {
                    promptImages.push(image);
                }
                continue;
            }
            const image = offloadedImages[offloadedIndex++];
            if (image) {
                promptImages.push(image);
            }
        }
        while (inlineIndex < existingImages.length) {
            promptImages.push(existingImages[inlineIndex++]);
        }
        while (offloadedIndex < offloadedImages.length) {
            const image = offloadedImages[offloadedIndex++];
            if (image) {
                promptImages.push(image);
            }
        }
    }
    else {
        promptImages.push(...existingImages);
        for (const image of offloadedImages) {
            if (image) {
                promptImages.push(image);
            }
        }
    }
    promptImages.push(...(params.promptRefImages ?? []));
    return promptImages;
}
function extractTrailingAttachmentMediaUris(prompt, count) {
    if (count <= 0) {
        return [];
    }
    const lines = prompt.split(/\r?\n/);
    const uris = [];
    for (let index = lines.length - 1; index >= 0 && uris.length < count; index--) {
        const line = lines[index]?.trim();
        if (!line || line.includes("\0")) {
            break;
        }
        const match = line.match(/^\[media attached:\s*(media:\/\/inbound\/[^\]\s/\\]+)\]$/);
        if (!match?.[1]) {
            break;
        }
        uris.unshift(match[1]);
    }
    return uris;
}
function splitPromptAndAttachmentRefs(params) {
    const offloadedCount = params.imageOrder?.filter((entry) => entry === "offloaded").length ?? 0;
    if (offloadedCount === 0) {
        return { promptRefs: params.refs, attachmentRefs: [] };
    }
    const attachmentUris = new Set(extractTrailingAttachmentMediaUris(params.prompt, offloadedCount));
    if (attachmentUris.size === 0) {
        return { promptRefs: params.refs, attachmentRefs: [] };
    }
    const promptRefs = [];
    const attachmentRefs = [];
    for (const ref of params.refs) {
        if (ref.type === "media-uri" && attachmentUris.has(ref.resolved)) {
            attachmentRefs.push(ref);
            continue;
        }
        promptRefs.push(ref);
    }
    return { promptRefs, attachmentRefs };
}
async function sanitizeImagesWithLog(images, label, imageSanitization) {
    const { images: sanitized, dropped } = await (0, tool_images_js_1.sanitizeImageBlocks)(images, label, imageSanitization);
    if (dropped > 0) {
        logger_js_1.log.warn(`Native image: dropped ${dropped} image(s) after sanitization (${label}).`);
    }
    return sanitized;
}
/**
 * Detects image references in a user prompt.
 *
 * Patterns detected:
 * - Absolute paths: /path/to/image.png
 * - Relative paths: ./image.png, ../images/photo.jpg
 * - Home paths: ~/Pictures/screenshot.png
 * - file:// URLs: file:///path/to/image.png
 * - Message attachments: [Image: source: /path/to/image.jpg]
 * - Gateway claim-check URIs: [media attached: media://inbound/<id>]
 *
 * @param prompt The user prompt text to scan
 * @returns Array of detected image references
 */
function detectImageReferences(prompt) {
    const refs = [];
    const seen = new Set();
    // Helper to add a path ref
    const addPathRef = (raw) => {
        const trimmed = raw.trim();
        const dedupeKey = normalizeRefForDedupe(trimmed);
        if (!trimmed || seen.has(dedupeKey)) {
            return;
        }
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            return;
        }
        if (!isImageExtension(trimmed)) {
            return;
        }
        try {
            (0, local_file_access_js_1.assertNoWindowsNetworkPath)(trimmed, "Image path");
        }
        catch {
            return;
        }
        seen.add(dedupeKey);
        const resolved = trimmed.startsWith("~") ? (0, utils_js_1.resolveUserPath)(trimmed) : trimmed;
        refs.push({ raw: trimmed, type: "path", resolved });
    };
    // Pattern for [media attached: path (type) | url] or [media attached N/M: path (type) | url] format
    // Each bracket = ONE file. The | separates path from URL, not multiple files.
    // Multi-file format uses separate brackets on separate lines.
    const mediaAttachedPattern = /\[media attached(?:\s+\d+\/\d+)?:\s*([^\]]+)\]/gi;
    const mediaAttachedPathPattern = new RegExp(MEDIA_ATTACHED_PATH_REGEX_SOURCE, "i");
    const messageImagePattern = new RegExp(MESSAGE_IMAGE_REGEX_SOURCE, "gi");
    const fileUrlPattern = new RegExp(FILE_URL_REGEX_SOURCE, "gi");
    const pathPattern = new RegExp(PATH_REGEX_SOURCE, "gi");
    let match;
    while ((match = mediaAttachedPattern.exec(prompt)) !== null) {
        const content = match[1];
        // Skip "[media attached: N files]" header lines
        if (/^\d+\s+files?$/i.test(content.trim())) {
            continue;
        }
        // Check for a Gateway claim-check URI first (media://inbound/<id>).
        // This must be tested before the extension-based path regex because the
        // URI has no file extension suffix in its base form.
        const mediaUriMatch = content.match(MEDIA_URI_REGEX);
        if (mediaUriMatch) {
            const uri = `media://inbound/${mediaUriMatch[1]}`;
            const dedupeKey = normalizeRefForDedupe(uri);
            if (!seen.has(dedupeKey)) {
                seen.add(dedupeKey);
                refs.push({ raw: uri, type: "media-uri", resolved: uri });
            }
            continue;
        }
        // Extract path before the (mime/type) or | delimiter
        // Format is: path (type) | url  OR  just: path (type)
        // Path may contain spaces (e.g., "ChatGPT Image Apr 21.png")
        // Use non-greedy .+? to stop at first image extension
        const pathMatch = content.match(mediaAttachedPathPattern);
        if (pathMatch?.[1]) {
            addPathRef(pathMatch[1].trim());
        }
    }
    // Pattern for [Image: source: /path/...] format from messaging systems
    while ((match = messageImagePattern.exec(prompt)) !== null) {
        const raw = match[1]?.trim();
        if (raw) {
            addPathRef(raw);
        }
    }
    // Remote HTTP(S) URLs are intentionally ignored. Native image injection is local-only.
    // Pattern for file:// URLs - treat as paths since loadWebMedia handles them
    while ((match = fileUrlPattern.exec(prompt)) !== null) {
        const raw = match[0];
        const dedupeKey = normalizeRefForDedupe(raw);
        if (seen.has(dedupeKey)) {
            continue;
        }
        seen.add(dedupeKey);
        // Use fileURLToPath for proper handling (e.g., file://localhost/path)
        try {
            const resolved = (0, local_file_access_js_1.safeFileURLToPath)(raw);
            refs.push({ raw, type: "path", resolved });
        }
        catch {
            // Skip malformed file:// URLs
        }
    }
    // Pattern for file paths (absolute, relative, or home)
    // Matches:
    // - /absolute/path/to/file.ext (including paths with special chars like Messages/Attachments)
    // - ./relative/path.ext
    // - ../parent/path.ext
    // - ~/home/path.ext
    while ((match = pathPattern.exec(prompt)) !== null) {
        // Use capture group 1 (the path without delimiter prefix); skip if undefined
        if (match[1]) {
            addPathRef(match[1]);
        }
    }
    return refs;
}
/**
 * Loads an image from a file path and returns it as ImageContent.
 *
 * @param ref The detected image reference
 * @param workspaceDir The current workspace directory for resolving relative paths
 * @param options Optional settings for sandbox and size limits
 * @returns The loaded image content, or null if loading failed
 */
async function loadImageFromRef(ref, workspaceDir, options) {
    // Handle Gateway claim-check URIs (media://inbound/<id>).
    // These are written by the Gateway's offload path and point to files that
    // the Gateway has already validated and persisted. They are intentionally
    // exempt from workspaceOnly checks because they live in the media store
    // managed by the Gateway, not in the agent workspace.
    if (ref.type === "media-uri") {
        const uriMatch = ref.resolved.match(MEDIA_URI_REGEX);
        if (!uriMatch) {
            logger_js_1.log.debug(`Native image: malformed media URI, skipping: ${ref.resolved}`);
            return null;
        }
        const mediaId = uriMatch[1];
        try {
            // resolveMediaBufferPath accepts the media ID (with optional extension
            // and original-filename prefix) and returns the absolute path of the
            // persisted file. It applies its own guards against path traversal,
            // symlinks, and null bytes.
            const physicalPath = await (0, store_js_1.resolveMediaBufferPath)(mediaId, "inbound");
            const media = await (0, web_media_js_1.loadWebMedia)(physicalPath, {
                maxBytes: options?.maxBytes,
                localRoots: [(0, store_js_1.getMediaDir)()],
            });
            if (media.kind !== "image") {
                logger_js_1.log.debug(`Native image: media store entry is not an image: ${mediaId}`);
                return null;
            }
            const mimeType = media.contentType ?? "image/jpeg";
            const data = media.buffer.toString("base64");
            logger_js_1.log.debug(`Native image: loaded media-uri ${ref.resolved} -> ${physicalPath}`);
            return { type: "image", data, mimeType };
        }
        catch (err) {
            logger_js_1.log.debug(`Native image: failed to load media-uri ${ref.resolved}: ${(0, errors_js_1.formatErrorMessage)(err)}`);
            return null;
        }
    }
    try {
        let targetPath = ref.resolved;
        // Resolve paths relative to sandbox or workspace as needed
        if (options?.sandbox) {
            try {
                const resolved = await (0, sandbox_media_paths_js_1.resolveSandboxedBridgeMediaPath)({
                    sandbox: {
                        root: options.sandbox.root,
                        bridge: options.sandbox.bridge,
                        workspaceOnly: options.workspaceOnly,
                    },
                    mediaPath: targetPath,
                });
                targetPath = resolved.resolved;
            }
            catch (err) {
                logger_js_1.log.debug(`Native image: sandbox validation failed for ${ref.resolved}: ${(0, errors_js_1.formatErrorMessage)(err)}`);
                return null;
            }
        }
        else if (!node_path_1.default.isAbsolute(targetPath)) {
            targetPath = node_path_1.default.resolve(workspaceDir, targetPath);
        }
        if (options?.workspaceOnly && !options?.sandbox) {
            const root = options?.sandbox?.root ?? workspaceDir;
            await (0, sandbox_paths_js_1.assertSandboxPath)({
                filePath: targetPath,
                cwd: root,
                root,
            });
        }
        // loadWebMedia handles local file paths (including file:// URLs)
        const media = options?.sandbox
            ? await (0, web_media_js_1.loadWebMedia)(targetPath, {
                maxBytes: options.maxBytes,
                sandboxValidated: true,
                readFile: (0, sandbox_media_paths_js_1.createSandboxBridgeReadFile)({ sandbox: options.sandbox }),
            })
            : await (0, web_media_js_1.loadWebMedia)(targetPath, options?.maxBytes);
        if (media.kind !== "image") {
            logger_js_1.log.debug(`Native image: not an image file: ${targetPath} (got ${media.kind})`);
            return null;
        }
        // EXIF orientation is already normalized by loadWebMedia -> resizeToJpeg
        // Default to JPEG since optimization converts images to JPEG format
        const mimeType = media.contentType ?? "image/jpeg";
        const data = media.buffer.toString("base64");
        return { type: "image", data, mimeType };
    }
    catch (err) {
        // Log the actual error for debugging (size limits, network failures, etc.)
        logger_js_1.log.debug(`Native image: failed to load ${ref.resolved}: ${(0, errors_js_1.formatErrorMessage)(err)}`);
        return null;
    }
}
/**
 * Checks if a model supports image input based on its input capabilities.
 *
 * @param model The model object with input capability array
 * @returns True if the model supports image input
 */
function modelSupportsImages(model) {
    return model.input?.includes("image") ?? false;
}
/**
 * Detects and loads images referenced in a prompt for models with vision capability.
 *
 * This function scans the prompt for image references (file paths and URLs),
 * loads them, and returns them as ImageContent array ready to be passed to
 * the model's prompt method.
 *
 * @param params Configuration for image detection and loading
 * @returns Object with loaded images for current prompt only
 */
async function detectAndLoadPromptImages(params) {
    // If model doesn't support images, return empty results
    if (!modelSupportsImages(params.model)) {
        return {
            images: [],
            detectedRefs: [],
            loadedCount: 0,
            skippedCount: 0,
        };
    }
    // Detect images from current prompt
    const allRefs = detectImageReferences(params.prompt);
    if (allRefs.length === 0) {
        return {
            images: params.existingImages ?? [],
            detectedRefs: [],
            loadedCount: 0,
            skippedCount: 0,
        };
    }
    logger_js_1.log.debug(`Native image: detected ${allRefs.length} image refs in prompt`);
    const { promptRefs, attachmentRefs } = splitPromptAndAttachmentRefs({
        prompt: params.prompt,
        refs: allRefs,
        imageOrder: params.imageOrder,
    });
    const promptRefImages = [];
    const offloadedImages = [];
    let loadedCount = 0;
    let skippedCount = 0;
    for (const ref of promptRefs) {
        const image = await loadImageFromRef(ref, params.workspaceDir, {
            maxBytes: params.maxBytes,
            workspaceOnly: params.workspaceOnly,
            sandbox: params.sandbox,
        });
        if (image) {
            promptRefImages.push(image);
            loadedCount++;
            logger_js_1.log.debug(`Native image: loaded ${ref.type} ${ref.resolved}`);
        }
        else {
            skippedCount++;
        }
    }
    for (const ref of attachmentRefs) {
        const image = await loadImageFromRef(ref, params.workspaceDir, {
            maxBytes: params.maxBytes,
            workspaceOnly: params.workspaceOnly,
            sandbox: params.sandbox,
        });
        offloadedImages.push(image);
        if (image) {
            loadedCount++;
            logger_js_1.log.debug(`Native image: loaded ${ref.type} ${ref.resolved}`);
        }
        else {
            skippedCount++;
        }
    }
    const promptImages = mergePromptAttachmentImages({
        imageOrder: params.imageOrder,
        existingImages: params.existingImages,
        offloadedImages,
        promptRefImages,
    });
    const imageSanitization = {
        maxDimensionPx: params.maxDimensionPx,
    };
    const sanitizedPromptImages = await sanitizeImagesWithLog(promptImages, "prompt:images", imageSanitization);
    return {
        images: sanitizedPromptImages,
        detectedRefs: allRefs,
        loadedCount,
        skippedCount,
    };
}
