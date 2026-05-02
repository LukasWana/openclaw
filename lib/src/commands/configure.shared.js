"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.select = exports.confirm = exports.text = exports.outro = exports.intro = exports.CONFIGURE_SECTION_OPTIONS = exports.CONFIGURE_WIZARD_SECTIONS = void 0;
exports.parseConfigureWizardSections = parseConfigureWizardSections;
const prompts_1 = require("@clack/prompts");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const prompt_style_js_1 = require("../terminal/prompt-style.js");
exports.CONFIGURE_WIZARD_SECTIONS = [
    "workspace",
    "model",
    "web",
    "gateway",
    "daemon",
    "channels",
    "plugins",
    "skills",
    "health",
];
function parseConfigureWizardSections(raw) {
    const sectionsRaw = Array.isArray(raw) ? (0, string_normalization_js_1.normalizeStringEntries)(raw) : [];
    if (sectionsRaw.length === 0) {
        return { sections: [], invalid: [] };
    }
    const invalid = sectionsRaw.filter((s) => !exports.CONFIGURE_WIZARD_SECTIONS.includes(s));
    const sections = sectionsRaw.filter((s) => exports.CONFIGURE_WIZARD_SECTIONS.includes(s));
    return { sections, invalid };
}
exports.CONFIGURE_SECTION_OPTIONS = [
    { value: "workspace", label: "Workspace", hint: "Set workspace + sessions" },
    { value: "model", label: "Model", hint: "Pick provider + credentials" },
    { value: "web", label: "Web tools", hint: "Configure web search (Perplexity/Brave) + fetch" },
    { value: "gateway", label: "Gateway", hint: "Port, bind, auth, tailscale" },
    {
        value: "daemon",
        label: "Daemon",
        hint: "Install/manage the background service",
    },
    {
        value: "channels",
        label: "Channels",
        hint: "Link WhatsApp/Telegram/etc and defaults",
    },
    { value: "plugins", label: "Plugins", hint: "Configure plugin settings (sandbox, tools, etc.)" },
    { value: "skills", label: "Skills", hint: "Install/enable workspace skills" },
    {
        value: "health",
        label: "Health check",
        hint: "Run gateway + channel checks",
    },
];
const intro = (message) => (0, prompts_1.intro)((0, prompt_style_js_1.stylePromptTitle)(message) ?? message);
exports.intro = intro;
const outro = (message) => (0, prompts_1.outro)((0, prompt_style_js_1.stylePromptTitle)(message) ?? message);
exports.outro = outro;
const text = (params) => (0, prompts_1.text)({
    ...params,
    message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
});
exports.text = text;
const confirm = (params) => (0, prompts_1.confirm)({
    ...params,
    message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
});
exports.confirm = confirm;
const select = (params) => (0, prompts_1.select)({
    ...params,
    message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
    options: params.options.map((opt) => opt.hint === undefined ? opt : { ...opt, hint: (0, prompt_style_js_1.stylePromptHint)(opt.hint) }),
});
exports.select = select;
