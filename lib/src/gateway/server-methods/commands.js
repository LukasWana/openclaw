"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.commandsHandlers = void 0;
exports.buildCommandsListResult = buildCommandsListResult;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const commands_registry_js_1 = require("../../auto-reply/commands-registry.js");
const skill_commands_js_1 = require("../../auto-reply/skill-commands.js");
const index_js_1 = require("../../channels/plugins/index.js");
const config_js_1 = require("../../config/config.js");
const command_registry_state_js_1 = require("../../plugins/command-registry-state.js");
const commands_js_1 = require("../../plugins/commands.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const index_js_2 = require("../protocol/index.js");
const commands_js_2 = require("../protocol/schema/commands.js");
function clampString(value, maxLength) {
    return value.length > maxLength ? value.slice(0, maxLength) : value;
}
function trimClampNonEmpty(value, maxLength) {
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    return clampString(trimmed, maxLength);
}
function clampDescription(value) {
    return clampString(value ?? "", commands_js_2.COMMAND_DESCRIPTION_MAX_LENGTH);
}
function resolveAgentIdOrRespondError(rawAgentId, respond) {
    const cfg = (0, config_js_1.loadConfig)();
    const knownAgents = (0, agent_scope_js_1.listAgentIds)(cfg);
    const requestedAgentId = typeof rawAgentId === "string" ? rawAgentId.trim() : "";
    const agentId = requestedAgentId || (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    if (requestedAgentId && !knownAgents.includes(agentId)) {
        respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `unknown agent id "${requestedAgentId}"`));
        return null;
    }
    return { cfg, agentId };
}
function resolveNativeName(cmd, provider) {
    const baseName = cmd.nativeName ?? cmd.key;
    if (!provider || !cmd.nativeName) {
        return baseName;
    }
    return ((0, index_js_1.getChannelPlugin)(provider)?.commands?.resolveNativeCommandName?.({
        commandKey: cmd.key,
        defaultName: cmd.nativeName,
    }) ?? baseName);
}
function stripLeadingSlash(value) {
    return value.startsWith("/") ? value.slice(1) : value;
}
function resolveTextAliases(cmd) {
    const seen = new Set();
    const aliases = [];
    for (const alias of cmd.textAliases) {
        const trimmed = trimClampNonEmpty(alias, commands_js_2.COMMAND_NAME_MAX_LENGTH);
        if (!trimmed) {
            continue;
        }
        const exactAlias = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
        if (seen.has(exactAlias)) {
            continue;
        }
        seen.add(exactAlias);
        aliases.push(exactAlias);
        if (aliases.length >= commands_js_2.COMMAND_ALIAS_MAX_ITEMS) {
            break;
        }
    }
    if (aliases.length > 0) {
        return aliases;
    }
    return [`/${clampString(cmd.key, commands_js_2.COMMAND_NAME_MAX_LENGTH)}`];
}
function resolvePrimaryTextName(cmd) {
    return stripLeadingSlash(resolveTextAliases(cmd)[0] ?? `/${cmd.key}`);
}
function serializeArg(arg) {
    const isDynamic = typeof arg.choices === "function";
    const staticChoices = Array.isArray(arg.choices)
        ? arg.choices.slice(0, commands_js_2.COMMAND_ARG_CHOICES_MAX_ITEMS).map(normalizeChoice)
        : undefined;
    return {
        name: clampString(arg.name, commands_js_2.COMMAND_ARG_NAME_MAX_LENGTH),
        description: clampString(arg.description, commands_js_2.COMMAND_ARG_DESCRIPTION_MAX_LENGTH),
        type: arg.type,
        ...(arg.required ? { required: true } : {}),
        ...(staticChoices ? { choices: staticChoices } : {}),
        ...(isDynamic ? { dynamic: true } : {}),
    };
}
function normalizeChoice(choice) {
    if (typeof choice === "string") {
        const value = clampString(choice, commands_js_2.COMMAND_CHOICE_VALUE_MAX_LENGTH);
        return {
            value,
            label: clampString(choice, commands_js_2.COMMAND_CHOICE_LABEL_MAX_LENGTH),
        };
    }
    return {
        value: clampString(choice.value, commands_js_2.COMMAND_CHOICE_VALUE_MAX_LENGTH),
        label: clampString(choice.label, commands_js_2.COMMAND_CHOICE_LABEL_MAX_LENGTH),
    };
}
function mapCommand(cmd, source, includeArgs, nameSurface, provider) {
    const shouldIncludeArgs = includeArgs && cmd.acceptsArgs && cmd.args?.length;
    const nativeName = cmd.scope === "text" ? undefined : resolveNativeName(cmd, provider);
    return {
        name: clampString(nameSurface === "text" ? resolvePrimaryTextName(cmd) : (nativeName ?? cmd.key), commands_js_2.COMMAND_NAME_MAX_LENGTH),
        ...(nativeName ? { nativeName: clampString(nativeName, commands_js_2.COMMAND_NAME_MAX_LENGTH) } : {}),
        ...(cmd.scope !== "native" ? { textAliases: resolveTextAliases(cmd) } : {}),
        description: clampDescription(cmd.description),
        ...(cmd.category ? { category: cmd.category } : {}),
        source,
        scope: cmd.scope,
        acceptsArgs: Boolean(cmd.acceptsArgs),
        ...(shouldIncludeArgs
            ? { args: cmd.args.slice(0, commands_js_2.COMMAND_ARGS_MAX_ITEMS).map(serializeArg) }
            : {}),
    };
}
function buildPluginCommandEntries(params) {
    const pluginTextSpecs = (0, commands_js_1.listPluginCommands)();
    const pluginNativeSpecs = (0, command_registry_state_js_1.getPluginCommandSpecs)(params.provider);
    const entries = [];
    for (const [index, textSpec] of pluginTextSpecs.entries()) {
        const nativeSpec = pluginNativeSpecs[index];
        const nativeName = nativeSpec?.name;
        entries.push({
            name: clampString(params.nameSurface === "text" ? textSpec.name : (nativeName ?? textSpec.name), commands_js_2.COMMAND_NAME_MAX_LENGTH),
            ...(nativeName ? { nativeName: clampString(nativeName, commands_js_2.COMMAND_NAME_MAX_LENGTH) } : {}),
            textAliases: [`/${clampString(textSpec.name, commands_js_2.COMMAND_NAME_MAX_LENGTH)}`],
            description: clampDescription(textSpec.description),
            source: "plugin",
            scope: "both",
            acceptsArgs: textSpec.acceptsArgs,
        });
    }
    if (params.nameSurface === "native") {
        return entries.filter((entry) => entry.nativeName);
    }
    return entries;
}
function buildCommandsListResult(params) {
    const includeArgs = params.includeArgs !== false;
    const scopeFilter = params.scope ?? "both";
    const nameSurface = scopeFilter === "text" ? "text" : "native";
    const provider = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.provider);
    const skillCommands = (0, skill_commands_js_1.listSkillCommandsForAgents)({ cfg: params.cfg, agentIds: [params.agentId] });
    const chatCommands = (0, commands_registry_js_1.listChatCommandsForConfig)(params.cfg, { skillCommands });
    const skillKeys = new Set(skillCommands.map((sc) => `skill:${sc.skillName}`));
    const commands = [];
    for (const cmd of chatCommands) {
        if (scopeFilter !== "both" && cmd.scope !== "both" && cmd.scope !== scopeFilter) {
            continue;
        }
        commands.push(mapCommand(cmd, skillKeys.has(cmd.key) ? "skill" : "native", includeArgs, nameSurface, provider));
    }
    commands.push(...buildPluginCommandEntries({ provider, nameSurface }));
    return { commands: commands.slice(0, commands_js_2.COMMAND_LIST_MAX_ITEMS) };
}
exports.commandsHandlers = {
    "commands.list": ({ params, respond }) => {
        if (!(0, index_js_2.validateCommandsListParams)(params)) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `invalid commands.list params: ${(0, index_js_2.formatValidationErrors)(index_js_2.validateCommandsListParams.errors)}`));
            return;
        }
        const resolved = resolveAgentIdOrRespondError(params.agentId, respond);
        if (!resolved) {
            return;
        }
        respond(true, buildCommandsListResult({
            cfg: resolved.cfg,
            agentId: resolved.agentId,
            provider: params.provider,
            scope: params.scope,
            includeArgs: params.includeArgs,
        }), undefined);
    },
};
