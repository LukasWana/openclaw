"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modelsSetCommand = modelsSetCommand;
const logging_js_1 = require("../../config/logging.js");
const model_input_js_1 = require("../../config/model-input.js");
const shared_js_1 = require("./shared.js");
async function modelsSetCommand(modelRaw, runtime) {
    const updated = await (0, shared_js_1.updateConfig)((cfg) => {
        return (0, shared_js_1.applyDefaultModelPrimaryUpdate)({ cfg, modelRaw, field: "model" });
    });
    (0, logging_js_1.logConfigUpdated)(runtime);
    runtime.log(`Default model: ${(0, model_input_js_1.resolveAgentModelPrimaryValue)(updated.agents?.defaults?.model) ?? modelRaw}`);
}
