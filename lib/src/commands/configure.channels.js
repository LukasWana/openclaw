"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeChannelConfigWizard = removeChannelConfigWizard;
const chat_meta_js_1 = require("../channels/chat-meta.js");
const command_format_js_1 = require("../cli/command-format.js");
const config_js_1 = require("../config/config.js");
const prototype_keys_js_1 = require("../config/prototype-keys.js");
const note_js_1 = require("../terminal/note.js");
const safe_text_js_1 = require("../terminal/safe-text.js");
const utils_js_1 = require("../utils.js");
const configure_shared_js_1 = require("./configure.shared.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
const RESERVED_CHANNEL_CONFIG_KEYS = new Set(["defaults", "modelByChannel"]);
const DONE_VALUE = { kind: "done" };
function listConfiguredChannelRemovalChoices(cfg) {
    const channels = cfg.channels;
    if (!channels) {
        return [];
    }
    const labelsById = new Map((0, chat_meta_js_1.listChatChannels)().map((meta) => [meta.id, formatChannelRemovalLabel(meta.label, meta.id)]));
    return Object.keys(channels)
        .filter((id) => !RESERVED_CHANNEL_CONFIG_KEYS.has(id))
        .filter((id) => !(0, prototype_keys_js_1.isBlockedObjectKey)(id))
        .map((id) => ({
        id,
        label: labelsById.get(id) ?? formatUnknownChannelRemovalLabel(id),
    }))
        .toSorted(compareChannelRemovalChoices);
}
function formatChannelRemovalLabel(label, fallback) {
    return (0, safe_text_js_1.sanitizeTerminalText)(label) || formatUnknownChannelRemovalLabel(fallback);
}
function formatUnknownChannelRemovalLabel(id) {
    return (0, safe_text_js_1.sanitizeTerminalText)(id) || "<invalid channel key>";
}
function compareChannelRemovalChoices(left, right) {
    return (left.label.localeCompare(right.label, undefined, { numeric: true, sensitivity: "base" }) ||
        left.id.localeCompare(right.id, undefined, { numeric: true, sensitivity: "base" }));
}
async function removeChannelConfigWizard(cfg, runtime) {
    let next = { ...cfg };
    while (true) {
        const configured = listConfiguredChannelRemovalChoices(next);
        if (configured.length === 0) {
            (0, note_js_1.note)([
                "No channel config found in openclaw.json.",
                `Tip: \`${(0, command_format_js_1.formatCliCommand)("openclaw channels status")}\` shows what is configured and enabled.`,
            ].join("\n"), "Remove channel");
            return next;
        }
        const options = [
            ...configured.map((meta) => ({
                value: { kind: "channel", id: meta.id },
                label: meta.label,
                hint: "Deletes tokens + settings from config (credentials stay on disk)",
            })),
            { value: DONE_VALUE, label: "Done" },
        ];
        const choice = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
            message: "Remove which channel config?",
            options,
        }), runtime);
        if (choice.kind === "done") {
            return next;
        }
        const channel = choice.id;
        const label = configured.find((entry) => entry.id === channel)?.label ?? channel;
        const confirmed = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.confirm)({
            message: `Delete ${label} configuration from ${(0, utils_js_1.shortenHomePath)(config_js_1.CONFIG_PATH)}?`,
            initialValue: false,
        }), runtime);
        if (!confirmed) {
            continue;
        }
        const nextChannels = { ...next.channels };
        delete nextChannels[channel];
        if (Object.keys(nextChannels).length) {
            next.channels = nextChannels;
        }
        else {
            delete next.channels;
        }
        (0, note_js_1.note)([`${label} removed from config.`, "Note: credentials/sessions on disk are unchanged."].join("\n"), "Channel removed");
    }
}
