"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.classifyControlUiRequest = classifyControlUiRequest;
const control_ui_http_utils_js_1 = require("./control-ui-http-utils.js");
const ROOT_MOUNTED_GATEWAY_PROBE_PATHS = new Set(["/health", "/healthz", "/ready", "/readyz"]);
function classifyControlUiRequest(params) {
    const { basePath, pathname, search, method } = params;
    if (!basePath) {
        if (pathname === "/ui" || pathname.startsWith("/ui/")) {
            return { kind: "not-found" };
        }
        // Keep core probe routes outside the root-mounted SPA catch-all so the
        // gateway probe handler can answer them even when the Control UI owns `/`.
        if (ROOT_MOUNTED_GATEWAY_PROBE_PATHS.has(pathname)) {
            return { kind: "not-control-ui" };
        }
        // Keep plugin-owned HTTP routes outside the root-mounted Control UI SPA
        // fallback so untrusted plugins cannot claim arbitrary UI paths.
        if (pathname === "/plugins" || pathname.startsWith("/plugins/")) {
            return { kind: "not-control-ui" };
        }
        if (pathname === "/api" || pathname.startsWith("/api/")) {
            return { kind: "not-control-ui" };
        }
        if (!(0, control_ui_http_utils_js_1.isReadHttpMethod)(method)) {
            return { kind: "not-control-ui" };
        }
        return { kind: "serve" };
    }
    if (!pathname.startsWith(`${basePath}/`) && pathname !== basePath) {
        return { kind: "not-control-ui" };
    }
    if (!(0, control_ui_http_utils_js_1.isReadHttpMethod)(method)) {
        return { kind: "not-control-ui" };
    }
    if (pathname === basePath) {
        return { kind: "redirect", location: `${basePath}/${search}` };
    }
    return { kind: "serve" };
}
