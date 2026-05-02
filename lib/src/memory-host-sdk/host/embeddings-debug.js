"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.debugEmbeddingsLog = debugEmbeddingsLog;
const env_js_1 = require("../../infra/env.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const debugEmbeddings = (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_DEBUG_MEMORY_EMBEDDINGS);
const log = (0, subsystem_js_1.createSubsystemLogger)("memory/embeddings");
function debugEmbeddingsLog(message, meta) {
    if (!debugEmbeddings) {
        return;
    }
    const suffix = meta ? ` ${JSON.stringify(meta)}` : "";
    log.raw(`${message}${suffix}`);
}
