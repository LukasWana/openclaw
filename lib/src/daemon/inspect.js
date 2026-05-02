"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderGatewayServiceCleanupHints = renderGatewayServiceCleanupHints;
exports.detectMarkerLineWithGateway = detectMarkerLineWithGateway;
exports.findExtraGatewayServices = findExtraGatewayServices;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const constants_js_1 = require("./constants.js");
const paths_js_1 = require("./paths.js");
const schtasks_exec_js_1 = require("./schtasks-exec.js");
const EXTRA_MARKERS = ["openclaw", "clawdbot"];
function renderGatewayServiceCleanupHints(env = process.env) {
    const profile = env.OPENCLAW_PROFILE;
    switch (process.platform) {
        case "darwin": {
            const label = (0, constants_js_1.resolveGatewayLaunchAgentLabel)(profile);
            return [`launchctl bootout gui/$UID/${label}`, `rm ~/Library/LaunchAgents/${label}.plist`];
        }
        case "linux": {
            const unit = (0, constants_js_1.resolveGatewaySystemdServiceName)(profile);
            return [
                `systemctl --user disable --now ${unit}.service`,
                `rm ~/.config/systemd/user/${unit}.service`,
            ];
        }
        case "win32": {
            const task = (0, constants_js_1.resolveGatewayWindowsTaskName)(profile);
            return [`schtasks /Delete /TN "${task}" /F`];
        }
        default:
            return [];
    }
}
function detectMarker(content) {
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(content);
    for (const marker of EXTRA_MARKERS) {
        if (lower.includes(marker)) {
            return marker;
        }
    }
    return null;
}
function detectMarkerLineWithGateway(contents) {
    // Join line continuations (trailing backslash) into single lines
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(contents.replace(/\\\r?\n\s*/g, " "));
    for (const line of lower.split(/\r?\n/)) {
        if (!line.includes("gateway")) {
            continue;
        }
        for (const marker of EXTRA_MARKERS) {
            if (line.includes(marker)) {
                return marker;
            }
        }
    }
    return null;
}
function hasGatewayServiceMarker(content) {
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(content);
    const markerKeys = ["openclaw_service_marker"];
    const kindKeys = ["openclaw_service_kind"];
    const markerValues = [(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(constants_js_1.GATEWAY_SERVICE_MARKER)];
    const hasMarkerKey = markerKeys.some((key) => lower.includes(key));
    const hasKindKey = kindKeys.some((key) => lower.includes(key));
    const hasMarkerValue = markerValues.some((value) => lower.includes(value));
    return (hasMarkerKey &&
        hasKindKey &&
        hasMarkerValue &&
        lower.includes((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(constants_js_1.GATEWAY_SERVICE_KIND)));
}
function isOpenClawGatewayLaunchdService(label, contents) {
    if (hasGatewayServiceMarker(contents)) {
        return true;
    }
    const lowerContents = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(contents);
    if (!lowerContents.includes("gateway")) {
        return false;
    }
    return label.startsWith("ai.openclaw.");
}
function isOpenClawGatewaySystemdService(name, contents) {
    if (hasGatewayServiceMarker(contents)) {
        return true;
    }
    if (!name.startsWith("openclaw-gateway")) {
        return false;
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(contents).includes("gateway");
}
function isOpenClawGatewayTaskName(name) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(name);
    if (!normalized) {
        return false;
    }
    const defaultName = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, constants_js_1.resolveGatewayWindowsTaskName)());
    return normalized === defaultName || normalized.startsWith("openclaw gateway");
}
function tryExtractPlistLabel(contents) {
    const match = contents.match(/<key>Label<\/key>\s*<string>([\s\S]*?)<\/string>/i);
    if (!match) {
        return null;
    }
    return match[1]?.trim() || null;
}
function isIgnoredLaunchdLabel(label) {
    return label === (0, constants_js_1.resolveGatewayLaunchAgentLabel)();
}
function isIgnoredSystemdName(name) {
    return name === (0, constants_js_1.resolveGatewaySystemdServiceName)();
}
function isLegacyLabel(label) {
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(label);
    return lower.includes("clawdbot");
}
async function readDirEntries(dir) {
    try {
        return await promises_1.default.readdir(dir);
    }
    catch {
        return [];
    }
}
async function readUtf8File(filePath) {
    try {
        return await promises_1.default.readFile(filePath, "utf8");
    }
    catch {
        return null;
    }
}
async function collectServiceFiles(params) {
    const out = [];
    const entries = await readDirEntries(params.dir);
    for (const entry of entries) {
        if (!entry.endsWith(params.extension)) {
            continue;
        }
        const name = entry.slice(0, -params.extension.length);
        if (params.isIgnoredName(name)) {
            continue;
        }
        const fullPath = node_path_1.default.join(params.dir, entry);
        const contents = await readUtf8File(fullPath);
        if (contents === null) {
            continue;
        }
        out.push({ entry, name, fullPath, contents });
    }
    return out;
}
async function scanLaunchdDir(params) {
    const results = [];
    const candidates = await collectServiceFiles({
        dir: params.dir,
        extension: ".plist",
        isIgnoredName: isIgnoredLaunchdLabel,
    });
    for (const { name: labelFromName, fullPath, contents } of candidates) {
        const marker = detectMarker(contents);
        const label = tryExtractPlistLabel(contents) ?? labelFromName;
        if (!marker) {
            const legacyLabel = isLegacyLabel(labelFromName) || isLegacyLabel(label);
            if (!legacyLabel) {
                continue;
            }
            results.push({
                platform: "darwin",
                label,
                detail: `plist: ${fullPath}`,
                scope: params.scope,
                marker: "clawdbot",
                legacy: true,
            });
            continue;
        }
        if (isIgnoredLaunchdLabel(label)) {
            continue;
        }
        if (marker === "openclaw" && isOpenClawGatewayLaunchdService(label, contents)) {
            continue;
        }
        results.push({
            platform: "darwin",
            label,
            detail: `plist: ${fullPath}`,
            scope: params.scope,
            marker,
            legacy: marker !== "openclaw" || isLegacyLabel(label),
        });
    }
    return results;
}
async function scanSystemdDir(params) {
    const results = [];
    const candidates = await collectServiceFiles({
        dir: params.dir,
        extension: ".service",
        isIgnoredName: isIgnoredSystemdName,
    });
    for (const { entry, name, fullPath, contents } of candidates) {
        const marker = detectMarkerLineWithGateway(contents);
        if (!marker) {
            continue;
        }
        if (marker === "openclaw" && isOpenClawGatewaySystemdService(name, contents)) {
            continue;
        }
        results.push({
            platform: "linux",
            label: entry,
            detail: `unit: ${fullPath}`,
            scope: params.scope,
            marker,
            legacy: marker !== "openclaw",
        });
    }
    return results;
}
function parseSchtasksList(output) {
    const tasks = [];
    let current = null;
    for (const rawLine of output.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) {
            if (current) {
                tasks.push(current);
                current = null;
            }
            continue;
        }
        const idx = line.indexOf(":");
        if (idx <= 0) {
            continue;
        }
        const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(line.slice(0, idx));
        const value = line.slice(idx + 1).trim();
        if (!value) {
            continue;
        }
        if (key === "taskname") {
            if (current) {
                tasks.push(current);
            }
            current = { name: value };
            continue;
        }
        if (!current) {
            continue;
        }
        if (key === "task to run") {
            current.taskToRun = value;
        }
    }
    if (current) {
        tasks.push(current);
    }
    return tasks;
}
async function findExtraGatewayServices(env, opts = {}) {
    const results = [];
    const seen = new Set();
    const push = (svc) => {
        const key = `${svc.platform}:${svc.label}:${svc.detail}:${svc.scope}`;
        if (seen.has(key)) {
            return;
        }
        seen.add(key);
        results.push(svc);
    };
    if (process.platform === "darwin") {
        try {
            const home = (0, paths_js_1.resolveHomeDir)(env);
            const userDir = node_path_1.default.join(home, "Library", "LaunchAgents");
            for (const svc of await scanLaunchdDir({
                dir: userDir,
                scope: "user",
            })) {
                push(svc);
            }
            if (opts.deep) {
                for (const svc of await scanLaunchdDir({
                    dir: node_path_1.default.join(node_path_1.default.sep, "Library", "LaunchAgents"),
                    scope: "system",
                })) {
                    push(svc);
                }
                for (const svc of await scanLaunchdDir({
                    dir: node_path_1.default.join(node_path_1.default.sep, "Library", "LaunchDaemons"),
                    scope: "system",
                })) {
                    push(svc);
                }
            }
        }
        catch {
            return results;
        }
        return results;
    }
    if (process.platform === "linux") {
        try {
            const home = (0, paths_js_1.resolveHomeDir)(env);
            const userDir = node_path_1.default.join(home, ".config", "systemd", "user");
            for (const svc of await scanSystemdDir({
                dir: userDir,
                scope: "user",
            })) {
                push(svc);
            }
            if (opts.deep) {
                for (const dir of [
                    "/etc/systemd/system",
                    "/usr/lib/systemd/system",
                    "/lib/systemd/system",
                ]) {
                    for (const svc of await scanSystemdDir({
                        dir,
                        scope: "system",
                    })) {
                        push(svc);
                    }
                }
            }
        }
        catch {
            return results;
        }
        return results;
    }
    if (process.platform === "win32") {
        if (!opts.deep) {
            return results;
        }
        const res = await (0, schtasks_exec_js_1.execSchtasks)(["/Query", "/FO", "LIST", "/V"]);
        if (res.code !== 0) {
            return results;
        }
        const tasks = parseSchtasksList(res.stdout);
        for (const task of tasks) {
            const name = task.name.trim();
            if (!name) {
                continue;
            }
            if (isOpenClawGatewayTaskName(name)) {
                continue;
            }
            const lowerName = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(name);
            const lowerCommand = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(task.taskToRun ?? "");
            let marker = null;
            for (const candidate of EXTRA_MARKERS) {
                if (lowerName.includes(candidate) || lowerCommand.includes(candidate)) {
                    marker = candidate;
                    break;
                }
            }
            if (!marker) {
                continue;
            }
            push({
                platform: "win32",
                label: name,
                detail: task.taskToRun ? `task: ${name}, run: ${task.taskToRun}` : name,
                scope: "system",
                marker,
                legacy: marker !== "openclaw",
            });
        }
        return results;
    }
    return results;
}
