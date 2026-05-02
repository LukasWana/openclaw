"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyDefaultModelChoice = applyDefaultModelChoice;
const model_allowlist_js_1 = require("./model-allowlist.js");
async function applyDefaultModelChoice(params) {
    if (params.setDefaultModel) {
        const next = params.applyDefaultConfig(params.config);
        if (params.noteDefault) {
            await params.prompter.note(`Default model set to ${params.noteDefault}`, "Model configured");
        }
        return { config: next };
    }
    const next = params.applyProviderConfig(params.config);
    const nextWithModel = (0, model_allowlist_js_1.ensureModelAllowlistEntry)({
        cfg: next,
        modelRef: params.defaultModel,
    });
    await params.noteAgentModel(params.defaultModel);
    return { config: nextWithModel, agentModelOverride: params.defaultModel };
}
