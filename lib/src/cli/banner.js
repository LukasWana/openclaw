"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatCliBannerLine = formatCliBannerLine;
exports.formatCliBannerArt = formatCliBannerArt;
exports.emitCliBanner = emitCliBanner;
exports.hasEmittedCliBanner = hasEmittedCliBanner;
const git_commit_js_1 = require("../infra/git-commit.js");
const ansi_js_1 = require("../terminal/ansi.js");
const theme_js_1 = require("../terminal/theme.js");
const argv_js_1 = require("./argv.js");
const banner_config_lite_js_1 = require("./banner-config-lite.js");
const tagline_js_1 = require("./tagline.js");
let bannerEmitted = false;
const graphemeSegmenter = typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;
function splitGraphemes(value) {
    if (!graphemeSegmenter) {
        return Array.from(value);
    }
    try {
        return Array.from(graphemeSegmenter.segment(value), (seg) => seg.segment);
    }
    catch {
        return Array.from(value);
    }
}
const hasJsonFlag = (argv) => argv.some((arg) => arg === "--json" || arg.startsWith("--json="));
const hasVersionFlag = (argv) => argv.some((arg) => arg === "--version" || arg === "-V") || (0, argv_js_1.hasRootVersionAlias)(argv);
function resolveTaglineMode(options) {
    const explicit = (0, banner_config_lite_js_1.parseTaglineMode)(options.mode);
    if (explicit) {
        return explicit;
    }
    return (0, banner_config_lite_js_1.readCliBannerTaglineMode)(options.env);
}
function formatCliBannerLine(version, options = {}) {
    const commit = options.commit ?? (0, git_commit_js_1.resolveCommitHash)({ env: options.env, moduleUrl: import.meta.url });
    const commitLabel = commit ?? "unknown";
    const tagline = (0, tagline_js_1.pickTagline)({ ...options, mode: resolveTaglineMode(options) });
    const rich = options.richTty ?? (0, theme_js_1.isRich)();
    const title = "🦞 OpenClaw";
    const prefix = "🦞 ";
    const columns = options.columns ?? process.stdout.columns ?? 120;
    const plainBaseLine = `${title} ${version} (${commitLabel})`;
    const plainFullLine = tagline ? `${plainBaseLine} — ${tagline}` : plainBaseLine;
    const fitsOnOneLine = (0, ansi_js_1.visibleWidth)(plainFullLine) <= columns;
    if (rich) {
        if (fitsOnOneLine) {
            if (!tagline) {
                return `${theme_js_1.theme.heading(title)} ${theme_js_1.theme.info(version)} ${theme_js_1.theme.muted(`(${commitLabel})`)}`;
            }
            return `${theme_js_1.theme.heading(title)} ${theme_js_1.theme.info(version)} ${theme_js_1.theme.muted(`(${commitLabel})`)} ${theme_js_1.theme.muted("—")} ${theme_js_1.theme.accentDim(tagline)}`;
        }
        const line1 = `${theme_js_1.theme.heading(title)} ${theme_js_1.theme.info(version)} ${theme_js_1.theme.muted(`(${commitLabel})`)}`;
        if (!tagline) {
            return line1;
        }
        const line2 = `${" ".repeat(prefix.length)}${theme_js_1.theme.accentDim(tagline)}`;
        return `${line1}\n${line2}`;
    }
    if (fitsOnOneLine) {
        return plainFullLine;
    }
    const line1 = plainBaseLine;
    if (!tagline) {
        return line1;
    }
    const line2 = `${" ".repeat(prefix.length)}${tagline}`;
    return `${line1}\n${line2}`;
}
const LOBSTER_ASCII = [
    "▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄",
    "██░▄▄▄░██░▄▄░██░▄▄▄██░▀██░██░▄▄▀██░████░▄▄▀██░███░██",
    "██░███░██░▀▀░██░▄▄▄██░█░█░██░█████░████░▀▀░██░█░█░██",
    "██░▀▀▀░██░█████░▀▀▀██░██▄░██░▀▀▄██░▀▀░█░██░██▄▀▄▀▄██",
    "▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀",
    "                  🦞 OPENCLAW 🦞                    ",
    " ",
];
function formatCliBannerArt(options = {}) {
    const rich = options.richTty ?? (0, theme_js_1.isRich)();
    if (!rich) {
        return LOBSTER_ASCII.join("\n");
    }
    const colorChar = (ch) => {
        if (ch === "█") {
            return theme_js_1.theme.accentBright(ch);
        }
        if (ch === "░") {
            return theme_js_1.theme.accentDim(ch);
        }
        if (ch === "▀") {
            return theme_js_1.theme.accent(ch);
        }
        return theme_js_1.theme.muted(ch);
    };
    const colored = LOBSTER_ASCII.map((line) => {
        if (line.includes("OPENCLAW")) {
            return (theme_js_1.theme.muted("              ") +
                theme_js_1.theme.accent("🦞") +
                theme_js_1.theme.info(" OPENCLAW ") +
                theme_js_1.theme.accent("🦞"));
        }
        return splitGraphemes(line).map(colorChar).join("");
    });
    return colored.join("\n");
}
function emitCliBanner(version, options = {}) {
    if (bannerEmitted) {
        return;
    }
    const argv = options.argv ?? process.argv;
    if (!process.stdout.isTTY) {
        return;
    }
    if (hasJsonFlag(argv)) {
        return;
    }
    if (hasVersionFlag(argv)) {
        return;
    }
    const line = formatCliBannerLine(version, options);
    process.stdout.write(`\n${line}\n\n`);
    bannerEmitted = true;
}
function hasEmittedCliBanner() {
    return bannerEmitted;
}
