"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseLogLine = parseLogLine;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function extractMessage(value) {
    const parts = [];
    for (const key of Object.keys(value)) {
        if (!/^\d+$/.test(key)) {
            continue;
        }
        const item = value[key];
        if (typeof item === "string") {
            parts.push(item);
        }
        else if (item != null) {
            parts.push(JSON.stringify(item));
        }
    }
    return parts.join(" ");
}
function parseMetaName(raw) {
    if (typeof raw !== "string") {
        return {};
    }
    try {
        const parsed = JSON.parse(raw);
        return {
            subsystem: typeof parsed.subsystem === "string" ? parsed.subsystem : undefined,
            module: typeof parsed.module === "string" ? parsed.module : undefined,
        };
    }
    catch {
        return {};
    }
}
function parseLogLine(raw) {
    try {
        const parsed = JSON.parse(raw);
        const meta = parsed._meta;
        const nameMeta = parseMetaName(meta?.name);
        const levelRaw = typeof meta?.logLevelName === "string" ? meta.logLevelName : undefined;
        return {
            time: typeof parsed.time === "string"
                ? parsed.time
                : typeof meta?.date === "string"
                    ? meta.date
                    : undefined,
            level: (0, string_coerce_js_1.normalizeOptionalLowercaseString)(levelRaw),
            subsystem: nameMeta.subsystem,
            module: nameMeta.module,
            message: extractMessage(parsed),
            raw,
        };
    }
    catch {
        return null;
    }
}
