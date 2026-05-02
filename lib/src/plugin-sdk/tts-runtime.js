"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.textToSpeechTelephony = exports.textToSpeech = exports.synthesizeSpeech = exports.setTtsProvider = exports.setTtsMaxLength = exports.setTtsEnabled = exports.setTtsAutoMode = exports.setSummarizationEnabled = exports.setLastTtsAttempt = exports.resolveTtsProviderOrder = exports.resolveTtsPrefsPath = exports.resolveTtsConfig = exports.resolveTtsAutoMode = exports.resolveExplicitTtsOverrides = exports.maybeApplyTtsToPayload = exports.listSpeechVoices = exports.isTtsProviderConfigured = exports.isTtsEnabled = exports.isSummarizationEnabled = exports.getTtsProvider = exports.getTtsMaxLength = exports.getResolvedSpeechProviderConfig = exports.getLastTtsAttempt = exports.buildTtsSystemPromptHint = exports._test = void 0;
const facade_runtime_js_1 = require("./facade-runtime.js");
function loadFacadeModule() {
    return (0, facade_runtime_js_1.loadActivatedBundledPluginPublicSurfaceModuleSync)({
        dirName: "speech-core",
        artifactBasename: "runtime-api.js",
    });
}
exports._test = (0, facade_runtime_js_1.createLazyFacadeObjectValue)(() => loadFacadeModule()._test);
exports.buildTtsSystemPromptHint = createLazyFacadeValue("buildTtsSystemPromptHint");
exports.getLastTtsAttempt = createLazyFacadeValue("getLastTtsAttempt");
exports.getResolvedSpeechProviderConfig = createLazyFacadeValue("getResolvedSpeechProviderConfig");
exports.getTtsMaxLength = createLazyFacadeValue("getTtsMaxLength");
exports.getTtsProvider = createLazyFacadeValue("getTtsProvider");
exports.isSummarizationEnabled = createLazyFacadeValue("isSummarizationEnabled");
exports.isTtsEnabled = createLazyFacadeValue("isTtsEnabled");
exports.isTtsProviderConfigured = createLazyFacadeValue("isTtsProviderConfigured");
exports.listSpeechVoices = createLazyFacadeValue("listSpeechVoices");
exports.maybeApplyTtsToPayload = createLazyFacadeValue("maybeApplyTtsToPayload");
exports.resolveExplicitTtsOverrides = createLazyFacadeValue("resolveExplicitTtsOverrides");
exports.resolveTtsAutoMode = createLazyFacadeValue("resolveTtsAutoMode");
exports.resolveTtsConfig = createLazyFacadeValue("resolveTtsConfig");
exports.resolveTtsPrefsPath = createLazyFacadeValue("resolveTtsPrefsPath");
exports.resolveTtsProviderOrder = createLazyFacadeValue("resolveTtsProviderOrder");
exports.setLastTtsAttempt = createLazyFacadeValue("setLastTtsAttempt");
exports.setSummarizationEnabled = createLazyFacadeValue("setSummarizationEnabled");
exports.setTtsAutoMode = createLazyFacadeValue("setTtsAutoMode");
exports.setTtsEnabled = createLazyFacadeValue("setTtsEnabled");
exports.setTtsMaxLength = createLazyFacadeValue("setTtsMaxLength");
exports.setTtsProvider = createLazyFacadeValue("setTtsProvider");
exports.synthesizeSpeech = createLazyFacadeValue("synthesizeSpeech");
exports.textToSpeech = createLazyFacadeValue("textToSpeech");
exports.textToSpeechTelephony = createLazyFacadeValue("textToSpeechTelephony");
function createLazyFacadeValue(key) {
    return ((...args) => {
        const value = loadFacadeModule()[key];
        if (typeof value !== "function") {
            return value;
        }
        return value(...args);
    });
}
