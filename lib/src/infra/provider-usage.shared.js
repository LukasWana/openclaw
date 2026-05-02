"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.withTimeout = exports.clampPercent = exports.ignoredErrors = exports.usageProviders = exports.PROVIDER_LABELS = exports.DEFAULT_TIMEOUT_MS = void 0;
exports.resolveUsageProviderId = resolveUsageProviderId;
exports.resolveLegacyPiAgentAccessToken = resolveLegacyPiAgentAccessToken;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const provider_id_js_1 = require("../agents/provider-id.js");
const home_dir_js_1 = require("./home-dir.js");
exports.DEFAULT_TIMEOUT_MS = 5000;
exports.PROVIDER_LABELS = {
    anthropic: "Claude",
    "github-copilot": "Copilot",
    "google-gemini-cli": "Gemini",
    minimax: "MiniMax",
    "openai-codex": "Codex",
    xiaomi: "Xiaomi",
    zai: "z.ai",
};
exports.usageProviders = [
    "anthropic",
    "github-copilot",
    "google-gemini-cli",
    "minimax",
    "openai-codex",
    "xiaomi",
    "zai",
];
function resolveUsageProviderId(provider) {
    if (!provider) {
        return undefined;
    }
    const normalized = (0, provider_id_js_1.normalizeProviderId)(provider);
    if (normalized === "minimax-portal" ||
        normalized === "minimax-cn" ||
        normalized === "minimax-portal-cn") {
        return "minimax";
    }
    return exports.usageProviders.includes(normalized)
        ? normalized
        : undefined;
}
exports.ignoredErrors = new Set([
    "No credentials",
    "No token",
    "No API key",
    "Not logged in",
    "No auth",
]);
const clampPercent = (value) => Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
exports.clampPercent = clampPercent;
const withTimeout = async (work, ms, fallback) => {
    let timeout;
    try {
        return await Promise.race([
            work,
            new Promise((resolve) => {
                timeout = setTimeout(() => resolve(fallback), ms);
            }),
        ]);
    }
    finally {
        if (timeout) {
            clearTimeout(timeout);
        }
    }
};
exports.withTimeout = withTimeout;
function resolveLegacyPiAgentAccessToken(env, providerIds) {
    try {
        const authPath = node_path_1.default.join((0, home_dir_js_1.resolveRequiredHomeDir)(env, node_os_1.default.homedir), ".pi", "agent", "auth.json");
        if (!node_fs_1.default.existsSync(authPath)) {
            return undefined;
        }
        const parsed = JSON.parse(node_fs_1.default.readFileSync(authPath, "utf8"));
        for (const providerId of providerIds) {
            const token = parsed[providerId]?.access;
            if (typeof token === "string" && token.trim()) {
                return token;
            }
        }
        return undefined;
    }
    catch {
        return undefined;
    }
}
