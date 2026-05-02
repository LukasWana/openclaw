"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildHelpMessage = buildHelpMessage;
exports.buildCommandsMessage = buildCommandsMessage;
exports.buildCommandsMessagePaginated = buildCommandsMessagePaginated;
const index_js_1 = require("../channels/plugins/index.js");
const commands_flags_js_1 = require("../config/commands.flags.js");
const commands_js_1 = require("../plugins/commands.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const commands_registry_js_1 = require("./commands-registry.js");
const CATEGORY_LABELS = {
    session: "Session",
    options: "Options",
    status: "Status",
    management: "Management",
    media: "Media",
    tools: "Tools",
    docks: "Docks",
};
const CATEGORY_ORDER = [
    "session",
    "options",
    "status",
    "management",
    "media",
    "tools",
    "docks",
];
function groupCommandsByCategory(commands) {
    const grouped = new Map();
    for (const category of CATEGORY_ORDER) {
        grouped.set(category, []);
    }
    for (const command of commands) {
        const category = command.category ?? "tools";
        const list = grouped.get(category) ?? [];
        list.push(command);
        grouped.set(category, list);
    }
    return grouped;
}
function buildHelpMessage(cfg) {
    const lines = ["ℹ️ Help", ""];
    lines.push("Session");
    lines.push("  /new  |  /reset  |  /compact [instructions]  |  /stop");
    lines.push("");
    const optionParts = [
        "/think <level>",
        "/model <id>",
        "/fast status|on|off",
        "/verbose on|off",
        "/trace on|off|raw",
    ];
    if ((0, commands_flags_js_1.isCommandFlagEnabled)(cfg, "config")) {
        optionParts.push("/config");
    }
    if ((0, commands_flags_js_1.isCommandFlagEnabled)(cfg, "debug")) {
        optionParts.push("/debug");
    }
    lines.push("Options");
    lines.push(`  ${optionParts.join("  |  ")}`);
    lines.push("");
    lines.push("Status");
    lines.push("  /status  |  /tasks  |  /whoami  |  /context");
    lines.push("");
    lines.push("Skills");
    lines.push("  /skill <name> [input]");
    lines.push("");
    lines.push("More: /commands for full list, /tools for available capabilities");
    return lines.join("\n");
}
const COMMANDS_PER_PAGE = 8;
function formatCommandEntry(command) {
    const primary = command.nativeName
        ? `/${command.nativeName}`
        : (0, string_coerce_js_1.normalizeOptionalString)(command.textAliases[0]) || `/${command.key}`;
    const seen = new Set();
    const aliases = command.textAliases
        .map((alias) => alias.trim())
        .filter(Boolean)
        .filter((alias) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(alias) !== (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(primary))
        .filter((alias) => {
        const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(alias);
        if (seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    });
    const aliasLabel = aliases.length ? ` (${aliases.join(", ")})` : "";
    const scopeLabel = command.scope === "text" ? " [text]" : "";
    return `${primary}${aliasLabel}${scopeLabel} - ${command.description}`;
}
function buildCommandItems(commands, pluginCommands) {
    const grouped = groupCommandsByCategory(commands);
    const items = [];
    for (const category of CATEGORY_ORDER) {
        const categoryCommands = grouped.get(category) ?? [];
        if (categoryCommands.length === 0) {
            continue;
        }
        const label = CATEGORY_LABELS[category];
        for (const command of categoryCommands) {
            items.push({ label, text: formatCommandEntry(command) });
        }
    }
    for (const command of pluginCommands) {
        const pluginLabel = command.pluginId ? ` (${command.pluginId})` : "";
        items.push({
            label: "Plugins",
            text: `/${command.name}${pluginLabel} - ${command.description}`,
        });
    }
    return items;
}
function formatCommandList(items) {
    const lines = [];
    let currentLabel = null;
    for (const item of items) {
        if (item.label !== currentLabel) {
            if (lines.length > 0) {
                lines.push("");
            }
            lines.push(item.label);
            currentLabel = item.label;
        }
        lines.push(`  ${item.text}`);
    }
    return lines.join("\n");
}
function buildCommandsMessage(cfg, skillCommands, options) {
    const result = buildCommandsMessagePaginated(cfg, skillCommands, options);
    return result.text;
}
function buildCommandsMessagePaginated(cfg, skillCommands, options) {
    const page = Math.max(1, options?.page ?? 1);
    const surface = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(options?.surface);
    const prefersPaginatedList = options?.forcePaginatedList === true ||
        Boolean(surface && (0, index_js_1.getChannelPlugin)(surface)?.commands?.buildCommandsListChannelData);
    const commands = cfg
        ? (0, commands_registry_js_1.listChatCommandsForConfig)(cfg, { skillCommands })
        : (0, commands_registry_js_1.listChatCommands)({ skillCommands });
    const pluginCommands = (0, commands_js_1.listPluginCommands)();
    const items = buildCommandItems(commands, pluginCommands);
    if (!prefersPaginatedList) {
        const lines = ["ℹ️ Slash commands", ""];
        lines.push(formatCommandList(items));
        lines.push("", "More: /tools for available capabilities");
        return {
            text: lines.join("\n").trim(),
            totalPages: 1,
            currentPage: 1,
            hasNext: false,
            hasPrev: false,
        };
    }
    const totalCommands = items.length;
    const totalPages = Math.max(1, Math.ceil(totalCommands / COMMANDS_PER_PAGE));
    const currentPage = Math.min(page, totalPages);
    const startIndex = (currentPage - 1) * COMMANDS_PER_PAGE;
    const endIndex = startIndex + COMMANDS_PER_PAGE;
    const pageItems = items.slice(startIndex, endIndex);
    const lines = [`ℹ️ Commands (${currentPage}/${totalPages})`, ""];
    lines.push(formatCommandList(pageItems));
    return {
        text: lines.join("\n").trim(),
        totalPages,
        currentPage,
        hasNext: currentPage < totalPages,
        hasPrev: currentPage > 1,
    };
}
