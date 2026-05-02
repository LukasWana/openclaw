"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tokenizedOptionFilter = tokenizedOptionFilter;
exports.createClackPrompter = createClackPrompter;
const prompts_1 = require("@clack/prompts");
const progress_js_1 = require("../cli/progress.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ansi_js_1 = require("../terminal/ansi.js");
const note_js_1 = require("../terminal/note.js");
const prompt_style_js_1 = require("../terminal/prompt-style.js");
const theme_js_1 = require("../terminal/theme.js");
const prompts_js_1 = require("./prompts.js");
function guardCancel(value) {
    if ((0, prompts_1.isCancel)(value)) {
        (0, prompts_1.cancel)((0, prompt_style_js_1.stylePromptTitle)("Setup cancelled.") ?? "Setup cancelled.");
        throw new prompts_js_1.WizardCancelledError();
    }
    return value;
}
function normalizeSearchTokens(search) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(search)
        .split(/\s+/)
        .map((token) => token.trim())
        .filter((token) => token.length > 0);
}
function buildOptionSearchText(option) {
    const label = (0, ansi_js_1.stripAnsi)(option.label ?? "");
    const hint = (0, ansi_js_1.stripAnsi)(option.hint ?? "");
    const value = String(option.value ?? "");
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(`${label} ${hint} ${value}`);
}
function tokenizedOptionFilter(search, option) {
    const tokens = normalizeSearchTokens(search);
    if (tokens.length === 0) {
        return true;
    }
    const haystack = buildOptionSearchText(option);
    return tokens.every((token) => haystack.includes(token));
}
function createClackPrompter() {
    return {
        intro: async (title) => {
            (0, prompts_1.intro)((0, prompt_style_js_1.stylePromptTitle)(title) ?? title);
        },
        outro: async (message) => {
            (0, prompts_1.outro)((0, prompt_style_js_1.stylePromptTitle)(message) ?? message);
        },
        note: async (message, title) => {
            (0, note_js_1.note)(message, title);
        },
        select: async (params) => guardCancel(await (0, prompts_1.select)({
            message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
            options: params.options.map((opt) => {
                const base = { value: opt.value, label: opt.label };
                return opt.hint === undefined ? base : { ...base, hint: (0, prompt_style_js_1.stylePromptHint)(opt.hint) };
            }),
            initialValue: params.initialValue,
        })),
        multiselect: async (params) => {
            const options = params.options.map((opt) => {
                const base = { value: opt.value, label: opt.label };
                return opt.hint === undefined ? base : { ...base, hint: (0, prompt_style_js_1.stylePromptHint)(opt.hint) };
            });
            if (params.searchable) {
                return guardCancel(await (0, prompts_1.autocompleteMultiselect)({
                    message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
                    options,
                    initialValues: params.initialValues,
                    filter: tokenizedOptionFilter,
                }));
            }
            return guardCancel(await (0, prompts_1.multiselect)({
                message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
                options,
                initialValues: params.initialValues,
            }));
        },
        text: async (params) => {
            const validate = params.validate;
            return guardCancel(await (0, prompts_1.text)({
                message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
                initialValue: params.initialValue,
                placeholder: params.placeholder,
                validate: validate ? (value) => validate(value ?? "") : undefined,
            }));
        },
        confirm: async (params) => guardCancel(await (0, prompts_1.confirm)({
            message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
            initialValue: params.initialValue,
        })),
        progress: (label) => {
            const spin = (0, prompts_1.spinner)();
            spin.start(theme_js_1.theme.accent(label));
            const osc = (0, progress_js_1.createCliProgress)({
                label,
                indeterminate: true,
                enabled: true,
                fallback: "none",
            });
            return {
                update: (message) => {
                    spin.message(theme_js_1.theme.accent(message));
                    osc.setLabel(message);
                },
                stop: (message) => {
                    osc.done();
                    spin.stop(message);
                },
            };
        },
    };
}
