"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupCommand = setupCommand;
const promises_1 = __importDefault(require("node:fs/promises"));
const json5_1 = __importDefault(require("json5"));
const zod_1 = require("zod");
const runtime_js_1 = require("../runtime.js");
const utils_js_1 = require("../utils.js");
const zod_parse_js_1 = require("../utils/zod-parse.js");
const JsonRecordSchema = zod_1.z.record(zod_1.z.string(), zod_1.z.unknown());
async function createDefaultConfigIO() {
    const { createConfigIO } = await Promise.resolve().then(() => __importStar(require("../config/io.js")));
    return createConfigIO();
}
async function resolveDefaultAgentWorkspaceDir(deps) {
    const override = deps.defaultAgentWorkspaceDir;
    if (typeof override === "string") {
        return override;
    }
    if (typeof override === "function") {
        return await override();
    }
    const { DEFAULT_AGENT_WORKSPACE_DIR } = await Promise.resolve().then(() => __importStar(require("../agents/workspace.js")));
    return DEFAULT_AGENT_WORKSPACE_DIR;
}
async function ensureDefaultAgentWorkspace(params) {
    const { ensureAgentWorkspace } = await Promise.resolve().then(() => __importStar(require("../agents/workspace.js")));
    return ensureAgentWorkspace(params);
}
async function writeDefaultConfigFile(config) {
    const { writeConfigFile } = await Promise.resolve().then(() => __importStar(require("../config/io.js")));
    await writeConfigFile(config);
}
async function formatDefaultConfigPath(configPath) {
    const { formatConfigPath } = await Promise.resolve().then(() => __importStar(require("../config/logging.js")));
    return formatConfigPath(configPath);
}
async function logDefaultConfigUpdated(runtime, opts) {
    const { logConfigUpdated } = await Promise.resolve().then(() => __importStar(require("../config/logging.js")));
    logConfigUpdated(runtime, opts);
}
async function resolveDefaultSessionTranscriptsDir() {
    const { resolveSessionTranscriptsDir } = await Promise.resolve().then(() => __importStar(require("../config/sessions.js")));
    return resolveSessionTranscriptsDir();
}
async function readConfigFileRaw(configPath) {
    try {
        const raw = await promises_1.default.readFile(configPath, "utf-8");
        const parsed = (0, zod_parse_js_1.safeParseWithSchema)(JsonRecordSchema, json5_1.default.parse(raw));
        return { exists: true, parsed: (parsed ?? {}) };
    }
    catch {
        return { exists: false, parsed: {} };
    }
}
async function setupCommand(opts, runtime = runtime_js_1.defaultRuntime, deps = {}) {
    const desiredWorkspace = typeof opts?.workspace === "string" && opts.workspace.trim()
        ? opts.workspace.trim()
        : undefined;
    const io = deps.createConfigIO?.() ?? (await createDefaultConfigIO());
    const configPath = io.configPath;
    const existingRaw = await readConfigFileRaw(configPath);
    const cfg = existingRaw.parsed;
    const defaults = cfg.agents?.defaults ?? {};
    const workspace = desiredWorkspace ?? defaults.workspace ?? (await resolveDefaultAgentWorkspaceDir(deps));
    const next = {
        ...cfg,
        agents: {
            ...cfg.agents,
            defaults: {
                ...defaults,
                workspace,
            },
        },
        gateway: {
            ...cfg.gateway,
            mode: cfg.gateway?.mode ?? "local",
        },
    };
    if (!existingRaw.exists ||
        defaults.workspace !== workspace ||
        cfg.gateway?.mode !== next.gateway?.mode) {
        await (deps.writeConfigFile ?? writeDefaultConfigFile)(next);
        if (!existingRaw.exists) {
            const formatConfigPath = deps.formatConfigPath ?? formatDefaultConfigPath;
            runtime.log(`Wrote ${await formatConfigPath(configPath)}`);
        }
        else {
            const updates = [];
            if (defaults.workspace !== workspace) {
                updates.push("set agents.defaults.workspace");
            }
            if (cfg.gateway?.mode !== next.gateway?.mode) {
                updates.push("set gateway.mode");
            }
            const suffix = updates.length > 0 ? `(${updates.join(", ")})` : undefined;
            await (deps.logConfigUpdated ?? logDefaultConfigUpdated)(runtime, {
                path: configPath,
                suffix,
            });
        }
    }
    else {
        const formatConfigPath = deps.formatConfigPath ?? formatDefaultConfigPath;
        runtime.log(`Config OK: ${await formatConfigPath(configPath)}`);
    }
    const ws = await (deps.ensureAgentWorkspace ?? ensureDefaultAgentWorkspace)({
        dir: workspace,
        ensureBootstrapFiles: !next.agents?.defaults?.skipBootstrap,
    });
    runtime.log(`Workspace OK: ${(0, utils_js_1.shortenHomePath)(ws.dir)}`);
    const sessionsDir = await (deps.resolveSessionTranscriptsDir ?? resolveDefaultSessionTranscriptsDir)();
    await (deps.mkdir ?? promises_1.default.mkdir)(sessionsDir, { recursive: true });
    runtime.log(`Sessions OK: ${(0, utils_js_1.shortenHomePath)(sessionsDir)}`);
}
