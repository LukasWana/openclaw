"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectStyled = selectStyled;
const prompts_1 = require("@clack/prompts");
const prompt_style_js_1 = require("./prompt-style.js");
function selectStyled(params) {
    return (0, prompts_1.select)({
        ...params,
        message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
        options: params.options.map((opt) => opt.hint === undefined ? opt : { ...opt, hint: (0, prompt_style_js_1.stylePromptHint)(opt.hint) }),
    });
}
