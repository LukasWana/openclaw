"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.agentsListCommand = agentsListCommand;
const command_format_js_1 = require("../cli/command-format.js");
const bindings_js_1 = require("../config/bindings.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const runtime_js_2 = require("../runtime.js");
const utils_js_1 = require("../utils.js");
const agents_bindings_js_1 = require("./agents.bindings.js");
const agents_command_shared_js_1 = require("./agents.command-shared.js");
const agents_config_js_1 = require("./agents.config.js");
const agents_providers_js_1 = require("./agents.providers.js");
function formatSummary(summary) {
    const defaultTag = summary.isDefault ? " (default)" : "";
    const header = summary.name && summary.name !== summary.id
        ? `${summary.id}${defaultTag} (${summary.name})`
        : `${summary.id}${defaultTag}`;
    const identityParts = [];
    if (summary.identityEmoji) {
        identityParts.push(summary.identityEmoji);
    }
    if (summary.identityName) {
        identityParts.push(summary.identityName);
    }
    const identityLine = identityParts.length > 0 ? identityParts.join(" ") : null;
    const identitySource = summary.identitySource === "identity"
        ? "IDENTITY.md"
        : summary.identitySource === "config"
            ? "config"
            : null;
    const lines = [`- ${header}`];
    if (identityLine) {
        lines.push(`  Identity: ${identityLine}${identitySource ? ` (${identitySource})` : ""}`);
    }
    lines.push(`  Workspace: ${(0, utils_js_1.shortenHomePath)(summary.workspace)}`);
    lines.push(`  Agent dir: ${(0, utils_js_1.shortenHomePath)(summary.agentDir)}`);
    if (summary.model) {
        lines.push(`  Model: ${summary.model}`);
    }
    lines.push(`  Routing rules: ${summary.bindings}`);
    if (summary.routes?.length) {
        lines.push(`  Routing: ${summary.routes.join(", ")}`);
    }
    if (summary.providers?.length) {
        lines.push("  Providers:");
        for (const provider of summary.providers) {
            lines.push(`    - ${provider}`);
        }
    }
    if (summary.bindingDetails?.length) {
        lines.push("  Routing rules:");
        for (const binding of summary.bindingDetails) {
            lines.push(`    - ${binding}`);
        }
    }
    return lines.join("\n");
}
async function agentsListCommand(opts, runtime = runtime_js_2.defaultRuntime) {
    const cfg = await (0, agents_command_shared_js_1.requireValidConfig)(runtime);
    if (!cfg) {
        return;
    }
    const summaries = (0, agents_config_js_1.buildAgentSummaries)(cfg);
    const bindingMap = new Map();
    for (const binding of (0, bindings_js_1.listRouteBindings)(cfg)) {
        const agentId = (0, session_key_js_1.normalizeAgentId)(binding.agentId);
        const list = bindingMap.get(agentId) ?? [];
        list.push(binding);
        bindingMap.set(agentId, list);
    }
    if (opts.bindings) {
        for (const summary of summaries) {
            const bindings = bindingMap.get(summary.id) ?? [];
            if (bindings.length > 0) {
                summary.bindingDetails = bindings.map((binding) => (0, agents_bindings_js_1.describeBinding)(binding));
            }
        }
    }
    const providerStatus = await (0, agents_providers_js_1.buildProviderStatusIndex)(cfg);
    for (const summary of summaries) {
        const bindings = bindingMap.get(summary.id) ?? [];
        const routes = (0, agents_providers_js_1.summarizeBindings)(cfg, bindings);
        if (routes.length > 0) {
            summary.routes = routes;
        }
        else if (summary.isDefault) {
            summary.routes = ["default (no explicit rules)"];
        }
        const providerLines = (0, agents_providers_js_1.listProvidersForAgent)({
            summaryIsDefault: summary.isDefault,
            cfg,
            bindings,
            providerStatus,
        });
        if (providerLines.length > 0) {
            summary.providers = providerLines;
        }
    }
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, summaries);
        return;
    }
    const lines = ["Agents:", ...summaries.map(formatSummary)];
    lines.push("Routing rules map channel/account/peer to an agent. Use --bindings for full rules.");
    lines.push(`Channel status reflects local config/creds. For live health: ${(0, command_format_js_1.formatCliCommand)("openclaw channels status --probe")}.`);
    runtime.log(lines.join("\n"));
}
