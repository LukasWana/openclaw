"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchableSelectListTheme = exports.editorTheme = exports.settingsListTheme = exports.filterableSelectListTheme = exports.selectListTheme = exports.markdownTheme = exports.theme = exports.palette = exports.lightPalette = exports.darkPalette = exports.lightMode = void 0;
const chalk_1 = __importDefault(require("chalk"));
const cli_highlight_1 = require("cli-highlight");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const syntax_theme_js_1 = require("./syntax-theme.js");
const DARK_TEXT = "#E8E3D5";
const LIGHT_TEXT = "#1E1E1E";
const XTERM_LEVELS = [0, 95, 135, 175, 215, 255];
function channelToSrgb(value) {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}
function relativeLuminanceRgb(r, g, b) {
    const red = channelToSrgb(r);
    const green = channelToSrgb(g);
    const blue = channelToSrgb(b);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
function relativeLuminanceHex(hex) {
    return relativeLuminanceRgb(Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16));
}
function contrastRatio(background, foregroundHex) {
    const foreground = relativeLuminanceHex(foregroundHex);
    const lighter = Math.max(background, foreground);
    const darker = Math.min(background, foreground);
    return (lighter + 0.05) / (darker + 0.05);
}
function pickHigherContrastText(r, g, b) {
    const background = relativeLuminanceRgb(r, g, b);
    return contrastRatio(background, LIGHT_TEXT) >= contrastRatio(background, DARK_TEXT);
}
function isLightBackground() {
    const explicit = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(process.env.OPENCLAW_THEME);
    if (explicit === "light") {
        return true;
    }
    if (explicit === "dark") {
        return false;
    }
    const colorfgbg = process.env.COLORFGBG;
    if (colorfgbg && colorfgbg.length <= 64) {
        const sep = colorfgbg.lastIndexOf(";");
        const bg = Number.parseInt(sep >= 0 ? colorfgbg.slice(sep + 1) : colorfgbg, 10);
        if (bg >= 0 && bg <= 255) {
            if (bg <= 15) {
                return bg === 7 || bg === 15;
            }
            if (bg >= 232) {
                return bg >= 244;
            }
            const cubeIndex = bg - 16;
            const bVal = XTERM_LEVELS[cubeIndex % 6];
            const gVal = XTERM_LEVELS[Math.floor(cubeIndex / 6) % 6];
            const rVal = XTERM_LEVELS[Math.floor(cubeIndex / 36)];
            return pickHigherContrastText(rVal, gVal, bVal);
        }
    }
    return false;
}
/** Whether the terminal has a light background. Exported for testing only. */
exports.lightMode = isLightBackground();
exports.darkPalette = {
    text: "#E8E3D5",
    dim: "#7B7F87",
    accent: "#F6C453",
    accentSoft: "#F2A65A",
    border: "#3C414B",
    userBg: "#2B2F36",
    userText: "#F3EEE0",
    systemText: "#9BA3B2",
    toolPendingBg: "#1F2A2F",
    toolSuccessBg: "#1E2D23",
    toolErrorBg: "#2F1F1F",
    toolTitle: "#F6C453",
    toolOutput: "#E1DACB",
    quote: "#8CC8FF",
    quoteBorder: "#3B4D6B",
    code: "#F0C987",
    codeBlock: "#1E232A",
    codeBorder: "#343A45",
    link: "#7DD3A5",
    error: "#F97066",
    success: "#7DD3A5",
};
exports.lightPalette = {
    text: "#1E1E1E",
    dim: "#5B6472",
    accent: "#B45309",
    accentSoft: "#C2410C",
    border: "#5B6472",
    userBg: "#F3F0E8",
    userText: "#1E1E1E",
    systemText: "#4B5563",
    toolPendingBg: "#EFF6FF",
    toolSuccessBg: "#ECFDF5",
    toolErrorBg: "#FEF2F2",
    toolTitle: "#B45309",
    toolOutput: "#374151",
    quote: "#1D4ED8",
    quoteBorder: "#2563EB",
    code: "#92400E",
    codeBlock: "#F9FAFB",
    codeBorder: "#92400E",
    link: "#047857",
    error: "#DC2626",
    success: "#047857",
};
exports.palette = exports.lightMode ? exports.lightPalette : exports.darkPalette;
const fg = (hex) => (text) => chalk_1.default.hex(hex)(text);
const bg = (hex) => (text) => chalk_1.default.bgHex(hex)(text);
const syntaxTheme = (0, syntax_theme_js_1.createSyntaxTheme)(fg(exports.palette.code), exports.lightMode);
/**
 * Highlight code with syntax coloring.
 * Returns an array of lines with ANSI escape codes.
 */
function highlightCode(code, lang) {
    try {
        // Auto-detect can be slow for very large blocks; prefer explicit language when available.
        // Check if language is supported, fall back to auto-detect
        const language = lang && (0, cli_highlight_1.supportsLanguage)(lang) ? lang : undefined;
        const highlighted = (0, cli_highlight_1.highlight)(code, {
            language,
            theme: syntaxTheme,
            ignoreIllegals: true,
        });
        return highlighted.split("\n");
    }
    catch {
        // If highlighting fails, return plain code
        return code.split("\n").map((line) => fg(exports.palette.code)(line));
    }
}
exports.theme = {
    fg: fg(exports.palette.text),
    assistantText: (text) => text,
    dim: fg(exports.palette.dim),
    accent: fg(exports.palette.accent),
    accentSoft: fg(exports.palette.accentSoft),
    success: fg(exports.palette.success),
    error: fg(exports.palette.error),
    header: (text) => chalk_1.default.bold(fg(exports.palette.accent)(text)),
    system: fg(exports.palette.systemText),
    userBg: bg(exports.palette.userBg),
    userText: fg(exports.palette.userText),
    toolTitle: fg(exports.palette.toolTitle),
    toolOutput: fg(exports.palette.toolOutput),
    toolPendingBg: bg(exports.palette.toolPendingBg),
    toolSuccessBg: bg(exports.palette.toolSuccessBg),
    toolErrorBg: bg(exports.palette.toolErrorBg),
    border: fg(exports.palette.border),
    bold: (text) => chalk_1.default.bold(text),
    italic: (text) => chalk_1.default.italic(text),
};
exports.markdownTheme = {
    heading: (text) => chalk_1.default.bold(fg(exports.palette.accent)(text)),
    link: (text) => fg(exports.palette.link)(text),
    linkUrl: (text) => chalk_1.default.dim(text),
    code: (text) => fg(exports.palette.code)(text),
    codeBlock: (text) => fg(exports.palette.code)(text),
    codeBlockBorder: (text) => fg(exports.palette.codeBorder)(text),
    quote: (text) => fg(exports.palette.quote)(text),
    quoteBorder: (text) => fg(exports.palette.quoteBorder)(text),
    hr: (text) => fg(exports.palette.border)(text),
    listBullet: (text) => fg(exports.palette.accentSoft)(text),
    bold: (text) => chalk_1.default.bold(text),
    italic: (text) => chalk_1.default.italic(text),
    strikethrough: (text) => chalk_1.default.strikethrough(text),
    underline: (text) => chalk_1.default.underline(text),
    highlightCode,
};
const baseSelectListTheme = {
    selectedPrefix: (text) => fg(exports.palette.accent)(text),
    selectedText: (text) => chalk_1.default.bold(fg(exports.palette.accent)(text)),
    description: (text) => fg(exports.palette.dim)(text),
    scrollInfo: (text) => fg(exports.palette.dim)(text),
    noMatch: (text) => fg(exports.palette.dim)(text),
};
exports.selectListTheme = baseSelectListTheme;
exports.filterableSelectListTheme = {
    ...baseSelectListTheme,
    filterLabel: (text) => fg(exports.palette.dim)(text),
};
exports.settingsListTheme = {
    label: (text, selected) => selected ? chalk_1.default.bold(fg(exports.palette.accent)(text)) : fg(exports.palette.text)(text),
    value: (text, selected) => (selected ? fg(exports.palette.accentSoft)(text) : fg(exports.palette.dim)(text)),
    description: (text) => fg(exports.palette.systemText)(text),
    cursor: fg(exports.palette.accent)("→ "),
    hint: (text) => fg(exports.palette.dim)(text),
};
exports.editorTheme = {
    borderColor: (text) => fg(exports.palette.border)(text),
    selectList: exports.selectListTheme,
};
exports.searchableSelectListTheme = {
    ...baseSelectListTheme,
    searchPrompt: (text) => fg(exports.palette.accentSoft)(text),
    searchInput: (text) => fg(exports.palette.text)(text),
    matchHighlight: (text) => chalk_1.default.bold(fg(exports.palette.accent)(text)),
};
