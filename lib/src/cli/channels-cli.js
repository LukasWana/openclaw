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
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerChannelsCli = registerChannelsCli;
const globals_js_1 = require("../globals.js");
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const channel_auth_js_1 = require("./channel-auth.js");
const channel_options_js_1 = require("./channel-options.js");
const cli_utils_js_1 = require("./cli-utils.js");
const command_options_js_1 = require("./command-options.js");
const help_format_js_1 = require("./help-format.js");
const optionNamesAdd = [
    "channel",
    "account",
    "name",
    "token",
    "privateKey",
    "tokenFile",
    "botToken",
    "appToken",
    "signalNumber",
    "cliPath",
    "dbPath",
    "service",
    "region",
    "authDir",
    "httpUrl",
    "httpHost",
    "httpPort",
    "webhookPath",
    "webhookUrl",
    "audienceType",
    "audience",
    "useEnv",
    "homeserver",
    "userId",
    "accessToken",
    "password",
    "deviceName",
    "initialSyncLimit",
    "ship",
    "url",
    "relayUrls",
    "code",
    "groupChannels",
    "dmAllowlist",
    "autoDiscoverChannels",
];
const optionNamesRemove = ["channel", "account", "delete"];
function runChannelsCommand(action) {
    return (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, action);
}
function runChannelsCommandWithDanger(action, label) {
    return (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, action, (err) => {
        runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(`${label}: ${String(err)}`));
        runtime_js_1.defaultRuntime.exit(1);
    });
}
function registerChannelsCli(program) {
    const channelNames = (0, channel_options_js_1.formatCliChannelOptions)();
    const channels = program
        .command("channels")
        .description("Manage connected chat channels and accounts")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        ["openclaw channels list", "List configured channels and auth profiles."],
        ["openclaw channels status --probe", "Run channel status checks and probes."],
        [
            "openclaw channels add --channel telegram --token <token>",
            "Add or update a channel account non-interactively.",
        ],
        ["openclaw channels login --channel whatsapp", "Link a WhatsApp Web account."],
    ])}\n\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/channels", "docs.openclaw.ai/cli/channels")}\n`);
    channels
        .command("list")
        .description("List configured channels + auth profiles")
        .option("--no-usage", "Skip model provider usage/quota snapshots")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await runChannelsCommand(async () => {
            const { channelsListCommand } = await Promise.resolve().then(() => __importStar(require("../commands/channels.js")));
            await channelsListCommand(opts, runtime_js_1.defaultRuntime);
        });
    });
    channels
        .command("status")
        .description("Show gateway channel status (use status --deep for local)")
        .option("--probe", "Probe channel credentials", false)
        .option("--timeout <ms>", "Timeout in ms", "10000")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await runChannelsCommand(async () => {
            const { channelsStatusCommand } = await Promise.resolve().then(() => __importStar(require("../commands/channels.js")));
            await channelsStatusCommand(opts, runtime_js_1.defaultRuntime);
        });
    });
    channels
        .command("capabilities")
        .description("Show provider capabilities (intents/scopes + supported features)")
        .option("--channel <name>", `Channel (${(0, channel_options_js_1.formatCliChannelOptions)(["all"])})`)
        .option("--account <id>", "Account id (only with --channel)")
        .option("--target <dest>", "Channel target for permission audit (Discord channel:<id>)")
        .option("--timeout <ms>", "Timeout in ms", "10000")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await runChannelsCommand(async () => {
            const { channelsCapabilitiesCommand } = await Promise.resolve().then(() => __importStar(require("../commands/channels.js")));
            await channelsCapabilitiesCommand(opts, runtime_js_1.defaultRuntime);
        });
    });
    channels
        .command("resolve")
        .description("Resolve channel/user names to IDs")
        .argument("<entries...>", "Entries to resolve (names or ids)")
        .option("--channel <name>", `Channel (${channelNames})`)
        .option("--account <id>", "Account id (accountId)")
        .option("--kind <kind>", "Target kind (auto|user|group)", "auto")
        .option("--json", "Output JSON", false)
        .action(async (entries, opts) => {
        await runChannelsCommand(async () => {
            const { channelsResolveCommand } = await Promise.resolve().then(() => __importStar(require("../commands/channels.js")));
            await channelsResolveCommand({
                channel: opts.channel,
                account: opts.account,
                kind: opts.kind,
                json: Boolean(opts.json),
                entries: Array.isArray(entries) ? entries : [String(entries)],
            }, runtime_js_1.defaultRuntime);
        });
    });
    channels
        .command("logs")
        .description("Show recent channel logs from the gateway log file")
        .option("--channel <name>", `Channel (${(0, channel_options_js_1.formatCliChannelOptions)(["all"])})`, "all")
        .option("--lines <n>", "Number of lines (default: 200)", "200")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await runChannelsCommand(async () => {
            const { channelsLogsCommand } = await Promise.resolve().then(() => __importStar(require("../commands/channels.js")));
            await channelsLogsCommand(opts, runtime_js_1.defaultRuntime);
        });
    });
    channels
        .command("add")
        .description("Add or update a channel account")
        .option("--channel <name>", `Channel (${channelNames})`)
        .option("--account <id>", "Account id (default when omitted)")
        .option("--name <name>", "Display name for this account")
        .option("--token <token>", "Bot token (Telegram/Discord)")
        .option("--private-key <key>", "Nostr private key (nsec... or hex)")
        .option("--token-file <path>", "Bot token file (Telegram)")
        .option("--bot-token <token>", "Slack bot token (xoxb-...)")
        .option("--app-token <token>", "Slack app token (xapp-...)")
        .option("--signal-number <e164>", "Signal account number (E.164)")
        .option("--cli-path <path>", "CLI path (signal-cli or imsg)")
        .option("--db-path <path>", "iMessage database path")
        .option("--service <service>", "iMessage service (imessage|sms|auto)")
        .option("--region <region>", "iMessage region (for SMS)")
        .option("--auth-dir <path>", "WhatsApp auth directory override")
        .option("--http-url <url>", "Signal HTTP daemon base URL")
        .option("--http-host <host>", "Signal HTTP host")
        .option("--http-port <port>", "Signal HTTP port")
        .option("--webhook-path <path>", "Webhook path (Google Chat/BlueBubbles)")
        .option("--webhook-url <url>", "Google Chat webhook URL")
        .option("--audience-type <type>", "Google Chat audience type (app-url|project-number)")
        .option("--audience <value>", "Google Chat audience value (app URL or project number)")
        .option("--homeserver <url>", "Matrix homeserver URL")
        .option("--user-id <id>", "Matrix user ID")
        .option("--access-token <token>", "Matrix access token")
        .option("--password <password>", "Matrix password")
        .option("--device-name <name>", "Matrix device name")
        .option("--initial-sync-limit <n>", "Matrix initial sync limit")
        .option("--ship <ship>", "Tlon ship name (~sampel-palnet)")
        .option("--url <url>", "Tlon ship URL")
        .option("--relay-urls <list>", "Nostr relay URLs (comma-separated)")
        .option("--code <code>", "Tlon login code")
        .option("--group-channels <list>", "Tlon group channels (comma-separated)")
        .option("--dm-allowlist <list>", "Tlon DM allowlist (comma-separated ships)")
        .option("--auto-discover-channels", "Tlon auto-discover group channels")
        .option("--no-auto-discover-channels", "Disable Tlon auto-discovery")
        .option("--use-env", "Use env token (default account only)", false)
        .action(async (opts, command) => {
        await runChannelsCommand(async () => {
            const { channelsAddCommand } = await Promise.resolve().then(() => __importStar(require("../commands/channels.js")));
            const hasFlags = (0, command_options_js_1.hasExplicitOptions)(command, optionNamesAdd);
            await channelsAddCommand(opts, runtime_js_1.defaultRuntime, { hasFlags });
        });
    });
    channels
        .command("remove")
        .description("Disable or delete a channel account")
        .option("--channel <name>", `Channel (${channelNames})`)
        .option("--account <id>", "Account id (default when omitted)")
        .option("--delete", "Delete config entries (no prompt)", false)
        .action(async (opts, command) => {
        await runChannelsCommand(async () => {
            const { channelsRemoveCommand } = await Promise.resolve().then(() => __importStar(require("../commands/channels.js")));
            const hasFlags = (0, command_options_js_1.hasExplicitOptions)(command, optionNamesRemove);
            await channelsRemoveCommand(opts, runtime_js_1.defaultRuntime, { hasFlags });
        });
    });
    channels
        .command("login")
        .description("Link a channel account (if supported)")
        .option("--channel <channel>", "Channel alias (auto when only one is configured)")
        .option("--account <id>", "Account id (accountId)")
        .option("--verbose", "Verbose connection logs", false)
        .action(async (opts) => {
        await runChannelsCommandWithDanger(async () => {
            await (0, channel_auth_js_1.runChannelLogin)({
                channel: opts.channel,
                account: opts.account,
                verbose: Boolean(opts.verbose),
            }, runtime_js_1.defaultRuntime);
        }, "Channel login failed");
    });
    channels
        .command("logout")
        .description("Log out of a channel session (if supported)")
        .option("--channel <channel>", "Channel alias (auto when only one is configured)")
        .option("--account <id>", "Account id (accountId)")
        .action(async (opts) => {
        await runChannelsCommandWithDanger(async () => {
            await (0, channel_auth_js_1.runChannelLogout)({
                channel: opts.channel,
                account: opts.account,
            }, runtime_js_1.defaultRuntime);
        }, "Channel logout failed");
    });
}
