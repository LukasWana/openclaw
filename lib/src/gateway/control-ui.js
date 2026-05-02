"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleControlUiAssistantMediaRequest = handleControlUiAssistantMediaRequest;
exports.handleControlUiAvatarRequest = handleControlUiAvatarRequest;
exports.handleControlUiHttpRequest = handleControlUiHttpRequest;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const control_ui_assets_js_1 = require("../infra/control-ui-assets.js");
const fs_safe_js_1 = require("../infra/fs-safe.js");
const local_file_access_js_1 = require("../infra/local-file-access.js");
const path_safety_js_1 = require("../infra/path-safety.js");
const safe_open_sync_js_1 = require("../infra/safe-open-sync.js");
const local_media_access_js_1 = require("../media/local-media-access.js");
const local_roots_js_1 = require("../media/local-roots.js");
const mime_js_1 = require("../media/mime.js");
const avatar_policy_js_1 = require("../shared/avatar-policy.js");
const utils_js_1 = require("../utils.js");
const version_js_1 = require("../version.js");
const assistant_identity_js_1 = require("./assistant-identity.js");
const auth_js_1 = require("./auth.js");
const control_ui_contract_js_1 = require("./control-ui-contract.js");
const control_ui_csp_js_1 = require("./control-ui-csp.js");
const control_ui_http_utils_js_1 = require("./control-ui-http-utils.js");
const control_ui_routing_js_1 = require("./control-ui-routing.js");
const control_ui_shared_js_1 = require("./control-ui-shared.js");
const http_common_js_1 = require("./http-common.js");
const http_utils_js_1 = require("./http-utils.js");
const method_scopes_js_1 = require("./method-scopes.js");
const ROOT_PREFIX = "/";
const CONTROL_UI_ASSISTANT_MEDIA_PREFIX = "/__openclaw__/assistant-media";
const CONTROL_UI_ASSETS_MISSING_MESSAGE = "Control UI assets not found. Build them with `pnpm ui:build` (auto-installs UI deps), or run `pnpm ui:dev` during development.";
function contentTypeForExt(ext) {
    switch (ext) {
        case ".html":
            return "text/html; charset=utf-8";
        case ".js":
            return "application/javascript; charset=utf-8";
        case ".css":
            return "text/css; charset=utf-8";
        case ".json":
        case ".map":
            return "application/json; charset=utf-8";
        case ".svg":
            return "image/svg+xml";
        case ".png":
            return "image/png";
        case ".jpg":
        case ".jpeg":
            return "image/jpeg";
        case ".gif":
            return "image/gif";
        case ".webp":
            return "image/webp";
        case ".ico":
            return "image/x-icon";
        case ".txt":
            return "text/plain; charset=utf-8";
        default:
            return "application/octet-stream";
    }
}
/**
 * Extensions recognised as static assets.  Missing files with these extensions
 * return 404 instead of the SPA index.html fallback.  `.html` is intentionally
 * excluded — actual HTML files on disk are served earlier, and missing `.html`
 * paths should fall through to the SPA router (client-side routers may use
 * `.html`-suffixed routes).
 */
const STATIC_ASSET_EXTENSIONS = new Set([
    ".js",
    ".css",
    ".json",
    ".map",
    ".svg",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".ico",
    ".txt",
]);
function applyControlUiSecurityHeaders(res) {
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Content-Security-Policy", (0, control_ui_csp_js_1.buildControlUiCspHeader)());
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
}
function sendJson(res, status, body) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.end(JSON.stringify(body));
}
function respondControlUiAssetsUnavailable(res, options) {
    if (options?.configuredRootPath) {
        (0, control_ui_http_utils_js_1.respondPlainText)(res, 503, `Control UI assets not found at ${options.configuredRootPath}. Build them with \`pnpm ui:build\` (auto-installs UI deps), or update gateway.controlUi.root.`);
        return;
    }
    (0, control_ui_http_utils_js_1.respondPlainText)(res, 503, CONTROL_UI_ASSETS_MISSING_MESSAGE);
}
function respondHeadForFile(req, res, filePath) {
    if (req.method !== "HEAD") {
        return false;
    }
    res.statusCode = 200;
    setStaticFileHeaders(res, filePath);
    res.end();
    return true;
}
function isValidAgentId(agentId) {
    return /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(agentId);
}
function normalizeAssistantMediaSource(source) {
    const trimmed = source.trim();
    if (!trimmed) {
        return null;
    }
    if (trimmed.startsWith("file://")) {
        try {
            return (0, local_file_access_js_1.safeFileURLToPath)(trimmed);
        }
        catch {
            return null;
        }
    }
    if (trimmed.startsWith("~")) {
        return (0, utils_js_1.resolveUserPath)(trimmed);
    }
    return trimmed;
}
function resolveAssistantMediaRoutePath(basePath) {
    const normalizedBasePath = basePath && basePath !== "/" ? (basePath.endsWith("/") ? basePath.slice(0, -1) : basePath) : "";
    return `${normalizedBasePath}${CONTROL_UI_ASSISTANT_MEDIA_PREFIX}`;
}
function resolveAssistantMediaAuthToken(req) {
    const bearer = (0, http_utils_js_1.getBearerToken)(req);
    if (bearer) {
        return bearer;
    }
    const urlRaw = req.url;
    if (!urlRaw) {
        return undefined;
    }
    try {
        const url = new URL(urlRaw, "http://localhost");
        const token = url.searchParams.get("token")?.trim();
        return token || undefined;
    }
    catch {
        return undefined;
    }
}
function classifyAssistantMediaError(err) {
    if (err instanceof fs_safe_js_1.SafeOpenError) {
        switch (err.code) {
            case "not-found":
                return { available: false, code: "file-not-found", reason: "File not found" };
            case "not-file":
                return { available: false, code: "not-a-file", reason: "Not a file" };
            case "invalid-path":
            case "path-mismatch":
            case "symlink":
                return { available: false, code: "invalid-file", reason: "Invalid file" };
            default:
                return {
                    available: false,
                    code: "attachment-unavailable",
                    reason: "Attachment unavailable",
                };
        }
    }
    if (err instanceof Error && "code" in err) {
        const errorCode = err.code;
        switch (typeof errorCode === "string" ? errorCode : "") {
            case "path-not-allowed":
                return {
                    available: false,
                    code: "outside-allowed-folders",
                    reason: "Outside allowed folders",
                };
            case "invalid-file-url":
            case "invalid-path":
            case "unsafe-bypass":
            case "network-path-not-allowed":
            case "invalid-root":
                return { available: false, code: "blocked-local-file", reason: "Blocked local file" };
            case "not-found":
                return { available: false, code: "file-not-found", reason: "File not found" };
            case "not-file":
                return { available: false, code: "not-a-file", reason: "Not a file" };
            default:
                break;
        }
    }
    return { available: false, code: "attachment-unavailable", reason: "Attachment unavailable" };
}
async function resolveAssistantMediaAvailability(source, localRoots) {
    try {
        await (0, local_media_access_js_1.assertLocalMediaAllowed)(source, localRoots);
        const opened = await (0, fs_safe_js_1.openLocalFileSafely)({ filePath: source });
        await opened.handle.close();
        return { available: true };
    }
    catch (err) {
        return classifyAssistantMediaError(err);
    }
}
async function handleControlUiAssistantMediaRequest(req, res, opts) {
    const urlRaw = req.url;
    if (!urlRaw || !(0, control_ui_http_utils_js_1.isReadHttpMethod)(req.method)) {
        return false;
    }
    const url = new URL(urlRaw, "http://localhost");
    if (url.pathname !== resolveAssistantMediaRoutePath(opts?.basePath)) {
        return false;
    }
    applyControlUiSecurityHeaders(res);
    if (opts?.auth) {
        const token = resolveAssistantMediaAuthToken(req);
        const authResult = await (0, auth_js_1.authorizeHttpGatewayConnect)({
            auth: opts.auth,
            connectAuth: token ? { token, password: token } : null,
            req,
            browserOriginPolicy: (0, http_utils_js_1.resolveHttpBrowserOriginPolicy)(req),
            trustedProxies: opts.trustedProxies,
            allowRealIpFallback: opts.allowRealIpFallback,
            rateLimiter: opts.rateLimiter,
        });
        if (!authResult.ok) {
            (0, http_common_js_1.sendGatewayAuthFailure)(res, authResult);
            return true;
        }
        const trustDeclaredOperatorScopes = authResult.method !== "token" &&
            authResult.method !== "password" &&
            authResult.method !== "none";
        if (trustDeclaredOperatorScopes) {
            const requestedScopes = (0, http_utils_js_1.resolveTrustedHttpOperatorScopes)(req, {
                trustDeclaredOperatorScopes,
            });
            const scopeAuth = (0, method_scopes_js_1.authorizeOperatorScopesForMethod)("assistant.media.get", requestedScopes);
            if (!scopeAuth.allowed) {
                sendJson(res, 403, {
                    ok: false,
                    error: {
                        type: "forbidden",
                        message: `missing scope: ${scopeAuth.missingScope}`,
                    },
                });
                return true;
            }
        }
    }
    const source = normalizeAssistantMediaSource(url.searchParams.get("source") ?? "");
    if (!source) {
        (0, control_ui_http_utils_js_1.respondNotFound)(res);
        return true;
    }
    const localRoots = opts?.config
        ? (0, local_roots_js_1.getAgentScopedMediaLocalRoots)(opts.config, opts.agentId)
        : (0, local_media_access_js_1.getDefaultLocalRoots)();
    if (url.searchParams.get("meta") === "1") {
        const availability = await resolveAssistantMediaAvailability(source, localRoots);
        sendJson(res, 200, availability);
        return true;
    }
    let opened = null;
    let handleClosed = false;
    const closeOpenedHandle = async () => {
        if (!opened || handleClosed) {
            return;
        }
        handleClosed = true;
        await opened.handle.close().catch(() => { });
    };
    try {
        await (0, local_media_access_js_1.assertLocalMediaAllowed)(source, localRoots);
        opened = await (0, fs_safe_js_1.openLocalFileSafely)({ filePath: source });
        const sniffLength = Math.min(opened.stat.size, 8192);
        const sniffBuffer = sniffLength > 0 ? Buffer.allocUnsafe(sniffLength) : undefined;
        const bytesRead = sniffBuffer && sniffLength > 0
            ? (await opened.handle.read(sniffBuffer, 0, sniffLength, 0)).bytesRead
            : 0;
        const mime = await (0, mime_js_1.detectMime)({
            buffer: sniffBuffer?.subarray(0, bytesRead),
            filePath: source,
        });
        if (mime) {
            res.setHeader("Content-Type", mime);
        }
        else {
            res.setHeader("Content-Type", "application/octet-stream");
        }
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Content-Length", String(opened.stat.size));
        const stream = opened.handle.createReadStream({ start: 0, autoClose: false });
        const finishClose = () => {
            void closeOpenedHandle();
        };
        stream.once("end", finishClose);
        stream.once("close", finishClose);
        stream.once("error", () => {
            void closeOpenedHandle();
            if (!res.headersSent) {
                (0, control_ui_http_utils_js_1.respondNotFound)(res);
            }
            else {
                res.destroy();
            }
        });
        res.once("close", finishClose);
        stream.pipe(res);
        return true;
    }
    catch {
        await closeOpenedHandle();
        (0, control_ui_http_utils_js_1.respondNotFound)(res);
        return true;
    }
}
function handleControlUiAvatarRequest(req, res, opts) {
    const urlRaw = req.url;
    if (!urlRaw) {
        return false;
    }
    if (!(0, control_ui_http_utils_js_1.isReadHttpMethod)(req.method)) {
        return false;
    }
    const url = new URL(urlRaw, "http://localhost");
    const basePath = (0, control_ui_shared_js_1.normalizeControlUiBasePath)(opts.basePath);
    const pathname = url.pathname;
    const pathWithBase = basePath
        ? `${basePath}${control_ui_shared_js_1.CONTROL_UI_AVATAR_PREFIX}/`
        : `${control_ui_shared_js_1.CONTROL_UI_AVATAR_PREFIX}/`;
    if (!pathname.startsWith(pathWithBase)) {
        return false;
    }
    applyControlUiSecurityHeaders(res);
    const agentIdParts = pathname.slice(pathWithBase.length).split("/").filter(Boolean);
    const agentId = agentIdParts[0] ?? "";
    if (agentIdParts.length !== 1 || !agentId || !isValidAgentId(agentId)) {
        (0, control_ui_http_utils_js_1.respondNotFound)(res);
        return true;
    }
    if (url.searchParams.get("meta") === "1") {
        const resolved = opts.resolveAvatar(agentId);
        const avatarUrl = resolved.kind === "local"
            ? (0, control_ui_shared_js_1.buildControlUiAvatarUrl)(basePath, agentId)
            : resolved.kind === "remote" || resolved.kind === "data"
                ? resolved.url
                : null;
        sendJson(res, 200, { avatarUrl });
        return true;
    }
    const resolved = opts.resolveAvatar(agentId);
    if (resolved.kind !== "local") {
        (0, control_ui_http_utils_js_1.respondNotFound)(res);
        return true;
    }
    const safeAvatar = resolveSafeAvatarFile(resolved.filePath);
    if (!safeAvatar) {
        (0, control_ui_http_utils_js_1.respondNotFound)(res);
        return true;
    }
    try {
        if (respondHeadForFile(req, res, safeAvatar.path)) {
            return true;
        }
        serveResolvedFile(res, safeAvatar.path, node_fs_1.default.readFileSync(safeAvatar.fd));
        return true;
    }
    finally {
        node_fs_1.default.closeSync(safeAvatar.fd);
    }
}
function setStaticFileHeaders(res, filePath) {
    const ext = node_path_1.default.extname(filePath).toLowerCase();
    res.setHeader("Content-Type", contentTypeForExt(ext));
    // Static UI should never be cached aggressively while iterating; allow the
    // browser to revalidate.
    res.setHeader("Cache-Control", "no-cache");
}
function serveResolvedFile(res, filePath, body) {
    setStaticFileHeaders(res, filePath);
    res.end(body);
}
function serveResolvedIndexHtml(res, body) {
    const hashes = (0, control_ui_csp_js_1.computeInlineScriptHashes)(body);
    if (hashes.length > 0) {
        res.setHeader("Content-Security-Policy", (0, control_ui_csp_js_1.buildControlUiCspHeader)({ inlineScriptHashes: hashes }));
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.end(body);
}
function isExpectedSafePathError(error) {
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    return code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP";
}
function resolveSafeAvatarFile(filePath) {
    const opened = (0, safe_open_sync_js_1.openVerifiedFileSync)({
        filePath,
        rejectPathSymlink: true,
        maxBytes: avatar_policy_js_1.AVATAR_MAX_BYTES,
    });
    if (!opened.ok) {
        return null;
    }
    return { path: opened.path, fd: opened.fd };
}
function resolveSafeControlUiFile(rootReal, filePath, rejectHardlinks) {
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: filePath,
        rootPath: rootReal,
        rootRealPath: rootReal,
        boundaryLabel: "control ui root",
        skipLexicalRootCheck: true,
        rejectHardlinks,
    });
    if (!opened.ok) {
        return (0, boundary_file_read_js_1.matchBoundaryFileOpenFailure)(opened, {
            io: (failure) => {
                throw failure.error;
            },
            fallback: () => null,
        });
    }
    return { path: opened.path, fd: opened.fd };
}
function isSafeRelativePath(relPath) {
    if (!relPath) {
        return false;
    }
    const normalized = node_path_1.default.posix.normalize(relPath);
    if (node_path_1.default.posix.isAbsolute(normalized) || node_path_1.default.win32.isAbsolute(normalized)) {
        return false;
    }
    if (normalized.startsWith("../") || normalized === "..") {
        return false;
    }
    if (normalized.includes("\0")) {
        return false;
    }
    return true;
}
function handleControlUiHttpRequest(req, res, opts) {
    const urlRaw = req.url;
    if (!urlRaw) {
        return false;
    }
    const url = new URL(urlRaw, "http://localhost");
    const basePath = (0, control_ui_shared_js_1.normalizeControlUiBasePath)(opts?.basePath);
    const pathname = url.pathname;
    const route = (0, control_ui_routing_js_1.classifyControlUiRequest)({
        basePath,
        pathname,
        search: url.search,
        method: req.method,
    });
    if (route.kind === "not-control-ui") {
        return false;
    }
    if (route.kind === "not-found") {
        applyControlUiSecurityHeaders(res);
        (0, control_ui_http_utils_js_1.respondNotFound)(res);
        return true;
    }
    if (route.kind === "redirect") {
        applyControlUiSecurityHeaders(res);
        res.statusCode = 302;
        res.setHeader("Location", route.location);
        res.end();
        return true;
    }
    applyControlUiSecurityHeaders(res);
    const bootstrapConfigPath = basePath
        ? `${basePath}${control_ui_contract_js_1.CONTROL_UI_BOOTSTRAP_CONFIG_PATH}`
        : control_ui_contract_js_1.CONTROL_UI_BOOTSTRAP_CONFIG_PATH;
    if (pathname === bootstrapConfigPath) {
        const config = opts?.config;
        const identity = config
            ? (0, assistant_identity_js_1.resolveAssistantIdentity)({ cfg: config, agentId: opts?.agentId })
            : assistant_identity_js_1.DEFAULT_ASSISTANT_IDENTITY;
        const avatarValue = (0, control_ui_shared_js_1.resolveAssistantAvatarUrl)({
            avatar: identity.avatar,
            agentId: identity.agentId,
            basePath,
        });
        if (req.method === "HEAD") {
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.setHeader("Cache-Control", "no-cache");
            res.end();
            return true;
        }
        sendJson(res, 200, {
            basePath,
            assistantName: identity.name,
            assistantAvatar: avatarValue ?? identity.avatar,
            assistantAgentId: identity.agentId,
            serverVersion: (0, version_js_1.resolveRuntimeServiceVersion)(process.env),
            localMediaPreviewRoots: [...(0, local_roots_js_1.getAgentScopedMediaLocalRoots)(config ?? {}, identity.agentId)],
            embedSandbox: config?.gateway?.controlUi?.embedSandbox === "trusted"
                ? "trusted"
                : config?.gateway?.controlUi?.embedSandbox === "strict"
                    ? "strict"
                    : "scripts",
            allowExternalEmbedUrls: config?.gateway?.controlUi?.allowExternalEmbedUrls === true,
        });
        return true;
    }
    const rootState = opts?.root;
    if (rootState?.kind === "invalid") {
        respondControlUiAssetsUnavailable(res, { configuredRootPath: rootState.path });
        return true;
    }
    if (rootState?.kind === "missing") {
        respondControlUiAssetsUnavailable(res);
        return true;
    }
    const root = rootState?.kind === "resolved" || rootState?.kind === "bundled"
        ? rootState.path
        : (0, control_ui_assets_js_1.resolveControlUiRootSync)({
            moduleUrl: import.meta.url,
            argv1: process.argv[1],
            cwd: process.cwd(),
        });
    if (!root) {
        respondControlUiAssetsUnavailable(res);
        return true;
    }
    const rootReal = (() => {
        try {
            return node_fs_1.default.realpathSync(root);
        }
        catch (error) {
            if (isExpectedSafePathError(error)) {
                return null;
            }
            throw error;
        }
    })();
    if (!rootReal) {
        respondControlUiAssetsUnavailable(res);
        return true;
    }
    const uiPath = basePath && pathname.startsWith(`${basePath}/`) ? pathname.slice(basePath.length) : pathname;
    const rel = (() => {
        if (uiPath === ROOT_PREFIX) {
            return "";
        }
        const assetsIndex = uiPath.indexOf("/assets/");
        if (assetsIndex >= 0) {
            return uiPath.slice(assetsIndex + 1);
        }
        return uiPath.slice(1);
    })();
    const requested = rel && !rel.endsWith("/") ? rel : `${rel}index.html`;
    const fileRel = requested || "index.html";
    if (!isSafeRelativePath(fileRel)) {
        (0, control_ui_http_utils_js_1.respondNotFound)(res);
        return true;
    }
    const filePath = node_path_1.default.resolve(root, fileRel);
    if (!(0, path_safety_js_1.isWithinDir)(root, filePath)) {
        (0, control_ui_http_utils_js_1.respondNotFound)(res);
        return true;
    }
    const isBundledRoot = rootState?.kind === "bundled" ||
        (rootState === undefined &&
            (0, control_ui_assets_js_1.isPackageProvenControlUiRootSync)(root, {
                moduleUrl: import.meta.url,
                argv1: process.argv[1],
                cwd: process.cwd(),
            }));
    const rejectHardlinks = !isBundledRoot;
    const safeFile = resolveSafeControlUiFile(rootReal, filePath, rejectHardlinks);
    if (safeFile) {
        try {
            if (respondHeadForFile(req, res, safeFile.path)) {
                return true;
            }
            if (node_path_1.default.basename(safeFile.path) === "index.html") {
                serveResolvedIndexHtml(res, node_fs_1.default.readFileSync(safeFile.fd, "utf8"));
                return true;
            }
            serveResolvedFile(res, safeFile.path, node_fs_1.default.readFileSync(safeFile.fd));
            return true;
        }
        finally {
            node_fs_1.default.closeSync(safeFile.fd);
        }
    }
    // If the requested path looks like a static asset (known extension), return
    // 404 rather than falling through to the SPA index.html fallback.  We check
    // against the same set of extensions that contentTypeForExt() recognises so
    // that dotted SPA routes (e.g. /user/jane.doe, /v2.0) still get the
    // client-side router fallback.
    if (STATIC_ASSET_EXTENSIONS.has(node_path_1.default.extname(fileRel).toLowerCase())) {
        (0, control_ui_http_utils_js_1.respondNotFound)(res);
        return true;
    }
    // SPA fallback (client-side router): serve index.html for unknown paths.
    const indexPath = node_path_1.default.join(root, "index.html");
    const safeIndex = resolveSafeControlUiFile(rootReal, indexPath, rejectHardlinks);
    if (safeIndex) {
        try {
            if (respondHeadForFile(req, res, safeIndex.path)) {
                return true;
            }
            serveResolvedIndexHtml(res, node_fs_1.default.readFileSync(safeIndex.fd, "utf8"));
            return true;
        }
        finally {
            node_fs_1.default.closeSync(safeIndex.fd);
        }
    }
    (0, control_ui_http_utils_js_1.respondNotFound)(res);
    return true;
}
