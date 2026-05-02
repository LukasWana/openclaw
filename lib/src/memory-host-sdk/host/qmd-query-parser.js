"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseQmdQueryJson = parseQmdQueryJson;
const errors_js_1 = require("../../infra/errors.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("memory");
function parseQmdQueryJson(stdout, stderr) {
    const trimmedStdout = stdout.trim();
    const trimmedStderr = stderr.trim();
    const stdoutIsMarker = trimmedStdout.length > 0 && isQmdNoResultsOutput(trimmedStdout);
    const stderrIsMarker = trimmedStderr.length > 0 && isQmdNoResultsOutput(trimmedStderr);
    if (stdoutIsMarker || (!trimmedStdout && stderrIsMarker)) {
        return [];
    }
    if (!trimmedStdout) {
        const context = trimmedStderr ? ` (stderr: ${summarizeQmdStderr(trimmedStderr)})` : "";
        const message = `stdout empty${context}`;
        log.warn(`qmd query returned invalid JSON: ${message}`);
        throw new Error(`qmd query returned invalid JSON: ${message}`);
    }
    try {
        const parsed = parseQmdQueryResultArray(trimmedStdout);
        if (parsed !== null) {
            return parsed;
        }
        const noisyPayload = extractFirstJsonArray(trimmedStdout);
        if (!noisyPayload) {
            throw new Error("qmd query JSON response was not an array");
        }
        const fallback = parseQmdQueryResultArray(noisyPayload);
        if (fallback !== null) {
            return fallback;
        }
        throw new Error("qmd query JSON response was not an array");
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        log.warn(`qmd query returned invalid JSON: ${message}`);
        throw new Error(`qmd query returned invalid JSON: ${message}`, { cause: err });
    }
}
function isQmdNoResultsOutput(raw) {
    const lines = raw
        .split(/\r?\n/)
        .map((line) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(line).replace(/\s+/g, " "))
        .filter((line) => line.length > 0);
    return lines.some((line) => isQmdNoResultsLine(line));
}
function isQmdNoResultsLine(line) {
    if (line === "no results found" || line === "no results found.") {
        return true;
    }
    return /^(?:\[[^\]]+\]\s*)?(?:(?:warn(?:ing)?|info|error|qmd)\s*:\s*)+no results found\.?$/.test(line);
}
function summarizeQmdStderr(raw) {
    return raw.length <= 120 ? raw : `${raw.slice(0, 117)}...`;
}
function parseQmdQueryResultArray(raw) {
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            return null;
        }
        return parsed.map((item) => {
            if (typeof item !== "object" || item === null) {
                return item;
            }
            const record = item;
            const docid = typeof record.docid === "string" ? record.docid : undefined;
            const score = typeof record.score === "number" && Number.isFinite(record.score)
                ? record.score
                : undefined;
            const collection = typeof record.collection === "string" ? record.collection : undefined;
            const file = typeof record.file === "string" ? record.file : undefined;
            const snippet = typeof record.snippet === "string" ? record.snippet : undefined;
            const body = typeof record.body === "string" ? record.body : undefined;
            const line = parseQmdLineNumber(record.line);
            const startLine = parseQmdLineNumber(record.start_line ?? record.startLine) ?? line;
            const endLine = parseQmdLineNumber(record.end_line ?? record.endLine) ?? line;
            return {
                docid,
                score,
                collection,
                file,
                snippet,
                body,
                startLine,
                endLine,
            };
        });
    }
    catch {
        return null;
    }
}
function parseQmdLineNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}
function extractFirstJsonArray(raw) {
    const start = raw.indexOf("[");
    if (start < 0) {
        return null;
    }
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < raw.length; i += 1) {
        const char = raw[i];
        if (char === undefined) {
            break;
        }
        if (inString) {
            if (escaped) {
                escaped = false;
                continue;
            }
            if (char === "\\") {
                escaped = true;
            }
            else if (char === '"') {
                inString = false;
            }
            continue;
        }
        if (char === '"') {
            inString = true;
            continue;
        }
        if (char === "[") {
            depth += 1;
        }
        else if (char === "]") {
            depth -= 1;
            if (depth === 0) {
                return raw.slice(start, i + 1);
            }
        }
    }
    return null;
}
