"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseImageGenerationModelRef = parseImageGenerationModelRef;
const model_ref_js_1 = require("../media-generation/model-ref.js");
function parseImageGenerationModelRef(raw) {
    return (0, model_ref_js_1.parseGenerationModelRef)(raw);
}
