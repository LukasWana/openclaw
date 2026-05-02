"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerPairingCli = registerPairingCli;
const index_js_1 = require("../channels/plugins/index.js");
const pairing_js_1 = require("../channels/plugins/pairing.js");
const config_js_1 = require("../config/config.js");
const pairing_labels_js_1 = require("../pairing/pairing-labels.js");
const pairing_store_js_1 = require("../pairing/pairing-store.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const links_js_1 = require("../terminal/links.js");
const table_js_1 = require("../terminal/table.js");
const theme_js_1 = require("../terminal/theme.js");
const command_format_js_1 = require("./command-format.js");
/** Parse channel, allowing extension channels not in core registry. */
function parseChannel(raw, channels) {
    const value = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeStringifiedOptionalString)(raw) ?? "");
    if (!value) {
        throw new Error("Channel required");
    }
    const normalized = (0, index_js_1.normalizeChannelId)(value);
    if (normalized) {
        if (!channels.includes(normalized)) {
            throw new Error(`Channel ${normalized} does not support pairing`);
        }
        return normalized;
    }
    // Allow extension channels: validate format but don't require registry
    if (/^[a-z][a-z0-9_-]{0,63}$/.test(value)) {
        return value;
    }
    throw new Error(`Invalid channel: ${value}`);
}
async function notifyApproved(channel, id) {
    const cfg = (0, config_js_1.loadConfig)();
    await (0, pairing_js_1.notifyPairingApproved)({ channelId: channel, id, cfg });
}
function registerPairingCli(program) {
    const channels = (0, pairing_js_1.listPairingChannels)();
    const pairing = program
        .command("pairing")
        .description("Secure DM pairing (approve inbound requests)")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/pairing", "docs.openclaw.ai/cli/pairing")}\n`);
    pairing
        .command("list")
        .description("List pending pairing requests")
        .option("--channel <channel>", `Channel (${channels.join(", ")})`)
        .option("--account <accountId>", "Account id (for multi-account channels)")
        .argument("[channel]", `Channel (${channels.join(", ")})`)
        .option("--json", "Print JSON", false)
        .action(async (channelArg, opts) => {
        const channelRaw = opts.channel ?? channelArg ?? (channels.length === 1 ? channels[0] : "");
        if (!channelRaw) {
            throw new Error(`Channel required. Use --channel <channel> or pass it as the first argument (expected one of: ${channels.join(", ")})`);
        }
        const channel = parseChannel(channelRaw, channels);
        const accountId = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(opts.account) ?? "";
        const requests = accountId
            ? await (0, pairing_store_js_1.listChannelPairingRequests)(channel, process.env, accountId)
            : await (0, pairing_store_js_1.listChannelPairingRequests)(channel);
        if (opts.json) {
            runtime_js_1.defaultRuntime.writeJson({ channel, requests });
            return;
        }
        if (requests.length === 0) {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted(`No pending ${channel} pairing requests.`));
            return;
        }
        const idLabel = (0, pairing_labels_js_1.resolvePairingIdLabel)(channel);
        const tableWidth = (0, table_js_1.getTerminalTableWidth)();
        runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.heading("Pairing requests")} ${theme_js_1.theme.muted(`(${requests.length})`)}`);
        runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
            width: tableWidth,
            columns: [
                { key: "Code", header: "Code", minWidth: 10 },
                { key: "ID", header: idLabel, minWidth: 12, flex: true },
                { key: "Meta", header: "Meta", minWidth: 8, flex: true },
                { key: "Requested", header: "Requested", minWidth: 12 },
            ],
            rows: requests.map((r) => ({
                Code: r.code,
                ID: r.id,
                Meta: r.meta ? JSON.stringify(r.meta) : "",
                Requested: r.createdAt,
            })),
        }).trimEnd());
    });
    pairing
        .command("approve")
        .description("Approve a pairing code and allow that sender")
        .option("--channel <channel>", `Channel (${channels.join(", ")})`)
        .option("--account <accountId>", "Account id (for multi-account channels)")
        .argument("<codeOrChannel>", "Pairing code (or channel when using 2 args)")
        .argument("[code]", "Pairing code (when channel is passed as the 1st arg)")
        .option("--notify", "Notify the requester on the same channel", false)
        .action(async (codeOrChannel, code, opts) => {
        const defaultChannel = channels.length === 1 ? channels[0] : "";
        const usingExplicitChannel = Boolean(opts.channel);
        const hasPositionalCode = code != null;
        const channelRaw = usingExplicitChannel
            ? opts.channel
            : hasPositionalCode
                ? codeOrChannel
                : defaultChannel;
        const resolvedCode = usingExplicitChannel
            ? codeOrChannel
            : hasPositionalCode
                ? code
                : codeOrChannel;
        if (!channelRaw || !resolvedCode) {
            throw new Error(`Usage: ${(0, command_format_js_1.formatCliCommand)("openclaw pairing approve <channel> <code>")} (or: ${(0, command_format_js_1.formatCliCommand)("openclaw pairing approve --channel <channel> <code>")})`);
        }
        if (opts.channel && code != null) {
            throw new Error(`Too many arguments. Use: ${(0, command_format_js_1.formatCliCommand)("openclaw pairing approve --channel <channel> <code>")}`);
        }
        const channel = parseChannel(channelRaw, channels);
        const accountId = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(opts.account) ?? "";
        const approved = accountId
            ? await (0, pairing_store_js_1.approveChannelPairingCode)({
                channel,
                code: String(resolvedCode),
                accountId,
            })
            : await (0, pairing_store_js_1.approveChannelPairingCode)({
                channel,
                code: String(resolvedCode),
            });
        if (!approved) {
            throw new Error(`No pending pairing request found for code: ${String(resolvedCode)}`);
        }
        runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.success("Approved")} ${theme_js_1.theme.muted(channel)} sender ${theme_js_1.theme.command(approved.id)}.`);
        if (!opts.notify) {
            return;
        }
        await notifyApproved(channel, approved.id).catch((err) => {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(`Failed to notify requester: ${String(err)}`));
        });
    });
}
