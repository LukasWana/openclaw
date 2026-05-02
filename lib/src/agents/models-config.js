"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetModelsJsonReadyCacheForTest = void 0;
exports.ensureModelsFileModeForModelsJson = ensureModelsFileModeForModelsJson;
exports.writeModelsFileAtomicForModelsJson = writeModelsFileAtomicForModelsJson;
exports.ensureOpenClawModelsJson = ensureOpenClawModelsJson;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../config/config.js");
const env_vars_js_1 = require("../config/env-vars.js");
const agent_paths_js_1 = require("./agent-paths.js");
const models_config_state_js_1 = require("./models-config-state.js");
const models_config_plan_js_1 = require("./models-config.plan.js");
var models_config_state_js_2 = require("./models-config-state.js");
Object.defineProperty(exports, "resetModelsJsonReadyCacheForTest", { enumerable: true, get: function () { return models_config_state_js_2.resetModelsJsonReadyCacheForTest; } });
async function readFileMtimeMs(pathname) {
    try {
        const stat = await promises_1.default.stat(pathname);
        return Number.isFinite(stat.mtimeMs) ? stat.mtimeMs : null;
    }
    catch {
        return null;
    }
}
function stableStringify(value) {
    if (value === null || typeof value !== "object") {
        return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
        return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
    }
    const entries = Object.entries(value).toSorted(([a], [b]) => a.localeCompare(b));
    return `{${entries
        .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
        .join(",")}}`;
}
async function buildModelsJsonFingerprint(params) {
    const authProfilesMtimeMs = await readFileMtimeMs(node_path_1.default.join(params.agentDir, "auth-profiles.json"));
    const modelsFileMtimeMs = await readFileMtimeMs(node_path_1.default.join(params.agentDir, "models.json"));
    const envShape = (0, env_vars_js_1.createConfigRuntimeEnv)(params.config, {});
    return stableStringify({
        config: params.config,
        sourceConfigForSecrets: params.sourceConfigForSecrets,
        envShape,
        authProfilesMtimeMs,
        modelsFileMtimeMs,
    });
}
async function readExistingModelsFile(pathname) {
    try {
        const raw = await promises_1.default.readFile(pathname, "utf8");
        return {
            raw,
            parsed: JSON.parse(raw),
        };
    }
    catch {
        return {
            raw: "",
            parsed: null,
        };
    }
}
async function ensureModelsFileModeForModelsJson(pathname) {
    await promises_1.default.chmod(pathname, 0o600).catch(() => {
        // best-effort
    });
}
async function writeModelsFileAtomicForModelsJson(targetPath, contents) {
    const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    await promises_1.default.writeFile(tempPath, contents, { mode: 0o600 });
    await promises_1.default.rename(tempPath, targetPath);
}
function resolveModelsConfigInput(config) {
    const runtimeSource = (0, config_js_1.getRuntimeConfigSourceSnapshot)();
    if (!config) {
        const loaded = (0, config_js_1.loadConfig)();
        return {
            config: runtimeSource ?? loaded,
            sourceConfigForSecrets: runtimeSource ?? loaded,
        };
    }
    if (!runtimeSource) {
        return {
            config,
            sourceConfigForSecrets: config,
        };
    }
    const projected = (0, config_js_1.projectConfigOntoRuntimeSourceSnapshot)(config);
    return {
        config: projected,
        // If projection is skipped (for example incompatible top-level shape),
        // keep managed secret persistence anchored to the active source snapshot.
        sourceConfigForSecrets: projected === config ? runtimeSource : projected,
    };
}
async function withModelsJsonWriteLock(targetPath, run) {
    const prior = models_config_state_js_1.MODELS_JSON_STATE.writeLocks.get(targetPath) ?? Promise.resolve();
    let release = () => { };
    const gate = new Promise((resolve) => {
        release = resolve;
    });
    const pending = prior.then(() => gate);
    models_config_state_js_1.MODELS_JSON_STATE.writeLocks.set(targetPath, pending);
    try {
        await prior;
        return await run();
    }
    finally {
        release();
        if (models_config_state_js_1.MODELS_JSON_STATE.writeLocks.get(targetPath) === pending) {
            models_config_state_js_1.MODELS_JSON_STATE.writeLocks.delete(targetPath);
        }
    }
}
async function ensureOpenClawModelsJson(config, agentDirOverride) {
    const resolved = resolveModelsConfigInput(config);
    const cfg = resolved.config;
    const agentDir = agentDirOverride?.trim() ? agentDirOverride.trim() : (0, agent_paths_js_1.resolveOpenClawAgentDir)();
    const targetPath = node_path_1.default.join(agentDir, "models.json");
    const fingerprint = await buildModelsJsonFingerprint({
        config: cfg,
        sourceConfigForSecrets: resolved.sourceConfigForSecrets,
        agentDir,
    });
    const cached = models_config_state_js_1.MODELS_JSON_STATE.readyCache.get(targetPath);
    if (cached) {
        const settled = await cached;
        if (settled.fingerprint === fingerprint) {
            await ensureModelsFileModeForModelsJson(targetPath);
            return settled.result;
        }
    }
    const pending = withModelsJsonWriteLock(targetPath, async () => {
        // Ensure config env vars (e.g. AWS_PROFILE, AWS_ACCESS_KEY_ID) are
        // are available to provider discovery without mutating process.env.
        const env = (0, env_vars_js_1.createConfigRuntimeEnv)(cfg);
        const existingModelsFile = await readExistingModelsFile(targetPath);
        const plan = await (0, models_config_plan_js_1.planOpenClawModelsJson)({
            cfg,
            sourceConfigForSecrets: resolved.sourceConfigForSecrets,
            agentDir,
            env,
            existingRaw: existingModelsFile.raw,
            existingParsed: existingModelsFile.parsed,
        });
        if (plan.action === "skip") {
            return { fingerprint, result: { agentDir, wrote: false } };
        }
        if (plan.action === "noop") {
            await ensureModelsFileModeForModelsJson(targetPath);
            return { fingerprint, result: { agentDir, wrote: false } };
        }
        await promises_1.default.mkdir(agentDir, { recursive: true, mode: 0o700 });
        await writeModelsFileAtomicForModelsJson(targetPath, plan.contents);
        await ensureModelsFileModeForModelsJson(targetPath);
        return { fingerprint, result: { agentDir, wrote: true } };
    });
    models_config_state_js_1.MODELS_JSON_STATE.readyCache.set(targetPath, pending);
    try {
        const settled = await pending;
        return settled.result;
    }
    catch (error) {
        if (models_config_state_js_1.MODELS_JSON_STATE.readyCache.get(targetPath) === pending) {
            models_config_state_js_1.MODELS_JSON_STATE.readyCache.delete(targetPath);
        }
        throw error;
    }
}
