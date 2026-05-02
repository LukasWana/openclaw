"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerWebhooksCli = registerWebhooksCli;
const globals_js_1 = require("../globals.js");
const gmail_ops_js_1 = require("../hooks/gmail-ops.js");
const gmail_js_1 = require("../hooks/gmail.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
function registerWebhooksCli(program) {
    const webhooks = program
        .command("webhooks")
        .description("Webhook helpers and integrations")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/webhooks", "docs.openclaw.ai/cli/webhooks")}\n`);
    const gmail = webhooks.command("gmail").description("Gmail Pub/Sub hooks (via gogcli)");
    gmail
        .command("setup")
        .description("Configure Gmail watch + Pub/Sub + OpenClaw hooks")
        .requiredOption("--account <email>", "Gmail account to watch")
        .option("--project <id>", "GCP project id (OAuth client owner)")
        .option("--topic <name>", "Pub/Sub topic name", gmail_js_1.DEFAULT_GMAIL_TOPIC)
        .option("--subscription <name>", "Pub/Sub subscription name", gmail_js_1.DEFAULT_GMAIL_SUBSCRIPTION)
        .option("--label <label>", "Gmail label to watch", gmail_js_1.DEFAULT_GMAIL_LABEL)
        .option("--hook-url <url>", "OpenClaw hook URL")
        .option("--hook-token <token>", "OpenClaw hook token")
        .option("--push-token <token>", "Push token for gog watch serve")
        .option("--bind <host>", "gog watch serve bind host", gmail_js_1.DEFAULT_GMAIL_SERVE_BIND)
        .option("--port <port>", "gog watch serve port", String(gmail_js_1.DEFAULT_GMAIL_SERVE_PORT))
        .option("--path <path>", "gog watch serve path", gmail_js_1.DEFAULT_GMAIL_SERVE_PATH)
        .option("--include-body", "Include email body snippets", true)
        .option("--max-bytes <n>", "Max bytes for body snippets", String(gmail_js_1.DEFAULT_GMAIL_MAX_BYTES))
        .option("--renew-minutes <n>", "Renew watch every N minutes", String(gmail_js_1.DEFAULT_GMAIL_RENEW_MINUTES))
        .option("--tailscale <mode>", "Expose push endpoint via tailscale (funnel|serve|off)", "funnel")
        .option("--tailscale-path <path>", "Path for tailscale serve/funnel")
        .option("--tailscale-target <target>", "Tailscale serve/funnel target (port, host:port, or URL)")
        .option("--push-endpoint <url>", "Explicit Pub/Sub push endpoint")
        .option("--json", "Output JSON summary", false)
        .action(async (opts) => {
        try {
            const parsed = parseGmailSetupOptions(opts);
            await (0, gmail_ops_js_1.runGmailSetup)(parsed);
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    gmail
        .command("run")
        .description("Run gog watch serve + auto-renew loop")
        .option("--account <email>", "Gmail account to watch")
        .option("--topic <topic>", "Pub/Sub topic path (projects/.../topics/..)")
        .option("--subscription <name>", "Pub/Sub subscription name")
        .option("--label <label>", "Gmail label to watch")
        .option("--hook-url <url>", "OpenClaw hook URL")
        .option("--hook-token <token>", "OpenClaw hook token")
        .option("--push-token <token>", "Push token for gog watch serve")
        .option("--bind <host>", "gog watch serve bind host")
        .option("--port <port>", "gog watch serve port")
        .option("--path <path>", "gog watch serve path")
        .option("--include-body", "Include email body snippets")
        .option("--max-bytes <n>", "Max bytes for body snippets")
        .option("--renew-minutes <n>", "Renew watch every N minutes")
        .option("--tailscale <mode>", "Expose push endpoint via tailscale (funnel|serve|off)")
        .option("--tailscale-path <path>", "Path for tailscale serve/funnel")
        .option("--tailscale-target <target>", "Tailscale serve/funnel target (port, host:port, or URL)")
        .action(async (opts) => {
        try {
            const parsed = parseGmailRunOptions(opts);
            await (0, gmail_ops_js_1.runGmailService)(parsed);
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
}
function parseGmailSetupOptions(raw) {
    const accountRaw = raw.account;
    const account = (0, string_coerce_js_1.normalizeOptionalString)(accountRaw) ?? "";
    if (!account) {
        throw new Error("--account is required");
    }
    const common = parseGmailCommonOptions(raw);
    return {
        account,
        project: (0, string_coerce_js_1.normalizeOptionalString)(raw.project),
        ...gmailOptionsFromCommon(common),
        pushEndpoint: (0, string_coerce_js_1.normalizeOptionalString)(raw.pushEndpoint),
        json: Boolean(raw.json),
    };
}
function parseGmailRunOptions(raw) {
    const common = parseGmailCommonOptions(raw);
    return {
        account: (0, string_coerce_js_1.normalizeOptionalString)(raw.account),
        ...gmailOptionsFromCommon(common),
    };
}
function parseGmailCommonOptions(raw) {
    return {
        topic: (0, string_coerce_js_1.normalizeOptionalString)(raw.topic),
        subscription: (0, string_coerce_js_1.normalizeOptionalString)(raw.subscription),
        label: (0, string_coerce_js_1.normalizeOptionalString)(raw.label),
        hookUrl: (0, string_coerce_js_1.normalizeOptionalString)(raw.hookUrl),
        hookToken: (0, string_coerce_js_1.normalizeOptionalString)(raw.hookToken),
        pushToken: (0, string_coerce_js_1.normalizeOptionalString)(raw.pushToken),
        bind: (0, string_coerce_js_1.normalizeOptionalString)(raw.bind),
        port: numberOption(raw.port),
        path: (0, string_coerce_js_1.normalizeOptionalString)(raw.path),
        includeBody: booleanOption(raw.includeBody),
        maxBytes: numberOption(raw.maxBytes),
        renewEveryMinutes: numberOption(raw.renewMinutes),
        tailscaleRaw: (0, string_coerce_js_1.normalizeOptionalString)(raw.tailscale),
        tailscalePath: (0, string_coerce_js_1.normalizeOptionalString)(raw.tailscalePath),
        tailscaleTarget: (0, string_coerce_js_1.normalizeOptionalString)(raw.tailscaleTarget),
    };
}
function gmailOptionsFromCommon(common) {
    return {
        topic: common.topic,
        subscription: common.subscription,
        label: common.label,
        hookUrl: common.hookUrl,
        hookToken: common.hookToken,
        pushToken: common.pushToken,
        bind: common.bind,
        port: common.port,
        path: common.path,
        includeBody: common.includeBody,
        maxBytes: common.maxBytes,
        renewEveryMinutes: common.renewEveryMinutes,
        tailscale: common.tailscaleRaw,
        tailscalePath: common.tailscalePath,
        tailscaleTarget: common.tailscaleTarget,
    };
}
function numberOption(value) {
    if (value === undefined || value === null) {
        return undefined;
    }
    const n = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(n) || n <= 0) {
        return undefined;
    }
    return Math.floor(n);
}
function booleanOption(value) {
    if (value === undefined || value === null) {
        return undefined;
    }
    return Boolean(value);
}
