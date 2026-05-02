"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatConfigPath = formatConfigPath;
exports.resolveConfigPathTarget = resolveConfigPathTarget;
exports.stripUnknownConfigKeys = stripUnknownConfigKeys;
exports.noteOpencodeProviderOverrides = noteOpencodeProviderOverrides;
exports.noteIncludeConfinementWarning = noteIncludeConfinementWarning;
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../config/config.js");
const zod_schema_js_1 = require("../config/zod-schema.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
function normalizeIssuePath(path) {
    return path.filter((part) => typeof part !== "symbol");
}
function isUnrecognizedKeysIssue(issue) {
    return issue.code === "unrecognized_keys";
}
function formatConfigPath(parts) {
    if (parts.length === 0) {
        return "<root>";
    }
    let out = "";
    for (const part of parts) {
        if (typeof part === "number") {
            out += `[${part}]`;
            continue;
        }
        out = out ? `${out}.${part}` : part;
    }
    return out || "<root>";
}
function resolveConfigPathTarget(root, path) {
    let current = root;
    for (const part of path) {
        if (typeof part === "number") {
            if (!Array.isArray(current)) {
                return null;
            }
            if (part < 0 || part >= current.length) {
                return null;
            }
            current = current[part];
            continue;
        }
        if (!current || typeof current !== "object" || Array.isArray(current)) {
            return null;
        }
        const record = current;
        if (!(part in record)) {
            return null;
        }
        current = record[part];
    }
    return current;
}
function stripUnknownConfigKeys(config) {
    const parsed = zod_schema_js_1.OpenClawSchema.safeParse(config);
    if (parsed.success) {
        return { config, removed: [] };
    }
    const next = structuredClone(config);
    const removed = [];
    for (const issue of parsed.error.issues) {
        if (!isUnrecognizedKeysIssue(issue)) {
            continue;
        }
        const issuePath = normalizeIssuePath(issue.path);
        const target = resolveConfigPathTarget(next, issuePath);
        if (!target || typeof target !== "object" || Array.isArray(target)) {
            continue;
        }
        const record = target;
        for (const key of issue.keys) {
            if (typeof key !== "string" || !(key in record)) {
                continue;
            }
            delete record[key];
            removed.push(formatConfigPath([...issuePath, key]));
        }
    }
    return { config: next, removed };
}
function noteOpencodeProviderOverrides(cfg) {
    const providers = cfg.models?.providers;
    if (!providers) {
        return;
    }
    const overrides = [];
    if (providers.opencode) {
        overrides.push("opencode");
    }
    if (providers["opencode-zen"]) {
        overrides.push("opencode-zen");
    }
    if (providers["opencode-go"]) {
        overrides.push("opencode-go");
    }
    if (overrides.length === 0) {
        return;
    }
    const lines = overrides.flatMap((id) => {
        const providerLabel = id === "opencode-go" ? "OpenCode Go" : "OpenCode Zen";
        const providerEntry = providers[id];
        const api = (0, utils_js_1.isRecord)(providerEntry) && typeof providerEntry.api === "string"
            ? providerEntry.api
            : undefined;
        return [
            `- models.providers.${id} is set; this overrides the built-in ${providerLabel} catalog.`,
            api ? `- models.providers.${id}.api=${api}` : null,
        ].filter((line) => Boolean(line));
    });
    lines.push("- Remove these entries to restore per-model API routing + costs (then re-run setup if needed).");
    (0, note_js_1.note)(lines.join("\n"), "OpenCode");
}
function noteIncludeConfinementWarning(snapshot) {
    const issues = snapshot.issues ?? [];
    const includeIssue = issues.find((issue) => issue.message.includes("Include path escapes config directory") ||
        issue.message.includes("Include path resolves outside config directory"));
    if (!includeIssue) {
        return;
    }
    const configRoot = node_path_1.default.dirname(snapshot.path ?? config_js_1.CONFIG_PATH);
    (0, note_js_1.note)([
        `- $include paths must stay under: ${configRoot}`,
        '- Move shared include files under that directory and update to relative paths like "./shared/common.json".',
        `- Error: ${includeIssue.message}`,
    ].join("\n"), "Doctor warnings");
}
