"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleDebugCommand = exports.handleConfigCommand = void 0;
const config_writes_js_1 = require("../../channels/plugins/config-writes.js");
const registry_js_1 = require("../../channels/registry.js");
const config_paths_js_1 = require("../../config/config-paths.js");
const config_js_1 = require("../../config/config.js");
const runtime_overrides_js_1 = require("../../config/runtime-overrides.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const channel_context_js_1 = require("./channel-context.js");
const command_gates_js_1 = require("./command-gates.js");
const config_commands_js_1 = require("./config-commands.js");
const config_write_authorization_js_1 = require("./config-write-authorization.js");
const debug_commands_js_1 = require("./debug-commands.js");
const handleConfigCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const configCommand = (0, config_commands_js_1.parseConfigCommand)(params.command.commandBodyNormalized);
    if (!configCommand) {
        return null;
    }
    const unauthorized = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "/config");
    if (unauthorized) {
        return unauthorized;
    }
    const allowInternalReadOnlyShow = configCommand.action === "show" && (0, message_channel_js_1.isInternalMessageChannel)(params.command.channel);
    const nonOwner = allowInternalReadOnlyShow ? null : (0, command_gates_js_1.rejectNonOwnerCommand)(params, "/config");
    if (nonOwner) {
        return nonOwner;
    }
    const disabled = (0, command_gates_js_1.requireCommandFlagEnabled)(params.cfg, {
        label: "/config",
        configKey: "config",
    });
    if (disabled) {
        return disabled;
    }
    if (configCommand.action === "error") {
        return {
            shouldContinue: false,
            reply: { text: `⚠️ ${configCommand.message}` },
        };
    }
    let parsedWritePath;
    if (configCommand.action === "set" || configCommand.action === "unset") {
        const missingAdminScope = (0, command_gates_js_1.requireGatewayClientScopeForInternalChannel)(params, {
            label: "/config write",
            allowedScopes: ["operator.admin"],
            missingText: "❌ /config set|unset requires operator.admin for gateway clients.",
        });
        if (missingAdminScope) {
            return missingAdminScope;
        }
        const parsedPath = (0, config_paths_js_1.parseConfigPath)(configCommand.path);
        if (!parsedPath.ok || !parsedPath.path) {
            return {
                shouldContinue: false,
                reply: { text: `⚠️ ${parsedPath.error ?? "Invalid path."}` },
            };
        }
        parsedWritePath = parsedPath.path;
        const channelId = params.command.channelId ?? (0, registry_js_1.normalizeChannelId)(params.command.channel);
        const deniedText = (0, config_write_authorization_js_1.resolveConfigWriteDeniedText)({
            cfg: params.cfg,
            channel: params.command.channel,
            channelId,
            accountId: (0, channel_context_js_1.resolveChannelAccountId)({
                cfg: params.cfg,
                ctx: params.ctx,
                command: params.command,
            }),
            gatewayClientScopes: params.ctx.GatewayClientScopes,
            target: (0, config_writes_js_1.resolveConfigWriteTargetFromPath)(parsedWritePath),
        });
        if (deniedText) {
            return {
                shouldContinue: false,
                reply: {
                    text: deniedText,
                },
            };
        }
    }
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (!snapshot.valid || !snapshot.parsed || typeof snapshot.parsed !== "object") {
        return {
            shouldContinue: false,
            reply: {
                text: "⚠️ Config file is invalid; fix it before using /config.",
            },
        };
    }
    const parsedBase = structuredClone(snapshot.parsed);
    if (configCommand.action === "show") {
        const pathRaw = (0, string_coerce_js_1.normalizeOptionalString)(configCommand.path);
        if (pathRaw) {
            const parsedPath = (0, config_paths_js_1.parseConfigPath)(pathRaw);
            if (!parsedPath.ok || !parsedPath.path) {
                return {
                    shouldContinue: false,
                    reply: { text: `⚠️ ${parsedPath.error ?? "Invalid path."}` },
                };
            }
            const value = (0, config_paths_js_1.getConfigValueAtPath)(parsedBase, parsedPath.path);
            const rendered = JSON.stringify(value ?? null, null, 2);
            return {
                shouldContinue: false,
                reply: {
                    text: `⚙️ Config ${pathRaw}:\n\`\`\`json\n${rendered}\n\`\`\``,
                },
            };
        }
        const json = JSON.stringify(parsedBase, null, 2);
        return {
            shouldContinue: false,
            reply: { text: `⚙️ Config (raw):\n\`\`\`json\n${json}\n\`\`\`` },
        };
    }
    if (configCommand.action === "unset") {
        const removed = (0, config_paths_js_1.unsetConfigValueAtPath)(parsedBase, parsedWritePath ?? []);
        if (!removed) {
            return {
                shouldContinue: false,
                reply: { text: `⚙️ No config value found for ${configCommand.path}.` },
            };
        }
        const validated = (0, config_js_1.validateConfigObjectWithPlugins)(parsedBase);
        if (!validated.ok) {
            const issue = validated.issues[0];
            return {
                shouldContinue: false,
                reply: {
                    text: `⚠️ Config invalid after unset (${issue.path}: ${issue.message}).`,
                },
            };
        }
        await (0, config_js_1.writeConfigFile)(validated.config);
        return {
            shouldContinue: false,
            reply: { text: `⚙️ Config updated: ${configCommand.path} removed.` },
        };
    }
    if (configCommand.action === "set") {
        (0, config_paths_js_1.setConfigValueAtPath)(parsedBase, parsedWritePath ?? [], configCommand.value);
        const validated = (0, config_js_1.validateConfigObjectWithPlugins)(parsedBase);
        if (!validated.ok) {
            const issue = validated.issues[0];
            return {
                shouldContinue: false,
                reply: {
                    text: `⚠️ Config invalid after set (${issue.path}: ${issue.message}).`,
                },
            };
        }
        await (0, config_js_1.writeConfigFile)(validated.config);
        const valueLabel = typeof configCommand.value === "string"
            ? `"${configCommand.value}"`
            : JSON.stringify(configCommand.value);
        return {
            shouldContinue: false,
            reply: {
                text: `⚙️ Config updated: ${configCommand.path}=${valueLabel ?? "null"}`,
            },
        };
    }
    return null;
};
exports.handleConfigCommand = handleConfigCommand;
const handleDebugCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const debugCommand = (0, debug_commands_js_1.parseDebugCommand)(params.command.commandBodyNormalized);
    if (!debugCommand) {
        return null;
    }
    const unauthorized = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "/debug");
    if (unauthorized) {
        return unauthorized;
    }
    const nonOwner = (0, command_gates_js_1.rejectNonOwnerCommand)(params, "/debug");
    if (nonOwner) {
        return nonOwner;
    }
    const disabled = (0, command_gates_js_1.requireCommandFlagEnabled)(params.cfg, {
        label: "/debug",
        configKey: "debug",
    });
    if (disabled) {
        return disabled;
    }
    if (debugCommand.action === "error") {
        return {
            shouldContinue: false,
            reply: { text: `⚠️ ${debugCommand.message}` },
        };
    }
    if (debugCommand.action === "show") {
        const overrides = (0, runtime_overrides_js_1.getConfigOverrides)();
        const hasOverrides = Object.keys(overrides).length > 0;
        if (!hasOverrides) {
            return {
                shouldContinue: false,
                reply: { text: "⚙️ Debug overrides: (none)" },
            };
        }
        const json = JSON.stringify(overrides, null, 2);
        return {
            shouldContinue: false,
            reply: {
                text: `⚙️ Debug overrides (memory-only):\n\`\`\`json\n${json}\n\`\`\``,
            },
        };
    }
    if (debugCommand.action === "reset") {
        (0, runtime_overrides_js_1.resetConfigOverrides)();
        return {
            shouldContinue: false,
            reply: { text: "⚙️ Debug overrides cleared; using config on disk." },
        };
    }
    if (debugCommand.action === "unset") {
        const result = (0, runtime_overrides_js_1.unsetConfigOverride)(debugCommand.path);
        if (!result.ok) {
            return {
                shouldContinue: false,
                reply: { text: `⚠️ ${result.error ?? "Invalid path."}` },
            };
        }
        if (!result.removed) {
            return {
                shouldContinue: false,
                reply: {
                    text: `⚙️ No debug override found for ${debugCommand.path}.`,
                },
            };
        }
        return {
            shouldContinue: false,
            reply: { text: `⚙️ Debug override removed for ${debugCommand.path}.` },
        };
    }
    if (debugCommand.action === "set") {
        const result = (0, runtime_overrides_js_1.setConfigOverride)(debugCommand.path, debugCommand.value);
        if (!result.ok) {
            return {
                shouldContinue: false,
                reply: { text: `⚠️ ${result.error ?? "Invalid override."}` },
            };
        }
        const valueLabel = typeof debugCommand.value === "string"
            ? `"${debugCommand.value}"`
            : JSON.stringify(debugCommand.value);
        return {
            shouldContinue: false,
            reply: {
                text: `⚙️ Debug override set: ${debugCommand.path}=${valueLabel ?? "null"}`,
            },
        };
    }
    return null;
};
exports.handleDebugCommand = handleDebugCommand;
