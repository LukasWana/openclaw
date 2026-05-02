"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseMusicGenerationModelRef = parseMusicGenerationModelRef;
const model_ref_js_1 = require("../media-generation/model-ref.js");
function parseMusicGenerationModelRef(raw) {
    return (0, model_ref_js_1.parseGenerationModelRef)(raw);
}
