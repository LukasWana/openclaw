"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTextCommand = exports.normalizeCommandBody = exports.maybeResolveTextAlias = exports.getCommandDetection = exports.listChatCommandsForConfig = exports.listChatCommands = exports.isCommandEnabled = void 0;
exports.listNativeCommandSpecs = listNativeCommandSpecs;
exports.listNativeCommandSpecsForConfig = listNativeCommandSpecsForConfig;
exports.findCommandByNativeName = findCommandByNativeName;
exports.buildCommandText = buildCommandText;
exports.parseCommandArgs = parseCommandArgs;
exports.serializeCommandArgs = serializeCommandArgs;
exports.buildCommandTextFromArgs = buildCommandTextFromArgs;
exports.resolveCommandArgChoices = resolveCommandArgChoices;
exports.resolveCommandArgMenu = resolveCommandArgMenu;
exports.isCommandMessage = isCommandMessage;
exports.isNativeCommandSurface = isNativeCommandSurface;
exports.shouldHandleTextCommands = shouldHandleTextCommands;
const defaults_js_1 = require("../agents/defaults.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const index_js_1 = require("../channels/plugins/index.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const commands_registry_list_js_1 = require("./commands-registry-list.js");
const commands_registry_normalize_js_1 = require("./commands-registry-normalize.js");
const commands_registry_data_js_1 = require("./commands-registry.data.js");
var commands_registry_list_js_2 = require("./commands-registry-list.js");
Object.defineProperty(exports, "isCommandEnabled", { enumerable: true, get: function () { return commands_registry_list_js_2.isCommandEnabled; } });
Object.defineProperty(exports, "listChatCommands", { enumerable: true, get: function () { return commands_registry_list_js_2.listChatCommands; } });
Object.defineProperty(exports, "listChatCommandsForConfig", { enumerable: true, get: function () { return commands_registry_list_js_2.listChatCommandsForConfig; } });
var commands_registry_normalize_js_2 = require("./commands-registry-normalize.js");
Object.defineProperty(exports, "getCommandDetection", { enumerable: true, get: function () { return commands_registry_normalize_js_2.getCommandDetection; } });
Object.defineProperty(exports, "maybeResolveTextAlias", { enumerable: true, get: function () { return commands_registry_normalize_js_2.maybeResolveTextAlias; } });
Object.defineProperty(exports, "normalizeCommandBody", { enumerable: true, get: function () { return commands_registry_normalize_js_2.normalizeCommandBody; } });
Object.defineProperty(exports, "resolveTextCommand", { enumerable: true, get: function () { return commands_registry_normalize_js_2.resolveTextCommand; } });
function resolveNativeName(command, provider) {
    if (!command.nativeName) {
        return undefined;
    }
    if (!provider) {
        return command.nativeName;
    }
    return ((0, index_js_1.getChannelPlugin)(provider)?.commands?.resolveNativeCommandName?.({
        commandKey: command.key,
        defaultName: command.nativeName,
    }) ?? command.nativeName);
}
function toNativeCommandSpec(command, provider) {
    return {
        name: resolveNativeName(command, provider) ?? command.key,
        description: command.description,
        acceptsArgs: Boolean(command.acceptsArgs),
        args: command.args,
    };
}
function listNativeSpecsFromCommands(commands, provider) {
    return commands
        .filter((command) => command.scope !== "text" && command.nativeName)
        .map((command) => toNativeCommandSpec(command, provider));
}
function listNativeCommandSpecs(params) {
    return listNativeSpecsFromCommands((0, commands_registry_list_js_1.listChatCommands)({ skillCommands: params?.skillCommands }), params?.provider);
}
function listNativeCommandSpecsForConfig(cfg, params) {
    return listNativeSpecsFromCommands((0, commands_registry_list_js_1.listChatCommandsForConfig)(cfg, params), params?.provider);
}
function findCommandByNativeName(name, provider) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(name);
    if (!normalized) {
        return undefined;
    }
    return (0, commands_registry_data_js_1.getChatCommands)().find((command) => command.scope !== "text" &&
        (0, string_coerce_js_1.normalizeOptionalLowercaseString)(resolveNativeName(command, provider)) === normalized);
}
function buildCommandText(commandName, args) {
    const trimmedArgs = args?.trim();
    return trimmedArgs ? `/${commandName} ${trimmedArgs}` : `/${commandName}`;
}
function parsePositionalArgs(definitions, raw) {
    const values = {};
    const trimmed = raw.trim();
    if (!trimmed) {
        return values;
    }
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    let index = 0;
    for (const definition of definitions) {
        if (index >= tokens.length) {
            break;
        }
        if (definition.captureRemaining) {
            values[definition.name] = tokens.slice(index).join(" ");
            index = tokens.length;
            break;
        }
        values[definition.name] = tokens[index];
        index += 1;
    }
    return values;
}
function formatPositionalArgs(definitions, values) {
    const parts = [];
    for (const definition of definitions) {
        const value = values[definition.name];
        if (value == null) {
            continue;
        }
        let rendered;
        if (typeof value === "string") {
            rendered = value.trim();
        }
        else {
            rendered = String(value);
        }
        if (!rendered) {
            continue;
        }
        parts.push(rendered);
        if (definition.captureRemaining) {
            break;
        }
    }
    return parts.length > 0 ? parts.join(" ") : undefined;
}
function parseCommandArgs(command, raw) {
    const trimmed = raw?.trim();
    if (!trimmed) {
        return undefined;
    }
    if (!command.args || command.argsParsing === "none") {
        return { raw: trimmed };
    }
    return {
        raw: trimmed,
        values: parsePositionalArgs(command.args, trimmed),
    };
}
function serializeCommandArgs(command, args) {
    if (!args) {
        return undefined;
    }
    const raw = args.raw?.trim();
    if (raw) {
        return raw;
    }
    if (!args.values || !command.args) {
        return undefined;
    }
    if (command.formatArgs) {
        return command.formatArgs(args.values);
    }
    return formatPositionalArgs(command.args, args.values);
}
function buildCommandTextFromArgs(command, args) {
    const commandName = command.nativeName ?? command.key;
    return buildCommandText(commandName, serializeCommandArgs(command, args));
}
function resolveDefaultCommandContext(cfg) {
    const resolved = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg: cfg ?? {},
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    return {
        provider: resolved.provider ?? defaults_js_1.DEFAULT_PROVIDER,
        model: resolved.model ?? defaults_js_1.DEFAULT_MODEL,
    };
}
function resolveCommandArgChoices(params) {
    const { command, arg, cfg } = params;
    if (!arg.choices) {
        return [];
    }
    const provided = arg.choices;
    const raw = Array.isArray(provided)
        ? provided
        : (() => {
            const defaults = resolveDefaultCommandContext(cfg);
            const context = {
                cfg,
                provider: params.provider ?? defaults.provider,
                model: params.model ?? defaults.model,
                command,
                arg,
            };
            return provided(context);
        })();
    return raw.map((choice) => typeof choice === "string" ? { value: choice, label: choice } : choice);
}
function resolveCommandArgMenu(params) {
    const { command, args, cfg } = params;
    if (!command.args || !command.argsMenu) {
        return null;
    }
    if (command.argsParsing === "none") {
        return null;
    }
    const argSpec = command.argsMenu;
    const argName = argSpec === "auto"
        ? command.args.find((arg) => resolveCommandArgChoices({ command, arg, cfg }).length > 0)?.name
        : argSpec.arg;
    if (!argName) {
        return null;
    }
    if (args?.values && args.values[argName] != null) {
        return null;
    }
    if (args?.raw && !args.values) {
        return null;
    }
    const arg = command.args.find((entry) => entry.name === argName);
    if (!arg) {
        return null;
    }
    const choices = resolveCommandArgChoices({ command, arg, cfg });
    if (choices.length === 0) {
        return null;
    }
    const title = argSpec !== "auto" ? argSpec.title : undefined;
    return { arg, choices, title };
}
function isCommandMessage(raw) {
    const trimmed = (0, commands_registry_normalize_js_1.normalizeCommandBody)(raw);
    return trimmed.startsWith("/");
}
function isNativeCommandSurface(surface) {
    if (!surface) {
        return false;
    }
    return (0, commands_registry_data_js_1.getNativeCommandSurfaces)().has((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(surface));
}
function shouldHandleTextCommands(params) {
    if (params.commandSource === "native") {
        return true;
    }
    if (params.cfg.commands?.text !== false) {
        return true;
    }
    return !isNativeCommandSurface(params.surface);
}
