"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleModelsCommand = void 0;
exports.buildModelsProviderData = buildModelsProviderData;
exports.formatModelsAvailableHeader = formatModelsAvailableHeader;
exports.resolveModelsCommandReply = resolveModelsCommandReply;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const model_auth_label_js_1 = require("../../agents/model-auth-label.js");
const model_catalog_js_1 = require("../../agents/model-catalog.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const index_js_1 = require("../../channels/plugins/index.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const command_gates_js_1 = require("./command-gates.js");
const PAGE_SIZE_DEFAULT = 20;
const PAGE_SIZE_MAX = 100;
/**
 * Build provider/model data from config and catalog.
 * Exported for reuse by callback handlers.
 */
async function buildModelsProviderData(cfg, agentId) {
    const resolvedDefault = (0, model_selection_js_1.resolveDefaultModelForAgent)({
        cfg,
        agentId,
    });
    const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: cfg });
    const allowed = (0, model_selection_js_1.buildAllowedModelSet)({
        cfg,
        catalog,
        defaultProvider: resolvedDefault.provider,
        defaultModel: resolvedDefault.model,
        agentId,
    });
    const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({
        cfg,
        defaultProvider: resolvedDefault.provider,
    });
    const byProvider = new Map();
    const add = (p, m) => {
        const key = (0, model_selection_js_1.normalizeProviderId)(p);
        const set = byProvider.get(key) ?? new Set();
        set.add(m);
        byProvider.set(key, set);
    };
    const addRawModelRef = (raw) => {
        const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw);
        if (!trimmed) {
            return;
        }
        const resolved = (0, model_selection_js_1.resolveModelRefFromString)({
            raw: trimmed,
            defaultProvider: resolvedDefault.provider,
            aliasIndex,
        });
        if (!resolved) {
            return;
        }
        add(resolved.ref.provider, resolved.ref.model);
    };
    const addModelConfigEntries = () => {
        const modelConfig = cfg.agents?.defaults?.model;
        if (typeof modelConfig === "string") {
            addRawModelRef(modelConfig);
        }
        else if (modelConfig && typeof modelConfig === "object") {
            addRawModelRef(modelConfig.primary);
            for (const fallback of modelConfig.fallbacks ?? []) {
                addRawModelRef(fallback);
            }
        }
        const imageConfig = cfg.agents?.defaults?.imageModel;
        if (typeof imageConfig === "string") {
            addRawModelRef(imageConfig);
        }
        else if (imageConfig && typeof imageConfig === "object") {
            addRawModelRef(imageConfig.primary);
            for (const fallback of imageConfig.fallbacks ?? []) {
                addRawModelRef(fallback);
            }
        }
    };
    for (const entry of allowed.allowedCatalog) {
        add(entry.provider, entry.id);
    }
    // Include config-only allowlist keys that aren't in the curated catalog.
    for (const raw of Object.keys(cfg.agents?.defaults?.models ?? {})) {
        addRawModelRef(raw);
    }
    // Ensure configured defaults/fallbacks/image models show up even when the
    // curated catalog doesn't know about them (custom providers, dev builds, etc.).
    add(resolvedDefault.provider, resolvedDefault.model);
    addModelConfigEntries();
    const providers = [...byProvider.keys()].toSorted();
    // Build a provider-scoped model display-name map so surfaces can show
    // human-readable names without colliding across providers that share IDs.
    const modelNames = new Map();
    for (const entry of catalog) {
        if (entry.name && entry.name !== entry.id) {
            modelNames.set(`${(0, model_selection_js_1.normalizeProviderId)(entry.provider)}/${entry.id}`, entry.name);
        }
    }
    return { byProvider, providers, resolvedDefault, modelNames };
}
function formatProviderLine(params) {
    return `- ${params.provider} (${params.count})`;
}
function parseModelsArgs(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return { page: 1, pageSize: PAGE_SIZE_DEFAULT, all: false };
    }
    const tokens = trimmed.split(/\s+/g).filter(Boolean);
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(tokens[0]);
    let page = 1;
    let all = false;
    for (const token of tokens.slice(1)) {
        const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(token);
        if (lower === "all" || lower === "--all") {
            all = true;
            continue;
        }
        if (lower.startsWith("page=")) {
            const value = Number.parseInt(lower.slice("page=".length), 10);
            if (Number.isFinite(value) && value > 0) {
                page = value;
            }
            continue;
        }
        if (/^[0-9]+$/.test(lower)) {
            const value = Number.parseInt(lower, 10);
            if (Number.isFinite(value) && value > 0) {
                page = value;
            }
        }
    }
    let pageSize = PAGE_SIZE_DEFAULT;
    for (const token of tokens) {
        const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(token);
        if (lower.startsWith("limit=") || lower.startsWith("size=")) {
            const rawValue = lower.slice(lower.indexOf("=") + 1);
            const value = Number.parseInt(rawValue, 10);
            if (Number.isFinite(value) && value > 0) {
                pageSize = Math.min(PAGE_SIZE_MAX, value);
            }
        }
    }
    return {
        provider: provider ? (0, model_selection_js_1.normalizeProviderId)(provider) : undefined,
        page,
        pageSize,
        all,
    };
}
function resolveProviderLabel(params) {
    const authLabel = (0, model_auth_label_js_1.resolveModelAuthLabel)({
        provider: params.provider,
        cfg: params.cfg,
        sessionEntry: params.sessionEntry,
        agentDir: params.agentDir,
    });
    if (!authLabel || authLabel === "unknown") {
        return params.provider;
    }
    return `${params.provider} · 🔑 ${authLabel}`;
}
function formatModelsAvailableHeader(params) {
    const providerLabel = resolveProviderLabel({
        provider: params.provider,
        cfg: params.cfg,
        agentDir: params.agentDir,
        sessionEntry: params.sessionEntry,
    });
    return `Models (${providerLabel}) — ${params.total} available`;
}
async function resolveModelsCommandReply(params) {
    const body = params.commandBodyNormalized.trim();
    if (!body.startsWith("/models")) {
        return null;
    }
    const argText = body.replace(/^\/models\b/i, "").trim();
    const { provider, page, pageSize, all } = parseModelsArgs(argText);
    const { byProvider, providers, modelNames } = await buildModelsProviderData(params.cfg, params.agentId);
    const commandPlugin = params.surface ? (0, index_js_1.getChannelPlugin)(params.surface) : null;
    // Provider list (no provider specified)
    if (!provider) {
        const providerInfos = providers.map((p) => ({
            id: p,
            count: byProvider.get(p)?.size ?? 0,
        }));
        const channelData = commandPlugin?.commands?.buildModelsProviderChannelData?.({
            providers: providerInfos,
        });
        if (channelData) {
            return {
                text: "Select a provider:",
                channelData,
            };
        }
        const lines = [
            "Providers:",
            ...providers.map((p) => formatProviderLine({ provider: p, count: byProvider.get(p)?.size ?? 0 })),
            "",
            "Use: /models <provider>",
            "Switch: /model <provider/model>",
        ];
        return { text: lines.join("\n") };
    }
    if (!byProvider.has(provider)) {
        const lines = [
            `Unknown provider: ${provider}`,
            "",
            "Available providers:",
            ...providers.map((p) => `- ${p}`),
            "",
            "Use: /models <provider>",
        ];
        return { text: lines.join("\n") };
    }
    const models = [...(byProvider.get(provider) ?? new Set())].toSorted();
    const total = models.length;
    const providerLabel = resolveProviderLabel({
        provider,
        cfg: params.cfg,
        agentDir: params.agentDir,
        sessionEntry: params.sessionEntry,
    });
    if (total === 0) {
        const lines = [
            `Models (${providerLabel}) — none`,
            "",
            "Browse: /models",
            "Switch: /model <provider/model>",
        ];
        return { text: lines.join("\n") };
    }
    const interactivePageSize = 8;
    const interactiveTotalPages = Math.max(1, Math.ceil(total / interactivePageSize));
    const interactivePage = Math.max(1, Math.min(page, interactiveTotalPages));
    const interactiveChannelData = commandPlugin?.commands?.buildModelsListChannelData?.({
        provider,
        models,
        currentModel: params.currentModel,
        currentPage: interactivePage,
        totalPages: interactiveTotalPages,
        pageSize: interactivePageSize,
        modelNames,
    });
    if (interactiveChannelData) {
        const text = formatModelsAvailableHeader({
            provider,
            total,
            cfg: params.cfg,
            agentDir: params.agentDir,
            sessionEntry: params.sessionEntry,
        });
        return {
            text,
            channelData: interactiveChannelData,
        };
    }
    const effectivePageSize = all ? total : pageSize;
    const pageCount = effectivePageSize > 0 ? Math.ceil(total / effectivePageSize) : 1;
    const safePage = all ? 1 : Math.max(1, Math.min(page, pageCount));
    if (!all && page !== safePage) {
        const lines = [
            `Page out of range: ${page} (valid: 1-${pageCount})`,
            "",
            `Try: /models ${provider} ${safePage}`,
            `All: /models ${provider} all`,
        ];
        return { text: lines.join("\n") };
    }
    const startIndex = (safePage - 1) * effectivePageSize;
    const endIndexExclusive = Math.min(total, startIndex + effectivePageSize);
    const pageModels = models.slice(startIndex, endIndexExclusive);
    const header = `Models (${providerLabel}) — showing ${startIndex + 1}-${endIndexExclusive} of ${total} (page ${safePage}/${pageCount})`;
    const lines = [header];
    for (const id of pageModels) {
        lines.push(`- ${provider}/${id}`);
    }
    lines.push("", "Switch: /model <provider/model>");
    if (!all && safePage < pageCount) {
        lines.push(`More: /models ${provider} ${safePage + 1}`);
    }
    if (!all) {
        lines.push(`All: /models ${provider} all`);
    }
    const payload = { text: lines.join("\n") };
    return payload;
}
const handleModelsCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const commandBodyNormalized = params.command.commandBodyNormalized.trim();
    if (!commandBodyNormalized.startsWith("/models")) {
        return null;
    }
    const unauthorized = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "/models");
    if (unauthorized) {
        return unauthorized;
    }
    const modelsAgentId = params.sessionKey
        ? (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey: params.sessionKey,
            config: params.cfg,
        })
        : (params.agentId ?? "main");
    const currentAgentId = params.agentId ?? "main";
    const modelsAgentDir = modelsAgentId === currentAgentId && params.agentDir
        ? params.agentDir
        : (0, agent_scope_js_1.resolveAgentDir)(params.cfg, modelsAgentId);
    const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
    const reply = await resolveModelsCommandReply({
        cfg: params.cfg,
        commandBodyNormalized,
        surface: params.ctx.Surface,
        currentModel: params.model ? `${params.provider}/${params.model}` : undefined,
        agentId: modelsAgentId,
        agentDir: modelsAgentDir,
        sessionEntry: targetSessionEntry,
    });
    if (!reply) {
        return null;
    }
    return { reply, shouldContinue: false };
};
exports.handleModelsCommand = handleModelsCommand;
