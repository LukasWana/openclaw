"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modelsImageFallbacksListCommand = modelsImageFallbacksListCommand;
exports.modelsImageFallbacksAddCommand = modelsImageFallbacksAddCommand;
exports.modelsImageFallbacksRemoveCommand = modelsImageFallbacksRemoveCommand;
exports.modelsImageFallbacksClearCommand = modelsImageFallbacksClearCommand;
const fallbacks_shared_js_1 = require("./fallbacks-shared.js");
async function modelsImageFallbacksListCommand(opts, runtime) {
    return await (0, fallbacks_shared_js_1.listFallbacksCommand)({ label: "Image fallbacks", key: "imageModel" }, opts, runtime);
}
async function modelsImageFallbacksAddCommand(modelRaw, runtime) {
    return await (0, fallbacks_shared_js_1.addFallbackCommand)({ label: "Image fallbacks", key: "imageModel", logPrefix: "Image fallbacks" }, modelRaw, runtime);
}
async function modelsImageFallbacksRemoveCommand(modelRaw, runtime) {
    return await (0, fallbacks_shared_js_1.removeFallbackCommand)({
        label: "Image fallbacks",
        key: "imageModel",
        notFoundLabel: "Image fallback",
        logPrefix: "Image fallbacks",
    }, modelRaw, runtime);
}
async function modelsImageFallbacksClearCommand(runtime) {
    return await (0, fallbacks_shared_js_1.clearFallbacksCommand)({ key: "imageModel", clearedMessage: "Image fallback list cleared." }, runtime);
}
