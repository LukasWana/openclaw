"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runGmailSetup = runGmailSetup;
exports.runGmailService = runGmailService;
const node_child_process_1 = require("node:child_process");
const command_format_js_1 = require("../cli/command-format.js");
const config_js_1 = require("../config/config.js");
const exec_js_1 = require("../process/exec.js");
const runtime_js_1 = require("../runtime.js");
const utils_js_1 = require("../utils.js");
const gmail_setup_utils_js_1 = require("./gmail-setup-utils.js");
const gmail_js_1 = require("./gmail.js");
const DEFAULT_GMAIL_TOPIC_IAM_MEMBER = "serviceAccount:gmail-api-push@system.gserviceaccount.com";
async function runGmailSetup(opts) {
    await (0, gmail_setup_utils_js_1.ensureDependency)("gcloud", ["--cask", "gcloud-cli"]);
    await (0, gmail_setup_utils_js_1.ensureDependency)("gog", ["gogcli"]);
    if (opts.tailscale !== "off" && !opts.pushEndpoint) {
        await (0, gmail_setup_utils_js_1.ensureDependency)("tailscale", ["tailscale"]);
    }
    await (0, gmail_setup_utils_js_1.ensureGcloudAuth)();
    const configSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (!configSnapshot.valid) {
        throw new Error(`Config invalid: ${config_js_1.CONFIG_PATH}`);
    }
    const baseConfig = configSnapshot.config;
    const hooksPath = (0, gmail_js_1.normalizeHooksPath)(baseConfig.hooks?.path);
    const hookToken = opts.hookToken ?? baseConfig.hooks?.token ?? (0, gmail_js_1.generateHookToken)();
    const pushToken = opts.pushToken ?? baseConfig.hooks?.gmail?.pushToken ?? (0, gmail_js_1.generateHookToken)();
    const topicInput = opts.topic ?? baseConfig.hooks?.gmail?.topic ?? gmail_js_1.DEFAULT_GMAIL_TOPIC;
    const parsedTopic = (0, gmail_js_1.parseTopicPath)(topicInput);
    const topicName = parsedTopic?.topicName ?? topicInput;
    const projectId = opts.project ?? parsedTopic?.projectId ?? (await (0, gmail_setup_utils_js_1.resolveProjectIdFromGogCredentials)());
    // Gmail watch requires the Pub/Sub topic to live in the OAuth client project.
    if (!projectId) {
        throw new Error("GCP project id required (use --project or ensure gog credentials are available)");
    }
    const topicPath = (0, gmail_js_1.buildTopicPath)(projectId, topicName);
    const subscription = opts.subscription ?? gmail_js_1.DEFAULT_GMAIL_SUBSCRIPTION;
    const label = opts.label ?? gmail_js_1.DEFAULT_GMAIL_LABEL;
    const hookUrl = opts.hookUrl ??
        baseConfig.hooks?.gmail?.hookUrl ??
        (0, gmail_js_1.buildDefaultHookUrl)(hooksPath, (0, config_js_1.resolveGatewayPort)(baseConfig));
    const serveBind = opts.bind ?? gmail_js_1.DEFAULT_GMAIL_SERVE_BIND;
    const servePort = opts.port ?? gmail_js_1.DEFAULT_GMAIL_SERVE_PORT;
    const configuredServePath = opts.path ?? baseConfig.hooks?.gmail?.serve?.path;
    const configuredTailscaleTarget = opts.tailscaleTarget ?? baseConfig.hooks?.gmail?.tailscale?.target;
    const normalizedServePath = typeof configuredServePath === "string" && configuredServePath.trim().length > 0
        ? (0, gmail_js_1.normalizeServePath)(configuredServePath)
        : gmail_js_1.DEFAULT_GMAIL_SERVE_PATH;
    const normalizedTailscaleTarget = typeof configuredTailscaleTarget === "string" && configuredTailscaleTarget.trim().length > 0
        ? configuredTailscaleTarget.trim()
        : undefined;
    const includeBody = opts.includeBody ?? true;
    const maxBytes = opts.maxBytes ?? gmail_js_1.DEFAULT_GMAIL_MAX_BYTES;
    const renewEveryMinutes = opts.renewEveryMinutes ?? gmail_js_1.DEFAULT_GMAIL_RENEW_MINUTES;
    const tailscaleMode = opts.tailscale ?? "funnel";
    // Tailscale strips the path before proxying; keep a public path while gog
    // listens on "/" whenever Tailscale is enabled.
    const servePath = (0, gmail_js_1.normalizeServePath)(tailscaleMode !== "off" && !normalizedTailscaleTarget ? "/" : normalizedServePath);
    const tailscalePath = (0, gmail_js_1.normalizeServePath)(opts.tailscalePath ??
        baseConfig.hooks?.gmail?.tailscale?.path ??
        (tailscaleMode !== "off" ? normalizedServePath : servePath));
    await (0, gmail_setup_utils_js_1.runGcloud)(["config", "set", "project", projectId, "--quiet"]);
    await (0, gmail_setup_utils_js_1.runGcloud)([
        "services",
        "enable",
        "gmail.googleapis.com",
        "pubsub.googleapis.com",
        "--project",
        projectId,
        "--quiet",
    ]);
    await (0, gmail_setup_utils_js_1.ensureTopic)(projectId, topicName);
    await (0, gmail_setup_utils_js_1.runGcloud)([
        "pubsub",
        "topics",
        "add-iam-policy-binding",
        topicName,
        "--project",
        projectId,
        "--member",
        DEFAULT_GMAIL_TOPIC_IAM_MEMBER,
        "--role",
        "roles/pubsub.publisher",
        "--quiet",
    ]);
    const pushEndpoint = opts.pushEndpoint
        ? opts.pushEndpoint
        : await (0, gmail_setup_utils_js_1.ensureTailscaleEndpoint)({
            mode: tailscaleMode,
            path: tailscalePath,
            port: servePort,
            target: normalizedTailscaleTarget,
            token: pushToken,
        });
    if (!pushEndpoint) {
        throw new Error("push endpoint required (set --push-endpoint)");
    }
    await (0, gmail_setup_utils_js_1.ensureSubscription)(projectId, subscription, topicName, pushEndpoint);
    await startGmailWatch({
        account: opts.account,
        label,
        topic: topicPath,
    }, true);
    const nextConfig = {
        ...baseConfig,
        hooks: {
            ...baseConfig.hooks,
            enabled: true,
            path: hooksPath,
            token: hookToken,
            presets: (0, gmail_js_1.mergeHookPresets)(baseConfig.hooks?.presets, "gmail"),
            gmail: {
                ...baseConfig.hooks?.gmail,
                account: opts.account,
                label,
                topic: topicPath,
                subscription,
                pushToken,
                hookUrl,
                includeBody,
                maxBytes,
                renewEveryMinutes,
                serve: {
                    ...baseConfig.hooks?.gmail?.serve,
                    bind: serveBind,
                    port: servePort,
                    path: servePath,
                },
                tailscale: {
                    ...baseConfig.hooks?.gmail?.tailscale,
                    mode: tailscaleMode,
                    path: tailscalePath,
                    target: normalizedTailscaleTarget,
                },
            },
        },
    };
    const validated = (0, config_js_1.validateConfigObjectWithPlugins)(nextConfig);
    if (!validated.ok) {
        throw new Error(`Config validation failed: ${validated.issues[0]?.message ?? "invalid"}`);
    }
    await (0, config_js_1.writeConfigFile)(validated.config);
    const summary = {
        projectId,
        topic: topicPath,
        subscription,
        pushEndpoint,
        hookUrl,
        hookToken,
        pushToken,
        serve: {
            bind: serveBind,
            port: servePort,
            path: servePath,
        },
    };
    if (opts.json) {
        runtime_js_1.defaultRuntime.writeJson(summary);
        return;
    }
    runtime_js_1.defaultRuntime.log("Gmail hooks configured:");
    runtime_js_1.defaultRuntime.log(`- project: ${projectId}`);
    runtime_js_1.defaultRuntime.log(`- topic: ${topicPath}`);
    runtime_js_1.defaultRuntime.log(`- subscription: ${subscription}`);
    runtime_js_1.defaultRuntime.log(`- push endpoint: ${pushEndpoint}`);
    runtime_js_1.defaultRuntime.log(`- hook url: ${hookUrl}`);
    runtime_js_1.defaultRuntime.log(`- config: ${(0, utils_js_1.displayPath)(config_js_1.CONFIG_PATH)}`);
    runtime_js_1.defaultRuntime.log(`Next: ${(0, command_format_js_1.formatCliCommand)("openclaw webhooks gmail run")}`);
}
async function runGmailService(opts) {
    await (0, gmail_setup_utils_js_1.ensureDependency)("gog", ["gogcli"]);
    const config = (0, config_js_1.loadConfig)();
    const overrides = {
        account: opts.account,
        topic: opts.topic,
        subscription: opts.subscription,
        label: opts.label,
        hookToken: opts.hookToken,
        pushToken: opts.pushToken,
        hookUrl: opts.hookUrl,
        serveBind: opts.bind,
        servePort: opts.port,
        servePath: opts.path,
        includeBody: opts.includeBody,
        maxBytes: opts.maxBytes,
        renewEveryMinutes: opts.renewEveryMinutes,
        tailscaleMode: opts.tailscale,
        tailscalePath: opts.tailscalePath,
        tailscaleTarget: opts.tailscaleTarget,
    };
    const resolved = (0, gmail_js_1.resolveGmailHookRuntimeConfig)(config, overrides);
    if (!resolved.ok) {
        throw new Error(resolved.error);
    }
    const runtimeConfig = resolved.value;
    if (runtimeConfig.tailscale.mode !== "off") {
        await (0, gmail_setup_utils_js_1.ensureDependency)("tailscale", ["tailscale"]);
        await (0, gmail_setup_utils_js_1.ensureTailscaleEndpoint)({
            mode: runtimeConfig.tailscale.mode,
            path: runtimeConfig.tailscale.path,
            port: runtimeConfig.serve.port,
            target: runtimeConfig.tailscale.target,
        });
    }
    await startGmailWatch(runtimeConfig);
    let shuttingDown = false;
    let child = spawnGogServe(runtimeConfig);
    const renewMs = runtimeConfig.renewEveryMinutes * 60000;
    const renewTimer = setInterval(() => {
        void startGmailWatch(runtimeConfig);
    }, renewMs);
    const detachSignals = () => {
        process.off("SIGINT", shutdown);
        process.off("SIGTERM", shutdown);
    };
    const shutdown = () => {
        if (shuttingDown) {
            return;
        }
        shuttingDown = true;
        detachSignals();
        clearInterval(renewTimer);
        child.kill("SIGTERM");
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    child.on("exit", () => {
        if (shuttingDown) {
            detachSignals();
            return;
        }
        runtime_js_1.defaultRuntime.log("gog watch serve exited; restarting in 2s");
        setTimeout(() => {
            if (shuttingDown) {
                return;
            }
            child = spawnGogServe(runtimeConfig);
        }, 2000);
    });
}
function spawnGogServe(cfg) {
    const args = (0, gmail_js_1.buildGogWatchServeArgs)(cfg);
    runtime_js_1.defaultRuntime.log(`Starting gog ${(0, gmail_js_1.buildGogWatchServeLogArgs)(cfg).join(" ")}`);
    return (0, node_child_process_1.spawn)("gog", args, { stdio: "inherit" });
}
async function startGmailWatch(cfg, fatal = false) {
    const args = ["gog", ...(0, gmail_js_1.buildGogWatchStartArgs)(cfg)];
    const result = await (0, exec_js_1.runCommandWithTimeout)(args, { timeoutMs: 120000 });
    if (result.code !== 0) {
        const message = result.stderr || result.stdout || "gog watch start failed";
        if (fatal) {
            throw new Error(message);
        }
        runtime_js_1.defaultRuntime.error(message);
    }
}
