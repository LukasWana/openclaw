"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.resolveCliChannelOptions = resolveCliChannelOptions;
exports.formatCliChannelOptions = formatCliChannelOptions;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const ids_js_1 = require("../channels/ids.js");
function dedupe(values) {
    const seen = new Set();
    const resolved = [];
    for (const value of values) {
        if (!value || seen.has(value)) {
            continue;
        }
        seen.add(value);
        resolved.push(value);
    }
    return resolved;
}
let precomputedChannelOptions;
function loadPrecomputedChannelOptions() {
    if (precomputedChannelOptions !== undefined) {
        return precomputedChannelOptions;
    }
    try {
        const metadataPath = node_path_1.default.resolve(node_path_1.default.dirname((0, node_url_1.fileURLToPath)(import.meta.url)), "..", "cli-startup-metadata.json");
        const raw = node_fs_1.default.readFileSync(metadataPath, "utf8");
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.channelOptions)) {
            precomputedChannelOptions = dedupe(parsed.channelOptions.filter((value) => typeof value === "string"));
            return precomputedChannelOptions;
        }
    }
    catch {
        // Fall back to dynamic catalog resolution.
    }
    precomputedChannelOptions = null;
    return null;
}
function resolveCliChannelOptions() {
    const precomputed = loadPrecomputedChannelOptions();
    return precomputed ?? [...ids_js_1.CHAT_CHANNEL_ORDER];
}
function formatCliChannelOptions(extra = []) {
    return [...extra, ...resolveCliChannelOptions()].join("|");
}
exports.__testing = {
    resetPrecomputedChannelOptionsForTests() {
        precomputedChannelOptions = undefined;
    },
};
