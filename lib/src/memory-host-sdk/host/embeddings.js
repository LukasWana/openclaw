"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_LOCAL_MODEL = void 0;
exports.createLocalEmbeddingProvider = createLocalEmbeddingProvider;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const embedding_vectors_js_1 = require("./embedding-vectors.js");
const node_llama_js_1 = require("./node-llama.js");
exports.DEFAULT_LOCAL_MODEL = "hf:ggml-org/embeddinggemma-300m-qat-q8_0-GGUF/embeddinggemma-300m-qat-Q8_0.gguf";
async function createLocalEmbeddingProvider(options) {
    const modelPath = (0, string_coerce_js_1.normalizeOptionalString)(options.local?.modelPath) || exports.DEFAULT_LOCAL_MODEL;
    const modelCacheDir = (0, string_coerce_js_1.normalizeOptionalString)(options.local?.modelCacheDir);
    // Lazy-load node-llama-cpp to keep startup light unless local is enabled.
    const { getLlama, resolveModelFile, LlamaLogLevel } = await (0, node_llama_js_1.importNodeLlamaCpp)();
    let llama = null;
    let embeddingModel = null;
    let embeddingContext = null;
    let initPromise = null;
    const ensureContext = async () => {
        if (embeddingContext) {
            return embeddingContext;
        }
        if (initPromise) {
            return initPromise;
        }
        initPromise = (async () => {
            try {
                if (!llama) {
                    llama = await getLlama({ logLevel: LlamaLogLevel.error });
                }
                if (!embeddingModel) {
                    const resolved = await resolveModelFile(modelPath, modelCacheDir || undefined);
                    embeddingModel = await llama.loadModel({ modelPath: resolved });
                }
                if (!embeddingContext) {
                    embeddingContext = await embeddingModel.createEmbeddingContext();
                }
                return embeddingContext;
            }
            catch (err) {
                initPromise = null;
                throw err;
            }
        })();
        return initPromise;
    };
    return {
        id: "local",
        model: modelPath,
        embedQuery: async (text) => {
            const ctx = await ensureContext();
            const embedding = await ctx.getEmbeddingFor(text);
            return (0, embedding_vectors_js_1.sanitizeAndNormalizeEmbedding)(Array.from(embedding.vector));
        },
        embedBatch: async (texts) => {
            const ctx = await ensureContext();
            const embeddings = await Promise.all(texts.map(async (text) => {
                const embedding = await ctx.getEmbeddingFor(text);
                return (0, embedding_vectors_js_1.sanitizeAndNormalizeEmbedding)(Array.from(embedding.vector));
            }));
            return embeddings;
        },
    };
}
