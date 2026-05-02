"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CANVAS_WS_PATH = exports.CANVAS_HOST_PATH = exports.A2UI_PATH = void 0;
exports.injectCanvasLiveReload = injectCanvasLiveReload;
exports.handleA2uiHttpRequest = handleA2uiHttpRequest;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const mime_js_1 = require("../media/mime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const file_resolver_js_1 = require("./file-resolver.js");
exports.A2UI_PATH = "/__openclaw__/a2ui";
exports.CANVAS_HOST_PATH = "/__openclaw__/canvas";
exports.CANVAS_WS_PATH = "/__openclaw__/ws";
let cachedA2uiRootReal;
let resolvingA2uiRoot = null;
let cachedA2uiResolvedAtMs = 0;
const A2UI_ROOT_RETRY_NULL_AFTER_MS = 10000;
async function resolveA2uiRoot() {
    const here = node_path_1.default.dirname((0, node_url_1.fileURLToPath)(import.meta.url));
    const entryDir = process.argv[1] ? node_path_1.default.dirname(node_path_1.default.resolve(process.argv[1])) : null;
    const candidates = [
        // Running from source (bun) or dist/canvas-host chunk.
        node_path_1.default.resolve(here, "a2ui"),
        // Running from dist root chunk (common launchd path).
        node_path_1.default.resolve(here, "canvas-host/a2ui"),
        node_path_1.default.resolve(here, "../canvas-host/a2ui"),
        // Entry path fallbacks (helps when cwd is not the repo root).
        ...(entryDir
            ? [
                node_path_1.default.resolve(entryDir, "a2ui"),
                node_path_1.default.resolve(entryDir, "canvas-host/a2ui"),
                node_path_1.default.resolve(entryDir, "../canvas-host/a2ui"),
            ]
            : []),
        // Running from dist without copied assets (fallback to source).
        node_path_1.default.resolve(here, "../../src/canvas-host/a2ui"),
        node_path_1.default.resolve(here, "../src/canvas-host/a2ui"),
        // Running from repo root.
        node_path_1.default.resolve(process.cwd(), "src/canvas-host/a2ui"),
        node_path_1.default.resolve(process.cwd(), "dist/canvas-host/a2ui"),
    ];
    if (process.execPath) {
        candidates.unshift(node_path_1.default.resolve(node_path_1.default.dirname(process.execPath), "a2ui"));
    }
    for (const dir of candidates) {
        try {
            const indexPath = node_path_1.default.join(dir, "index.html");
            const bundlePath = node_path_1.default.join(dir, "a2ui.bundle.js");
            await promises_1.default.stat(indexPath);
            await promises_1.default.stat(bundlePath);
            return dir;
        }
        catch {
            // try next
        }
    }
    return null;
}
async function resolveA2uiRootReal() {
    const nowMs = Date.now();
    if (cachedA2uiRootReal !== undefined &&
        (cachedA2uiRootReal !== null || nowMs - cachedA2uiResolvedAtMs < A2UI_ROOT_RETRY_NULL_AFTER_MS)) {
        return cachedA2uiRootReal;
    }
    if (!resolvingA2uiRoot) {
        resolvingA2uiRoot = (async () => {
            const root = await resolveA2uiRoot();
            cachedA2uiRootReal = root ? await promises_1.default.realpath(root) : null;
            cachedA2uiResolvedAtMs = Date.now();
            resolvingA2uiRoot = null;
            return cachedA2uiRootReal;
        })();
    }
    return resolvingA2uiRoot;
}
function injectCanvasLiveReload(html) {
    const snippet = `
<script>
(() => {
  // Cross-platform action bridge helper.
  // Works on:
  // - iOS: window.webkit.messageHandlers.openclawCanvasA2UIAction.postMessage(...)
  // - Android: window.openclawCanvasA2UIAction.postMessage(...)
  const handlerNames = ["openclawCanvasA2UIAction"];
  function postToNode(payload) {
    try {
      const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
      for (const name of handlerNames) {
        const iosHandler = globalThis.webkit?.messageHandlers?.[name];
        if (iosHandler && typeof iosHandler.postMessage === "function") {
          iosHandler.postMessage(raw);
          return true;
        }
        const androidHandler = globalThis[name];
        if (androidHandler && typeof androidHandler.postMessage === "function") {
          // Important: call as a method on the interface object (binding matters on Android WebView).
          androidHandler.postMessage(raw);
          return true;
        }
      }
    } catch {}
    return false;
  }
  function sendUserAction(userAction) {
    const id =
      (userAction && typeof userAction.id === "string" && userAction.id.trim()) ||
      (globalThis.crypto?.randomUUID?.() ?? String(Date.now()));
    const action = { ...userAction, id };
    return postToNode({ userAction: action });
  }
  globalThis.OpenClaw = globalThis.OpenClaw ?? {};
  globalThis.OpenClaw.postMessage = postToNode;
  globalThis.OpenClaw.sendUserAction = sendUserAction;
  globalThis.openclawPostMessage = postToNode;
  globalThis.openclawSendUserAction = sendUserAction;

  try {
    const cap = new URLSearchParams(location.search).get("oc_cap");
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const capQuery = cap ? "?oc_cap=" + encodeURIComponent(cap) : "";
    const ws = new WebSocket(proto + "://" + location.host + ${JSON.stringify(exports.CANVAS_WS_PATH)} + capQuery);
    ws.onmessage = (ev) => {
      if (String(ev.data || "") === "reload") location.reload();
    };
  } catch {}
})();
</script>
`.trim();
    const idx = (0, string_coerce_js_1.lowercasePreservingWhitespace)(html).lastIndexOf("</body>");
    if (idx >= 0) {
        return `${html.slice(0, idx)}\n${snippet}\n${html.slice(idx)}`;
    }
    return `${html}\n${snippet}\n`;
}
async function handleA2uiHttpRequest(req, res) {
    const urlRaw = req.url;
    if (!urlRaw) {
        return false;
    }
    const url = new URL(urlRaw, "http://localhost");
    const basePath = url.pathname === exports.A2UI_PATH || url.pathname.startsWith(`${exports.A2UI_PATH}/`) ? exports.A2UI_PATH : undefined;
    if (!basePath) {
        return false;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
        res.statusCode = 405;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Method Not Allowed");
        return true;
    }
    const a2uiRootReal = await resolveA2uiRootReal();
    if (!a2uiRootReal) {
        res.statusCode = 503;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("A2UI assets not found");
        return true;
    }
    const rel = url.pathname.slice(basePath.length);
    const result = await (0, file_resolver_js_1.resolveFileWithinRoot)(a2uiRootReal, rel || "/");
    if (!result) {
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("not found");
        return true;
    }
    try {
        const lower = (0, string_coerce_js_1.lowercasePreservingWhitespace)(result.realPath);
        const mime = lower.endsWith(".html") || lower.endsWith(".htm")
            ? "text/html"
            : ((await (0, mime_js_1.detectMime)({ filePath: result.realPath })) ?? "application/octet-stream");
        res.setHeader("Cache-Control", "no-store");
        if (req.method === "HEAD") {
            res.setHeader("Content-Type", mime === "text/html" ? "text/html; charset=utf-8" : mime);
            res.end();
            return true;
        }
        if (mime === "text/html") {
            const buf = await result.handle.readFile({ encoding: "utf8" });
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.end(injectCanvasLiveReload(buf));
            return true;
        }
        res.setHeader("Content-Type", mime);
        res.end(await result.handle.readFile());
        return true;
    }
    finally {
        await result.handle.close().catch(() => { });
    }
}
