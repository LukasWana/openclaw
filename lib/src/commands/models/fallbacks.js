"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modelsFallbacksListCommand = modelsFallbacksListCommand;
exports.modelsFallbacksAddCommand = modelsFallbacksAddCommand;
exports.modelsFallbacksRemoveCommand = modelsFallbacksRemoveCommand;
exports.modelsFallbacksClearCommand = modelsFallbacksClearCommand;
const fallbacks_shared_js_1 = require("./fallbacks-shared.js");
async function modelsFallbacksListCommand(opts, runtime) {
    return await (0, fallbacks_shared_js_1.listFallbacksCommand)({ label: "Fallbacks", key: "model" }, opts, runtime);
}
async function modelsFallbacksAddCommand(modelRaw, runtime) {
    return await (0, fallbacks_shared_js_1.addFallbackCommand)({ label: "Fallbacks", key: "model", logPrefix: "Fallbacks" }, modelRaw, runtime);
}
async function modelsFallbacksRemoveCommand(modelRaw, runtime) {
    return await (0, fallbacks_shared_js_1.removeFallbackCommand)({
        label: "Fallbacks",
        key: "model",
        notFoundLabel: "Fallback",
        logPrefix: "Fallbacks",
    }, modelRaw, runtime);
}
async function modelsFallbacksClearCommand(runtime) {
    return await (0, fallbacks_shared_js_1.clearFallbacksCommand)({ key: "model", clearedMessage: "Fallback list cleared." }, runtime);
}
