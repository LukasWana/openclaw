"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveDefaultModel = resolveDefaultModel;
const model_selection_js_1 = require("../../agents/model-selection.js");
function resolveDefaultModel(params) {
    const mainModel = (0, model_selection_js_1.resolveDefaultModelForAgent)({
        cfg: params.cfg,
        agentId: params.agentId,
    });
    const defaultProvider = mainModel.provider;
    const defaultModel = mainModel.model;
    const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({
        cfg: params.cfg,
        defaultProvider,
    });
    return { defaultProvider, defaultModel, aliasIndex };
}
