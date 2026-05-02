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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCanvasHostHandler = createCanvasHostHandler;
exports.startCanvasHost = startCanvasHost;
const fsSync = __importStar(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_http_1 = __importDefault(require("node:http"));
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const node_timers_1 = require("node:timers");
const chokidar_1 = __importDefault(require("chokidar"));
const ws_1 = require("ws");
const paths_js_1 = require("../config/paths.js");
const env_js_1 = require("../infra/env.js");
const mime_js_1 = require("../media/mime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const a2ui_js_1 = require("./a2ui.js");
const file_resolver_js_1 = require("./file-resolver.js");
function defaultIndexHTML() {
    return `<!doctype html>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>OpenClaw Canvas</title>
<style>
  html, body { height: 100%; margin: 0; background: #000; color: #fff; font: 16px/1.4 -apple-system, BlinkMacSystemFont, system-ui, Segoe UI, Roboto, Helvetica, Arial, sans-serif; }
  .wrap { min-height: 100%; display: grid; place-items: center; padding: 24px; }
  .card { width: min(720px, 100%); background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.10); border-radius: 16px; padding: 18px 18px 14px; }
  .title { display: flex; align-items: baseline; gap: 10px; }
  h1 { margin: 0; font-size: 22px; letter-spacing: 0.2px; }
  .sub { opacity: 0.75; font-size: 13px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 14px; }
  button { appearance: none; border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.10); color: #fff; padding: 10px 12px; border-radius: 12px; font-weight: 600; cursor: pointer; }
  button:active { transform: translateY(1px); }
  .ok { color: #24e08a; }
  .bad { color: #ff5c5c; }
  .log { margin-top: 14px; opacity: 0.85; font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace; white-space: pre-wrap; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.08); padding: 10px; border-radius: 12px; }
</style>
<div class="wrap">
  <div class="card">
    <div class="title">
      <h1>OpenClaw Canvas</h1>
      <div class="sub">Interactive test page (auto-reload enabled)</div>
    </div>

    <div class="row">
      <button id="btn-hello">Hello</button>
      <button id="btn-time">Time</button>
      <button id="btn-photo">Photo</button>
      <button id="btn-dalek">Dalek</button>
    </div>

    <div id="status" class="sub" style="margin-top: 10px;"></div>
    <div id="log" class="log">Ready.</div>
  </div>
</div>
<script>
(() => {
  const logEl = document.getElementById("log");
  const statusEl = document.getElementById("status");
  const log = (msg) => { logEl.textContent = String(msg); };

  const hasIOS = () =>
    !!(
      window.webkit &&
      window.webkit.messageHandlers &&
      window.webkit.messageHandlers.openclawCanvasA2UIAction
    );
  const hasAndroid = () =>
    !!(
      (window.openclawCanvasA2UIAction &&
        typeof window.openclawCanvasA2UIAction.postMessage === "function")
    );
  const hasHelper = () => typeof window.openclawSendUserAction === "function";
  const helperReady = hasHelper();
  statusEl.textContent = "";
  statusEl.appendChild(document.createTextNode("Bridge: "));
  const bridgeStatus = document.createElement("span");
  bridgeStatus.className = helperReady ? "ok" : "bad";
  bridgeStatus.textContent = helperReady ? "ready" : "missing";
  statusEl.appendChild(bridgeStatus);
  statusEl.appendChild(
    document.createTextNode(
      " · iOS=" + (hasIOS() ? "yes" : "no") + " · Android=" + (hasAndroid() ? "yes" : "no"),
    ),
  );

  const onStatus = (ev) => {
    const d = ev && ev.detail || {};
    log("Action status: id=" + (d.id || "?") + " ok=" + String(!!d.ok) + (d.error ? (" error=" + d.error) : ""));
  };
  window.addEventListener("openclaw:a2ui-action-status", onStatus);

  function send(name, sourceComponentId) {
    if (!hasHelper()) {
      log("No action bridge found. Ensure you're viewing this on an iOS/Android OpenClaw node canvas.");
      return;
    }
    const sendUserAction =
      typeof window.openclawSendUserAction === "function"
        ? window.openclawSendUserAction
        : undefined;
    const ok = sendUserAction({
      name,
      surfaceId: "main",
      sourceComponentId,
      context: { t: Date.now() },
    });
    log(ok ? ("Sent action: " + name) : ("Failed to send action: " + name));
  }

  document.getElementById("btn-hello").onclick = () => send("hello", "demo.hello");
  document.getElementById("btn-time").onclick = () => send("time", "demo.time");
  document.getElementById("btn-photo").onclick = () => send("photo", "demo.photo");
  document.getElementById("btn-dalek").onclick = () => send("dalek", "demo.dalek");
})();
</script>
`;
}
function isDisabledByEnv() {
    if ((0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_SKIP_CANVAS_HOST)) {
        return true;
    }
    if ((0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_SKIP_CANVAS_HOST)) {
        return true;
    }
    if (process.env.NODE_ENV === "test") {
        return true;
    }
    if (process.env.VITEST) {
        return true;
    }
    return false;
}
function normalizeBasePath(rawPath) {
    const trimmed = (rawPath ?? a2ui_js_1.CANVAS_HOST_PATH).trim();
    const normalized = (0, file_resolver_js_1.normalizeUrlPath)(trimmed || a2ui_js_1.CANVAS_HOST_PATH);
    if (normalized === "/") {
        return "/";
    }
    return normalized.replace(/\/+$/, "");
}
async function prepareCanvasRoot(rootDir) {
    await (0, utils_js_1.ensureDir)(rootDir);
    const rootReal = await promises_1.default.realpath(rootDir);
    try {
        const indexPath = node_path_1.default.join(rootReal, "index.html");
        await promises_1.default.stat(indexPath);
    }
    catch {
        try {
            await promises_1.default.writeFile(node_path_1.default.join(rootReal, "index.html"), defaultIndexHTML(), "utf8");
        }
        catch {
            // ignore; we'll still serve the "missing file" message if needed.
        }
    }
    return rootReal;
}
function resolveDefaultCanvasRoot() {
    const candidates = [node_path_1.default.join((0, paths_js_1.resolveStateDir)(), "canvas")];
    const existing = candidates.find((dir) => {
        try {
            return fsSync.statSync(dir).isDirectory();
        }
        catch {
            return false;
        }
    });
    return existing ?? candidates[0];
}
function resolveDefaultWatchFactory() {
    const importedWatch = chokidar_1.default?.watch;
    if (typeof importedWatch === "function") {
        return importedWatch.bind(chokidar_1.default);
    }
    const require = (0, node_module_1.createRequire)(import.meta.url);
    const runtime = require("chokidar");
    if (runtime && typeof runtime.watch === "function") {
        return runtime.watch.bind(runtime);
    }
    if (runtime?.default && typeof runtime.default.watch === "function") {
        return runtime.default.watch.bind(runtime.default);
    }
    throw new Error("chokidar.watch unavailable");
}
async function createCanvasHostHandler(opts) {
    const basePath = normalizeBasePath(opts.basePath);
    if (isDisabledByEnv() && opts.allowInTests !== true) {
        return {
            rootDir: "",
            basePath,
            handleHttpRequest: async () => false,
            handleUpgrade: () => false,
            close: async () => { },
        };
    }
    const rootDir = (0, utils_js_1.resolveUserPath)(opts.rootDir ?? resolveDefaultCanvasRoot());
    const rootReal = await prepareCanvasRoot(rootDir);
    const liveReload = opts.liveReload !== false;
    const testMode = opts.allowInTests === true;
    const reloadDebounceMs = testMode ? 12 : 75;
    const writeStabilityThresholdMs = testMode ? 12 : 75;
    const writePollIntervalMs = testMode ? 5 : 10;
    const WebSocketServerClass = opts.webSocketServerClass ?? ws_1.WebSocketServer;
    const wss = liveReload ? new WebSocketServerClass({ noServer: true }) : null;
    const sockets = new Set();
    if (wss) {
        wss.on("connection", (ws) => {
            sockets.add(ws);
            ws.on("close", () => sockets.delete(ws));
        });
    }
    let debounce = null;
    const broadcastReload = () => {
        if (!liveReload) {
            return;
        }
        for (const ws of sockets) {
            try {
                ws.send("reload");
            }
            catch {
                // ignore
            }
        }
    };
    const scheduleReload = () => {
        if (debounce) {
            (0, node_timers_1.clearTimeout)(debounce);
        }
        debounce = (0, node_timers_1.setTimeout)(() => {
            debounce = null;
            broadcastReload();
        }, reloadDebounceMs);
        if (!testMode) {
            debounce.unref?.();
        }
    };
    let watcherClosed = false;
    const watchFactory = opts.watchFactory ?? resolveDefaultWatchFactory();
    const watcher = liveReload
        ? watchFactory(rootReal, {
            ignoreInitial: true,
            awaitWriteFinish: {
                stabilityThreshold: writeStabilityThresholdMs,
                pollInterval: writePollIntervalMs,
            },
            usePolling: testMode,
            ignored: [
                /(^|[\\/])\../, // dotfiles
                /(^|[\\/])node_modules([\\/]|$)/,
            ],
        })
        : null;
    watcher?.on("all", () => scheduleReload());
    watcher?.on("error", (err) => {
        if (watcherClosed) {
            return;
        }
        watcherClosed = true;
        opts.runtime.error(`canvasHost watcher error: ${String(err)} (live reload disabled; consider canvasHost.liveReload=false or a smaller canvasHost.root)`);
        void watcher.close().catch(() => { });
    });
    const handleUpgrade = (req, socket, head) => {
        if (!wss) {
            return false;
        }
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname !== a2ui_js_1.CANVAS_WS_PATH) {
            return false;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
            wss.emit("connection", ws, req);
        });
        return true;
    };
    const handleHttpRequest = async (req, res) => {
        const urlRaw = req.url;
        if (!urlRaw) {
            return false;
        }
        try {
            const url = new URL(urlRaw, "http://localhost");
            if (url.pathname === a2ui_js_1.CANVAS_WS_PATH) {
                res.statusCode = liveReload ? 426 : 404;
                res.setHeader("Content-Type", "text/plain; charset=utf-8");
                res.end(liveReload ? "upgrade required" : "not found");
                return true;
            }
            let urlPath = url.pathname;
            if (basePath !== "/") {
                if (urlPath !== basePath && !urlPath.startsWith(`${basePath}/`)) {
                    return false;
                }
                urlPath = urlPath === basePath ? "/" : urlPath.slice(basePath.length) || "/";
            }
            if (req.method !== "GET" && req.method !== "HEAD") {
                res.statusCode = 405;
                res.setHeader("Content-Type", "text/plain; charset=utf-8");
                res.end("Method Not Allowed");
                return true;
            }
            const opened = await (0, file_resolver_js_1.resolveFileWithinRoot)(rootReal, urlPath);
            if (!opened) {
                if (urlPath === "/" || urlPath.endsWith("/")) {
                    res.statusCode = 404;
                    res.setHeader("Content-Type", "text/html; charset=utf-8");
                    res.end(`<!doctype html><meta charset="utf-8" /><title>OpenClaw Canvas</title><pre>Missing file.\nCreate ${rootDir}/index.html</pre>`);
                    return true;
                }
                res.statusCode = 404;
                res.setHeader("Content-Type", "text/plain; charset=utf-8");
                res.end("not found");
                return true;
            }
            const { handle, realPath } = opened;
            let data;
            try {
                data = await handle.readFile();
            }
            finally {
                await handle.close().catch(() => { });
            }
            const lower = (0, string_coerce_js_1.lowercasePreservingWhitespace)(realPath);
            const mime = lower.endsWith(".html") || lower.endsWith(".htm")
                ? "text/html"
                : ((await (0, mime_js_1.detectMime)({ filePath: realPath })) ?? "application/octet-stream");
            res.setHeader("Cache-Control", "no-store");
            if (mime === "text/html") {
                const html = data.toString("utf8");
                res.setHeader("Content-Type", "text/html; charset=utf-8");
                res.end(liveReload ? (0, a2ui_js_1.injectCanvasLiveReload)(html) : html);
                return true;
            }
            res.setHeader("Content-Type", mime);
            res.end(data);
            return true;
        }
        catch (err) {
            opts.runtime.error(`canvasHost request failed: ${String(err)}`);
            res.statusCode = 500;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end("error");
            return true;
        }
    };
    return {
        rootDir,
        basePath,
        handleHttpRequest,
        handleUpgrade,
        close: async () => {
            if (debounce) {
                (0, node_timers_1.clearTimeout)(debounce);
            }
            watcherClosed = true;
            await watcher?.close().catch(() => { });
            for (const ws of sockets) {
                try {
                    ws.terminate?.();
                }
                catch {
                    // ignore
                }
            }
            if (wss) {
                await new Promise((resolve) => wss.close(() => resolve()));
            }
        },
    };
}
async function startCanvasHost(opts) {
    if (isDisabledByEnv() && opts.allowInTests !== true) {
        return { port: 0, rootDir: "", close: async () => { } };
    }
    const handler = opts.handler ??
        (await createCanvasHostHandler({
            runtime: opts.runtime,
            rootDir: opts.rootDir,
            basePath: a2ui_js_1.CANVAS_HOST_PATH,
            allowInTests: opts.allowInTests,
            liveReload: opts.liveReload,
            watchFactory: opts.watchFactory,
            webSocketServerClass: opts.webSocketServerClass,
        }));
    const ownsHandler = opts.ownsHandler ?? opts.handler === undefined;
    const bindHost = (0, string_coerce_js_1.normalizeOptionalString)(opts.listenHost) || "127.0.0.1";
    const server = node_http_1.default.createServer((req, res) => {
        if ((0, string_coerce_js_1.lowercasePreservingWhitespace)(req.headers.upgrade ?? "") === "websocket") {
            return;
        }
        void (async () => {
            if (await (0, a2ui_js_1.handleA2uiHttpRequest)(req, res)) {
                return;
            }
            if (await handler.handleHttpRequest(req, res)) {
                return;
            }
            res.statusCode = 404;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end("Not Found");
        })().catch((err) => {
            opts.runtime.error(`canvasHost request failed: ${String(err)}`);
            res.statusCode = 500;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end("error");
        });
    });
    server.on("upgrade", (req, socket, head) => {
        if (handler.handleUpgrade(req, socket, head)) {
            return;
        }
        socket.destroy();
    });
    const listenPort = typeof opts.port === "number" && Number.isFinite(opts.port) && opts.port > 0 ? opts.port : 0;
    await new Promise((resolve, reject) => {
        const onError = (err) => {
            server.off("listening", onListening);
            reject(err);
        };
        const onListening = () => {
            server.off("error", onError);
            resolve();
        };
        server.once("error", onError);
        server.once("listening", onListening);
        server.listen(listenPort, bindHost);
    });
    const addr = server.address();
    const boundPort = typeof addr === "object" && addr ? addr.port : 0;
    opts.runtime.log(`canvas host listening on http://${bindHost}:${boundPort} (root ${handler.rootDir})`);
    return {
        port: boundPort,
        rootDir: handler.rootDir,
        close: async () => {
            if (ownsHandler) {
                await handler.close();
            }
            await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
        },
    };
}
