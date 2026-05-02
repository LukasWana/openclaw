"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.channelsLogsCommand = channelsLogsCommand;
const promises_1 = __importDefault(require("node:fs/promises"));
const index_js_1 = require("../../channels/plugins/index.js");
const logging_js_1 = require("../../logging.js");
const parse_log_line_js_1 = require("../../logging/parse-log-line.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const theme_js_1 = require("../../terminal/theme.js");
const DEFAULT_LIMIT = 200;
const MAX_BYTES = 1000000;
const getChannelSet = () => new Set([...(0, index_js_1.listChannelPlugins)().map((plugin) => plugin.id), "all"]);
function parseChannelFilter(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (!trimmed) {
        return "all";
    }
    return getChannelSet().has(trimmed) ? trimmed : "all";
}
function matchesChannel(line, channel) {
    if (channel === "all") {
        return true;
    }
    const needle = `gateway/channels/${channel}`;
    if (line.subsystem?.includes(needle)) {
        return true;
    }
    if (line.module?.includes(channel)) {
        return true;
    }
    return false;
}
async function readTailLines(file, limit) {
    const stat = await promises_1.default.stat(file).catch(() => null);
    if (!stat) {
        return [];
    }
    const size = stat.size;
    const start = Math.max(0, size - MAX_BYTES);
    const handle = await promises_1.default.open(file, "r");
    try {
        const length = Math.max(0, size - start);
        if (length === 0) {
            return [];
        }
        const buffer = Buffer.alloc(length);
        const readResult = await handle.read(buffer, 0, length, start);
        const text = buffer.toString("utf8", 0, readResult.bytesRead);
        let lines = text.split("\n");
        if (start > 0) {
            lines = lines.slice(1);
        }
        if (lines.length && lines[lines.length - 1] === "") {
            lines = lines.slice(0, -1);
        }
        if (lines.length > limit) {
            lines = lines.slice(lines.length - limit);
        }
        return lines;
    }
    finally {
        await handle.close();
    }
}
async function channelsLogsCommand(opts, runtime = runtime_js_1.defaultRuntime) {
    const channel = parseChannelFilter(opts.channel);
    const limitRaw = typeof opts.lines === "string" ? Number(opts.lines) : opts.lines;
    const limit = typeof limitRaw === "number" && Number.isFinite(limitRaw) && limitRaw > 0
        ? Math.floor(limitRaw)
        : DEFAULT_LIMIT;
    const file = (0, logging_js_1.getResolvedLoggerSettings)().file;
    const rawLines = await readTailLines(file, limit * 4);
    const parsed = rawLines
        .map(parse_log_line_js_1.parseLogLine)
        .filter((line) => Boolean(line));
    const filtered = parsed.filter((line) => matchesChannel(line, channel));
    const lines = filtered.slice(Math.max(0, filtered.length - limit));
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, { file, channel, lines });
        return;
    }
    runtime.log(theme_js_1.theme.info(`Log file: ${file}`));
    if (channel !== "all") {
        runtime.log(theme_js_1.theme.info(`Channel: ${channel}`));
    }
    if (lines.length === 0) {
        runtime.log(theme_js_1.theme.muted("No matching log lines."));
        return;
    }
    for (const line of lines) {
        const ts = line.time ? `${line.time} ` : "";
        const level = line.level ? `${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(line.level)} ` : "";
        runtime.log(`${ts}${level}${line.message}`.trim());
    }
}
