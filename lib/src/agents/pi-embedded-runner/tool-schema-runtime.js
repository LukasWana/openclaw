"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeProviderToolSchemas = normalizeProviderToolSchemas;
exports.logProviderToolSchemaDiagnostics = logProviderToolSchemaDiagnostics;
const provider_runtime_js_1 = require("../../plugins/provider-runtime.js");
const logger_js_1 = require("./logger.js");
function buildProviderToolSchemaContext(params, provider) {
    return {
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        provider,
        modelId: params.modelId,
        modelApi: params.modelApi,
        model: params.model,
        tools: params.tools,
    };
}
/**
 * Runs provider-owned tool-schema normalization without encoding provider
 * families in the embedded runner.
 */
function normalizeProviderToolSchemas(params) {
    const provider = params.provider.trim();
    const pluginNormalized = (0, provider_runtime_js_1.normalizeProviderToolSchemasWithPlugin)({
        provider,
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        context: buildProviderToolSchemaContext(params, provider),
    });
    return Array.isArray(pluginNormalized)
        ? pluginNormalized
        : params.tools;
}
/**
 * Logs provider-owned tool-schema diagnostics after normalization.
 */
function logProviderToolSchemaDiagnostics(params) {
    const provider = params.provider.trim();
    const diagnostics = (0, provider_runtime_js_1.inspectProviderToolSchemasWithPlugin)({
        provider,
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        context: buildProviderToolSchemaContext(params, provider),
    });
    if (!Array.isArray(diagnostics)) {
        return;
    }
    if (diagnostics.length === 0) {
        return;
    }
    const summary = summarizeProviderToolSchemaDiagnostics(diagnostics);
    logger_js_1.log.warn(`provider tool schema diagnostics: ${diagnostics.length} ${diagnostics.length === 1 ? "tool" : "tools"} for ${params.provider}: ${summary}`, {
        provider: params.provider,
        toolCount: params.tools.length,
        diagnosticCount: diagnostics.length,
        tools: params.tools.map((tool, index) => `${index}:${tool.name}`),
        diagnostics: diagnostics.map((diagnostic) => ({
            index: diagnostic.toolIndex,
            tool: diagnostic.toolName,
            violations: diagnostic.violations.slice(0, 12),
            violationCount: diagnostic.violations.length,
        })),
    });
}
function summarizeProviderToolSchemaDiagnostics(diagnostics) {
    const visible = diagnostics.slice(0, 6).map((diagnostic) => {
        const violationCount = diagnostic.violations.length;
        return `${diagnostic.toolName || "unknown"} (${violationCount} ${violationCount === 1 ? "violation" : "violations"})`;
    });
    const remaining = diagnostics.length - visible.length;
    return remaining > 0 ? `${visible.join(", ")}, +${remaining} more` : visible.join(", ");
}
