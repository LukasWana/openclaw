"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runFfprobe = runFfprobe;
exports.runFfmpeg = runFfmpeg;
exports.parseFfprobeCsvFields = parseFfprobeCsvFields;
exports.parseFfprobeCodecAndSampleRate = parseFfprobeCodecAndSampleRate;
const node_child_process_1 = require("node:child_process");
const node_util_1 = require("node:util");
const resolve_system_bin_js_1 = require("../infra/resolve-system-bin.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ffmpeg_limits_js_1 = require("./ffmpeg-limits.js");
const execFileAsync = (0, node_util_1.promisify)(node_child_process_1.execFile);
function resolveExecOptions(defaultTimeoutMs, options) {
    return {
        timeout: options?.timeoutMs ?? defaultTimeoutMs,
        maxBuffer: options?.maxBufferBytes ?? ffmpeg_limits_js_1.MEDIA_FFMPEG_MAX_BUFFER_BYTES,
    };
}
function requireSystemBin(name) {
    const resolved = (0, resolve_system_bin_js_1.resolveSystemBin)(name, { trust: "standard" });
    if (!resolved) {
        const hint = process.platform === "darwin"
            ? "e.g. brew install ffmpeg"
            : "e.g. apt install ffmpeg / dnf install ffmpeg";
        throw new Error(`${name} not found in trusted system directories. ` +
            `Install it via your system package manager (${hint}).`);
    }
    return resolved;
}
async function runFfprobe(args, options) {
    const { stdout } = await execFileAsync(requireSystemBin("ffprobe"), args, resolveExecOptions(ffmpeg_limits_js_1.MEDIA_FFPROBE_TIMEOUT_MS, options));
    return stdout.toString();
}
async function runFfmpeg(args, options) {
    const { stdout } = await execFileAsync(requireSystemBin("ffmpeg"), args, resolveExecOptions(ffmpeg_limits_js_1.MEDIA_FFMPEG_TIMEOUT_MS, options));
    return stdout.toString();
}
function parseFfprobeCsvFields(stdout, maxFields) {
    return stdout
        .trim()
        .split(/[,\r\n]+/, maxFields)
        .map((field) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(field));
}
function parseFfprobeCodecAndSampleRate(stdout) {
    const [codecRaw, sampleRateRaw] = parseFfprobeCsvFields(stdout, 2);
    const codec = codecRaw ? codecRaw : null;
    const sampleRate = sampleRateRaw ? Number.parseInt(sampleRateRaw, 10) : Number.NaN;
    return {
        codec,
        sampleRateHz: Number.isFinite(sampleRate) ? sampleRate : null,
    };
}
