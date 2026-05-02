"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modelsSetImageCommand = modelsSetImageCommand;
const logging_js_1 = require("../../config/logging.js");
const model_input_js_1 = require("../../config/model-input.js");
const shared_js_1 = require("./shared.js");
async function modelsSetImageCommand(modelRaw, runtime) {
    const updated = await (0, shared_js_1.updateConfig)((cfg) => {
        return (0, shared_js_1.applyDefaultModelPrimaryUpdate)({ cfg, modelRaw, field: "imageModel" });
    });
    (0, logging_js_1.logConfigUpdated)(runtime);
    runtime.log(`Image model: ${(0, model_input_js_1.resolveAgentModelPrimaryValue)(updated.agents?.defaults?.imageModel) ?? modelRaw}`);
}
