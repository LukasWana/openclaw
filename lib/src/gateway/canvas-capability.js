"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CANVAS_CAPABILITY_TTL_MS = exports.CANVAS_CAPABILITY_QUERY_PARAM = exports.CANVAS_CAPABILITY_PATH_PREFIX = void 0;
exports.mintCanvasCapabilityToken = mintCanvasCapabilityToken;
exports.buildCanvasScopedHostUrl = buildCanvasScopedHostUrl;
exports.normalizeCanvasScopedUrl = normalizeCanvasScopedUrl;
const node_crypto_1 = require("node:crypto");
exports.CANVAS_CAPABILITY_PATH_PREFIX = "/__openclaw__/cap";
exports.CANVAS_CAPABILITY_QUERY_PARAM = "oc_cap";
exports.CANVAS_CAPABILITY_TTL_MS = 10 * 60000;
function normalizeCapability(raw) {
    const trimmed = raw?.trim();
    return trimmed ? trimmed : undefined;
}
function mintCanvasCapabilityToken() {
    return (0, node_crypto_1.randomBytes)(18).toString("base64url");
}
function buildCanvasScopedHostUrl(baseUrl, capability) {
    const normalizedCapability = normalizeCapability(capability);
    if (!normalizedCapability) {
        return undefined;
    }
    try {
        const url = new URL(baseUrl);
        const trimmedPath = url.pathname.replace(/\/+$/, "");
        const prefix = `${exports.CANVAS_CAPABILITY_PATH_PREFIX}/${encodeURIComponent(normalizedCapability)}`;
        url.pathname = `${trimmedPath}${prefix}`;
        url.search = "";
        url.hash = "";
        return url.toString().replace(/\/$/, "");
    }
    catch {
        return undefined;
    }
}
function normalizeCanvasScopedUrl(rawUrl) {
    const url = new URL(rawUrl, "http://localhost");
    const prefix = `${exports.CANVAS_CAPABILITY_PATH_PREFIX}/`;
    let scopedPath = false;
    let malformedScopedPath = false;
    let capabilityFromPath;
    let rewrittenUrl;
    if (url.pathname.startsWith(prefix)) {
        scopedPath = true;
        const remainder = url.pathname.slice(prefix.length);
        const slashIndex = remainder.indexOf("/");
        if (slashIndex <= 0) {
            malformedScopedPath = true;
        }
        else {
            const encodedCapability = remainder.slice(0, slashIndex);
            const canonicalPath = remainder.slice(slashIndex) || "/";
            let decoded;
            try {
                decoded = decodeURIComponent(encodedCapability);
            }
            catch {
                malformedScopedPath = true;
            }
            capabilityFromPath = normalizeCapability(decoded);
            if (!capabilityFromPath || !canonicalPath.startsWith("/")) {
                malformedScopedPath = true;
            }
            else {
                url.pathname = canonicalPath;
                if (!url.searchParams.has(exports.CANVAS_CAPABILITY_QUERY_PARAM)) {
                    url.searchParams.set(exports.CANVAS_CAPABILITY_QUERY_PARAM, capabilityFromPath);
                }
                rewrittenUrl = `${url.pathname}${url.search}`;
            }
        }
    }
    const capability = capabilityFromPath ?? normalizeCapability(url.searchParams.get(exports.CANVAS_CAPABILITY_QUERY_PARAM));
    return {
        pathname: url.pathname,
        capability,
        rewrittenUrl,
        scopedPath,
        malformedScopedPath,
    };
}
