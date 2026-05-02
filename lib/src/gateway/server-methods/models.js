"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modelsHandlers = void 0;
const defaults_js_1 = require("../../agents/defaults.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const config_js_1 = require("../../config/config.js");
const index_js_1 = require("../protocol/index.js");
exports.modelsHandlers = {
    "models.list": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateModelsListParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid models.list params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateModelsListParams.errors)}`));
            return;
        }
        try {
            const catalog = await context.loadGatewayModelCatalog();
            const cfg = (0, config_js_1.loadConfig)();
            const { allowedCatalog } = (0, model_selection_js_1.buildAllowedModelSet)({
                cfg,
                catalog,
                defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
            });
            const models = allowedCatalog.length > 0 ? allowedCatalog : catalog;
            respond(true, { models }, undefined);
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, String(err)));
        }
    },
};
