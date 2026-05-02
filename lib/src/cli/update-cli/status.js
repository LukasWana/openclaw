"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateStatusCommand = updateStatusCommand;
const status_update_js_1 = require("../../commands/status.update.js");
const config_js_1 = require("../../config/config.js");
const update_channels_js_1 = require("../../infra/update-channels.js");
const update_check_js_1 = require("../../infra/update-check.js");
const runtime_js_1 = require("../../runtime.js");
const table_js_1 = require("../../terminal/table.js");
const theme_js_1 = require("../../terminal/theme.js");
const shared_js_1 = require("./shared.js");
function formatGitStatusLine(params) {
    const shortSha = params.sha ? params.sha.slice(0, 8) : null;
    const branch = params.branch && params.branch !== "HEAD" ? params.branch : null;
    const tag = params.tag;
    const parts = [
        branch ?? (tag ? "detached" : "git"),
        tag ? `tag ${tag}` : null,
        shortSha ? `@ ${shortSha}` : null,
    ].filter(Boolean);
    return parts.join(" · ");
}
async function updateStatusCommand(opts) {
    const timeoutMs = (0, shared_js_1.parseTimeoutMsOrExit)(opts.timeout);
    if (timeoutMs === null) {
        return;
    }
    const root = await (0, shared_js_1.resolveUpdateRoot)();
    const configSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
    const configChannel = configSnapshot.valid
        ? (0, update_channels_js_1.normalizeUpdateChannel)(configSnapshot.config.update?.channel)
        : null;
    const update = await (0, update_check_js_1.checkUpdateStatus)({
        root,
        timeoutMs: timeoutMs ?? 3500,
        fetchGit: true,
        includeRegistry: true,
    });
    const channelInfo = (0, update_channels_js_1.resolveUpdateChannelDisplay)({
        configChannel,
        installKind: update.installKind,
        gitTag: update.git?.tag ?? null,
        gitBranch: update.git?.branch ?? null,
    });
    const channelLabel = channelInfo.label;
    const gitLabel = update.installKind === "git"
        ? formatGitStatusLine({
            branch: update.git?.branch ?? null,
            tag: update.git?.tag ?? null,
            sha: update.git?.sha ?? null,
        })
        : null;
    const updateAvailability = (0, status_update_js_1.resolveUpdateAvailability)(update);
    const updateLine = (0, status_update_js_1.formatUpdateOneLiner)(update).replace(/^Update:\s*/i, "");
    if (opts.json) {
        runtime_js_1.defaultRuntime.writeJson({
            update,
            channel: {
                value: channelInfo.channel,
                source: channelInfo.source,
                label: channelLabel,
                config: configChannel,
            },
            availability: updateAvailability,
        });
        return;
    }
    const tableWidth = (0, table_js_1.getTerminalTableWidth)();
    const installLabel = update.installKind === "git"
        ? `git (${update.root ?? "unknown"})`
        : update.installKind === "package"
            ? update.packageManager
            : "unknown";
    const rows = [
        { Item: "Install", Value: installLabel },
        { Item: "Channel", Value: channelLabel },
        ...(gitLabel ? [{ Item: "Git", Value: gitLabel }] : []),
        {
            Item: "Update",
            Value: updateAvailability.available ? theme_js_1.theme.warn(`available · ${updateLine}`) : updateLine,
        },
    ];
    runtime_js_1.defaultRuntime.log(theme_js_1.theme.heading("OpenClaw update status"));
    runtime_js_1.defaultRuntime.log("");
    runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
        width: tableWidth,
        columns: [
            { key: "Item", header: "Item", minWidth: 10 },
            { key: "Value", header: "Value", flex: true, minWidth: 24 },
        ],
        rows,
    }).trimEnd());
    runtime_js_1.defaultRuntime.log("");
    const updateHint = (0, status_update_js_1.formatUpdateAvailableHint)(update);
    if (updateHint) {
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(updateHint));
    }
}
