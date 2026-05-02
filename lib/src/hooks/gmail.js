"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_HOOKS_PATH = exports.DEFAULT_GMAIL_RENEW_MINUTES = exports.DEFAULT_GMAIL_MAX_BYTES = exports.DEFAULT_GMAIL_SERVE_PATH = exports.DEFAULT_GMAIL_SERVE_PORT = exports.DEFAULT_GMAIL_SERVE_BIND = exports.DEFAULT_GMAIL_SUBSCRIPTION = exports.DEFAULT_GMAIL_TOPIC = exports.DEFAULT_GMAIL_LABEL = void 0;
exports.generateHookToken = generateHookToken;
exports.mergeHookPresets = mergeHookPresets;
exports.normalizeHooksPath = normalizeHooksPath;
exports.normalizeServePath = normalizeServePath;
exports.buildDefaultHookUrl = buildDefaultHookUrl;
exports.resolveGmailHookRuntimeConfig = resolveGmailHookRuntimeConfig;
exports.buildGogWatchStartArgs = buildGogWatchStartArgs;
exports.buildGogWatchServeArgs = buildGogWatchServeArgs;
exports.buildGogWatchServeLogArgs = buildGogWatchServeLogArgs;
exports.buildTopicPath = buildTopicPath;
exports.parseTopicPath = parseTopicPath;
const node_crypto_1 = require("node:crypto");
const config_js_1 = require("../config/config.js");
exports.DEFAULT_GMAIL_LABEL = "INBOX";
exports.DEFAULT_GMAIL_TOPIC = "gog-gmail-watch";
exports.DEFAULT_GMAIL_SUBSCRIPTION = "gog-gmail-watch-push";
exports.DEFAULT_GMAIL_SERVE_BIND = "127.0.0.1";
exports.DEFAULT_GMAIL_SERVE_PORT = 8788;
exports.DEFAULT_GMAIL_SERVE_PATH = "/gmail-pubsub";
exports.DEFAULT_GMAIL_MAX_BYTES = 20000;
exports.DEFAULT_GMAIL_RENEW_MINUTES = 12 * 60;
exports.DEFAULT_HOOKS_PATH = "/hooks";
const GMAIL_WATCH_SENSITIVE_FLAGS = new Set(["--token", "--hook-url", "--hook-token"]);
function generateHookToken(bytes = 24) {
    return (0, node_crypto_1.randomBytes)(bytes).toString("hex");
}
function mergeHookPresets(existing, preset) {
    const next = new Set((existing ?? []).map((item) => item.trim()).filter(Boolean));
    next.add(preset);
    return Array.from(next);
}
function normalizeHooksPath(raw) {
    const base = raw?.trim() || exports.DEFAULT_HOOKS_PATH;
    if (base === "/") {
        return exports.DEFAULT_HOOKS_PATH;
    }
    const withSlash = base.startsWith("/") ? base : `/${base}`;
    return withSlash.replace(/\/+$/, "");
}
function normalizeServePath(raw) {
    const base = raw?.trim() || exports.DEFAULT_GMAIL_SERVE_PATH;
    // Tailscale funnel/serve strips the set-path prefix before proxying.
    // To accept requests at /<path> externally, gog must listen on "/".
    if (base === "/") {
        return "/";
    }
    const withSlash = base.startsWith("/") ? base : `/${base}`;
    return withSlash.replace(/\/+$/, "");
}
function buildDefaultHookUrl(hooksPath, port = config_js_1.DEFAULT_GATEWAY_PORT) {
    const basePath = normalizeHooksPath(hooksPath);
    const baseUrl = `http://127.0.0.1:${port}`;
    return joinUrl(baseUrl, `${basePath}/gmail`);
}
function resolveGmailHookRuntimeConfig(cfg, overrides) {
    const hooks = cfg.hooks;
    const gmail = hooks?.gmail;
    const hookToken = overrides.hookToken ?? hooks?.token ?? "";
    if (!hookToken) {
        return { ok: false, error: "hooks.token missing (needed for gmail hook)" };
    }
    const account = overrides.account ?? gmail?.account ?? "";
    if (!account) {
        return { ok: false, error: "gmail account required" };
    }
    const topic = overrides.topic ?? gmail?.topic ?? "";
    if (!topic) {
        return { ok: false, error: "gmail topic required" };
    }
    const subscription = overrides.subscription ?? gmail?.subscription ?? exports.DEFAULT_GMAIL_SUBSCRIPTION;
    const pushToken = overrides.pushToken ?? gmail?.pushToken ?? "";
    if (!pushToken) {
        return { ok: false, error: "gmail push token required" };
    }
    const hookUrl = overrides.hookUrl ??
        gmail?.hookUrl ??
        buildDefaultHookUrl(hooks?.path, (0, config_js_1.resolveGatewayPort)(cfg));
    const includeBody = overrides.includeBody ?? gmail?.includeBody ?? true;
    const maxBytesRaw = overrides.maxBytes ?? gmail?.maxBytes;
    const maxBytes = typeof maxBytesRaw === "number" && Number.isFinite(maxBytesRaw) && maxBytesRaw > 0
        ? Math.floor(maxBytesRaw)
        : exports.DEFAULT_GMAIL_MAX_BYTES;
    const renewEveryMinutesRaw = overrides.renewEveryMinutes ?? gmail?.renewEveryMinutes;
    const renewEveryMinutes = typeof renewEveryMinutesRaw === "number" &&
        Number.isFinite(renewEveryMinutesRaw) &&
        renewEveryMinutesRaw > 0
        ? Math.floor(renewEveryMinutesRaw)
        : exports.DEFAULT_GMAIL_RENEW_MINUTES;
    const serveBind = overrides.serveBind ?? gmail?.serve?.bind ?? exports.DEFAULT_GMAIL_SERVE_BIND;
    const servePortRaw = overrides.servePort ?? gmail?.serve?.port;
    const servePort = typeof servePortRaw === "number" && Number.isFinite(servePortRaw) && servePortRaw > 0
        ? Math.floor(servePortRaw)
        : exports.DEFAULT_GMAIL_SERVE_PORT;
    const servePathRaw = overrides.servePath ?? gmail?.serve?.path;
    const normalizedServePathRaw = typeof servePathRaw === "string" && servePathRaw.trim().length > 0
        ? normalizeServePath(servePathRaw)
        : exports.DEFAULT_GMAIL_SERVE_PATH;
    const tailscaleTargetRaw = overrides.tailscaleTarget ?? gmail?.tailscale?.target;
    const tailscaleMode = overrides.tailscaleMode ?? gmail?.tailscale?.mode ?? "off";
    const tailscaleTarget = tailscaleMode !== "off" &&
        typeof tailscaleTargetRaw === "string" &&
        tailscaleTargetRaw.trim().length > 0
        ? tailscaleTargetRaw.trim()
        : undefined;
    // Tailscale strips the public path before proxying, so listen on "/" when on.
    const servePath = normalizeServePath(tailscaleMode !== "off" && !tailscaleTarget ? "/" : normalizedServePathRaw);
    const tailscalePathRaw = overrides.tailscalePath ?? gmail?.tailscale?.path;
    const tailscalePath = normalizeServePath(tailscaleMode !== "off"
        ? (tailscalePathRaw ?? normalizedServePathRaw)
        : (tailscalePathRaw ?? servePath));
    return {
        ok: true,
        value: {
            account,
            label: overrides.label ?? gmail?.label ?? exports.DEFAULT_GMAIL_LABEL,
            topic,
            subscription,
            pushToken,
            hookToken,
            hookUrl,
            includeBody,
            maxBytes,
            renewEveryMinutes,
            serve: {
                bind: serveBind,
                port: servePort,
                path: servePath,
            },
            tailscale: {
                mode: tailscaleMode,
                path: tailscalePath,
                target: tailscaleTarget,
            },
        },
    };
}
function buildGogWatchStartArgs(cfg) {
    return [
        "gmail",
        "watch",
        "start",
        "--account",
        cfg.account,
        "--label",
        cfg.label,
        "--topic",
        cfg.topic,
    ];
}
function buildGogWatchServeArgs(cfg) {
    const args = [
        "gmail",
        "watch",
        "serve",
        "--account",
        cfg.account,
        "--bind",
        cfg.serve.bind,
        "--port",
        String(cfg.serve.port),
        "--path",
        cfg.serve.path,
        "--token",
        cfg.pushToken,
        "--hook-url",
        cfg.hookUrl,
        "--hook-token",
        cfg.hookToken,
    ];
    if (cfg.includeBody) {
        args.push("--include-body");
    }
    if (cfg.maxBytes > 0) {
        args.push("--max-bytes", String(cfg.maxBytes));
    }
    return args;
}
function buildGogWatchServeLogArgs(cfg) {
    return buildGogWatchServeArgs(cfg).filter((arg, index, args) => !GMAIL_WATCH_SENSITIVE_FLAGS.has(arg) &&
        !GMAIL_WATCH_SENSITIVE_FLAGS.has(args[index - 1] ?? ""));
}
function buildTopicPath(projectId, topicName) {
    return `projects/${projectId}/topics/${topicName}`;
}
function parseTopicPath(topic) {
    const match = topic.trim().match(/^projects\/([^/]+)\/topics\/([^/]+)$/i);
    if (!match) {
        return null;
    }
    return { projectId: match[1] ?? "", topicName: match[2] ?? "" };
}
function joinUrl(base, path) {
    const url = new URL(base);
    const basePath = url.pathname.replace(/\/+$/, "");
    const extra = path.startsWith("/") ? path : `/${path}`;
    url.pathname = `${basePath}${extra}`;
    return url.toString();
}
