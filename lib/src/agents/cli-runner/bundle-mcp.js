"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.prepareCliBundleMcpConfig = prepareCliBundleMcpConfig;
const node_crypto_1 = __importDefault(require("node:crypto"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const merge_patch_js_1 = require("../../config/merge-patch.js");
const bundle_mcp_js_1 = require("../../plugins/bundle-mcp.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const toml_inline_js_1 = require("./toml-inline.js");
function resolveBundleMcpMode(mode) {
    return mode ?? "claude-config-file";
}
async function readExternalMcpConfig(configPath) {
    try {
        const raw = JSON.parse(await promises_1.default.readFile(configPath, "utf-8"));
        return { mcpServers: (0, bundle_mcp_js_1.extractMcpServerMap)(raw) };
    }
    catch {
        return { mcpServers: {} };
    }
}
async function readJsonObject(filePath) {
    try {
        const raw = JSON.parse(await promises_1.default.readFile(filePath, "utf-8"));
        return raw && typeof raw === "object" && !Array.isArray(raw)
            ? { ...raw }
            : {};
    }
    catch {
        return {};
    }
}
function findMcpConfigPath(args) {
    if (!args?.length) {
        return undefined;
    }
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i] ?? "";
        if (arg === "--mcp-config") {
            return (0, string_coerce_js_1.normalizeOptionalString)(args[i + 1]);
        }
        if (arg.startsWith("--mcp-config=")) {
            return (0, string_coerce_js_1.normalizeOptionalString)(arg.slice("--mcp-config=".length));
        }
    }
    return undefined;
}
function injectClaudeMcpConfigArgs(args, mcpConfigPath) {
    const next = [];
    for (let i = 0; i < (args?.length ?? 0); i += 1) {
        const arg = args?.[i] ?? "";
        if (arg === "--strict-mcp-config") {
            continue;
        }
        if (arg === "--mcp-config") {
            i += 1;
            continue;
        }
        if (arg.startsWith("--mcp-config=")) {
            continue;
        }
        next.push(arg);
    }
    next.push("--strict-mcp-config", "--mcp-config", mcpConfigPath);
    return next;
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function normalizeStringArray(value) {
    return Array.isArray(value) && value.every((entry) => typeof entry === "string")
        ? [...value]
        : undefined;
}
function normalizeStringRecord(value) {
    if (!isRecord(value)) {
        return undefined;
    }
    const entries = Object.entries(value).filter((entry) => {
        return typeof entry[1] === "string";
    });
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}
function decodeHeaderEnvPlaceholder(value) {
    const bearerMatch = /^Bearer \${([A-Z0-9_]+)}$/.exec(value);
    if (bearerMatch) {
        return { envVar: bearerMatch[1], bearer: true };
    }
    const envMatch = /^\${([A-Z0-9_]+)}$/.exec(value);
    if (envMatch) {
        return { envVar: envMatch[1], bearer: false };
    }
    return null;
}
function applyCommonServerConfig(next, server) {
    if (typeof server.command === "string") {
        next.command = server.command;
    }
    const args = normalizeStringArray(server.args);
    if (args) {
        next.args = args;
    }
    const env = normalizeStringRecord(server.env);
    if (env) {
        next.env = env;
    }
    if (typeof server.cwd === "string") {
        next.cwd = server.cwd;
    }
    if (typeof server.url === "string") {
        next.url = server.url;
    }
}
function normalizeCodexServerConfig(server) {
    const next = {};
    applyCommonServerConfig(next, server);
    const httpHeaders = normalizeStringRecord(server.headers);
    if (httpHeaders) {
        const staticHeaders = {};
        const envHeaders = {};
        for (const [name, value] of Object.entries(httpHeaders)) {
            const decoded = decodeHeaderEnvPlaceholder(value);
            if (!decoded) {
                staticHeaders[name] = value;
                continue;
            }
            if (decoded.bearer && (0, string_coerce_js_1.normalizeOptionalLowercaseString)(name) === "authorization") {
                next.bearer_token_env_var = decoded.envVar;
                continue;
            }
            envHeaders[name] = decoded.envVar;
        }
        if (Object.keys(staticHeaders).length > 0) {
            next.http_headers = staticHeaders;
        }
        if (Object.keys(envHeaders).length > 0) {
            next.env_http_headers = envHeaders;
        }
    }
    return next;
}
function resolveEnvPlaceholder(value, inheritedEnv) {
    const decoded = decodeHeaderEnvPlaceholder(value);
    if (!decoded) {
        return value;
    }
    const resolved = inheritedEnv?.[decoded.envVar] ?? process.env[decoded.envVar] ?? "";
    return decoded.bearer ? `Bearer ${resolved}` : resolved;
}
function normalizeGeminiServerConfig(server, inheritedEnv) {
    const next = {};
    applyCommonServerConfig(next, server);
    if (typeof server.type === "string") {
        next.type = server.type;
    }
    const headers = normalizeStringRecord(server.headers);
    if (headers) {
        next.headers = Object.fromEntries(Object.entries(headers).map(([name, value]) => [
            name,
            resolveEnvPlaceholder(value, inheritedEnv),
        ]));
    }
    if (typeof server.trust === "boolean") {
        next.trust = server.trust;
    }
    return next;
}
function injectCodexMcpConfigArgs(args, config) {
    const overrides = (0, toml_inline_js_1.serializeTomlInlineValue)(Object.fromEntries(Object.entries(config.mcpServers).map(([name, server]) => [
        name,
        normalizeCodexServerConfig(server),
    ])));
    return [...(args ?? []), "-c", `mcp_servers=${overrides}`];
}
async function writeGeminiSystemSettings(mergedConfig, inheritedEnv) {
    const tempDir = await promises_1.default.mkdtemp(node_path_1.default.join(node_os_1.default.tmpdir(), "openclaw-gemini-mcp-"));
    const settingsPath = node_path_1.default.join(tempDir, "settings.json");
    const existingSettingsPath = inheritedEnv?.GEMINI_CLI_SYSTEM_SETTINGS_PATH ?? process.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH;
    const base = typeof existingSettingsPath === "string" && existingSettingsPath.trim()
        ? await readJsonObject(existingSettingsPath)
        : {};
    const normalizedConfig = {
        mcpServers: Object.fromEntries(Object.entries(mergedConfig.mcpServers).map(([name, server]) => [
            name,
            normalizeGeminiServerConfig(server, inheritedEnv),
        ])),
    };
    const settings = (0, merge_patch_js_1.applyMergePatch)(base, {
        mcp: {
            allowed: Object.keys(normalizedConfig.mcpServers),
        },
        mcpServers: normalizedConfig.mcpServers,
    });
    await promises_1.default.writeFile(settingsPath, `${JSON.stringify(settings, null, 2)}\n`, "utf-8");
    return {
        env: {
            ...inheritedEnv,
            GEMINI_CLI_SYSTEM_SETTINGS_PATH: settingsPath,
        },
        cleanup: async () => {
            await promises_1.default.rm(tempDir, { recursive: true, force: true });
        },
    };
}
async function prepareModeSpecificBundleMcpConfig(params) {
    const serializedConfig = `${JSON.stringify(params.mergedConfig, null, 2)}\n`;
    const mcpConfigHash = node_crypto_1.default.createHash("sha256").update(serializedConfig).digest("hex");
    if (params.mode === "codex-config-overrides") {
        return {
            backend: {
                ...params.backend,
                args: injectCodexMcpConfigArgs(params.backend.args, params.mergedConfig),
                resumeArgs: injectCodexMcpConfigArgs(params.backend.resumeArgs ?? params.backend.args ?? [], params.mergedConfig),
            },
            mcpConfigHash,
            env: params.env,
        };
    }
    if (params.mode === "gemini-system-settings") {
        const settings = await writeGeminiSystemSettings(params.mergedConfig, params.env);
        return {
            backend: params.backend,
            mcpConfigHash,
            env: settings.env,
            cleanup: settings.cleanup,
        };
    }
    const tempDir = await promises_1.default.mkdtemp(node_path_1.default.join(node_os_1.default.tmpdir(), "openclaw-cli-mcp-"));
    const mcpConfigPath = node_path_1.default.join(tempDir, "mcp.json");
    await promises_1.default.writeFile(mcpConfigPath, serializedConfig, "utf-8");
    return {
        backend: {
            ...params.backend,
            args: injectClaudeMcpConfigArgs(params.backend.args, mcpConfigPath),
            resumeArgs: injectClaudeMcpConfigArgs(params.backend.resumeArgs ?? params.backend.args ?? [], mcpConfigPath),
        },
        mcpConfigHash,
        env: params.env,
        cleanup: async () => {
            await promises_1.default.rm(tempDir, { recursive: true, force: true });
        },
    };
}
async function prepareCliBundleMcpConfig(params) {
    if (!params.enabled) {
        return { backend: params.backend, env: params.env };
    }
    const mode = resolveBundleMcpMode(params.mode);
    const existingMcpConfigPath = mode === "claude-config-file"
        ? (findMcpConfigPath(params.backend.resumeArgs) ?? findMcpConfigPath(params.backend.args))
        : undefined;
    let mergedConfig = { mcpServers: {} };
    if (existingMcpConfigPath) {
        const resolvedExistingPath = node_path_1.default.isAbsolute(existingMcpConfigPath)
            ? existingMcpConfigPath
            : node_path_1.default.resolve(params.workspaceDir, existingMcpConfigPath);
        mergedConfig = (0, merge_patch_js_1.applyMergePatch)(mergedConfig, await readExternalMcpConfig(resolvedExistingPath));
    }
    const bundleConfig = (0, bundle_mcp_js_1.loadEnabledBundleMcpConfig)({
        workspaceDir: params.workspaceDir,
        cfg: params.config,
    });
    for (const diagnostic of bundleConfig.diagnostics) {
        params.warn?.(`bundle MCP skipped for ${diagnostic.pluginId}: ${diagnostic.message}`);
    }
    mergedConfig = (0, merge_patch_js_1.applyMergePatch)(mergedConfig, bundleConfig.config);
    if (params.additionalConfig) {
        mergedConfig = (0, merge_patch_js_1.applyMergePatch)(mergedConfig, params.additionalConfig);
    }
    return await prepareModeSpecificBundleMcpConfig({
        mode,
        backend: params.backend,
        mergedConfig,
        env: params.env,
    });
}
