"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.agentsAddCommand = agentsAddCommand;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const paths_js_1 = require("../agents/auth-profiles/paths.js");
const config_js_1 = require("../config/config.js");
const logging_js_1 = require("../config/logging.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const runtime_js_2 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const clack_prompter_js_1 = require("../wizard/clack-prompter.js");
const prompts_js_1 = require("../wizard/prompts.js");
const agents_bindings_js_1 = require("./agents.bindings.js");
const agents_command_shared_js_1 = require("./agents.command-shared.js");
const agents_config_js_1 = require("./agents.config.js");
const auth_choice_prompt_js_1 = require("./auth-choice-prompt.js");
const auth_choice_js_1 = require("./auth-choice.js");
const onboard_channels_js_1 = require("./onboard-channels.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
async function fileExists(pathname) {
    try {
        await promises_1.default.stat(pathname);
        return true;
    }
    catch {
        return false;
    }
}
async function agentsAddCommand(opts, runtime = runtime_js_2.defaultRuntime, params) {
    const configSnapshot = await (0, agents_command_shared_js_1.requireValidConfigFileSnapshot)(runtime);
    if (!configSnapshot) {
        return;
    }
    const cfg = configSnapshot.sourceConfig ?? configSnapshot.config;
    const baseHash = configSnapshot.hash;
    const workspaceFlag = opts.workspace?.trim();
    const nameInput = opts.name?.trim();
    const hasFlags = params?.hasFlags === true;
    const nonInteractive = opts.nonInteractive === true || hasFlags;
    if (nonInteractive && !workspaceFlag) {
        runtime.error("Non-interactive mode requires --workspace. Re-run without flags to use the wizard.");
        runtime.exit(1);
        return;
    }
    if (nonInteractive) {
        if (!nameInput) {
            runtime.error("Agent name is required in non-interactive mode.");
            runtime.exit(1);
            return;
        }
        if (!workspaceFlag) {
            runtime.error("Non-interactive mode requires --workspace. Re-run without flags to use the wizard.");
            runtime.exit(1);
            return;
        }
        const agentId = (0, session_key_js_1.normalizeAgentId)(nameInput);
        if (agentId === session_key_js_1.DEFAULT_AGENT_ID) {
            runtime.error(`"${session_key_js_1.DEFAULT_AGENT_ID}" is reserved. Choose another name.`);
            runtime.exit(1);
            return;
        }
        if (agentId !== nameInput) {
            runtime.log(`Normalized agent id to "${agentId}".`);
        }
        if ((0, agents_config_js_1.findAgentEntryIndex)((0, agents_config_js_1.listAgentEntries)(cfg), agentId) >= 0) {
            runtime.error(`Agent "${agentId}" already exists.`);
            runtime.exit(1);
            return;
        }
        const workspaceDir = (0, utils_js_1.resolveUserPath)(workspaceFlag);
        const agentDir = opts.agentDir?.trim()
            ? (0, utils_js_1.resolveUserPath)(opts.agentDir.trim())
            : (0, agent_scope_js_1.resolveAgentDir)(cfg, agentId);
        const model = opts.model?.trim();
        const nextConfig = (0, agents_config_js_1.applyAgentConfig)(cfg, {
            agentId,
            name: nameInput,
            workspace: workspaceDir,
            agentDir,
            ...(model ? { model } : {}),
        });
        const bindingParse = (0, agents_bindings_js_1.parseBindingSpecs)({
            agentId,
            specs: opts.bind,
            config: nextConfig,
        });
        if (bindingParse.errors.length > 0) {
            runtime.error(bindingParse.errors.join("\n"));
            runtime.exit(1);
            return;
        }
        const bindingResult = bindingParse.bindings.length > 0
            ? (0, agents_bindings_js_1.applyAgentBindings)(nextConfig, bindingParse.bindings)
            : { config: nextConfig, added: [], updated: [], skipped: [], conflicts: [] };
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: bindingResult.config,
            ...(baseHash !== undefined ? { baseHash } : {}),
        });
        if (!opts.json) {
            (0, logging_js_1.logConfigUpdated)(runtime);
        }
        const quietRuntime = opts.json ? (0, agents_command_shared_js_1.createQuietRuntime)(runtime) : runtime;
        await (0, onboard_helpers_js_1.ensureWorkspaceAndSessions)(workspaceDir, quietRuntime, {
            skipBootstrap: Boolean(bindingResult.config.agents?.defaults?.skipBootstrap),
            agentId,
        });
        const payload = {
            agentId,
            name: nameInput,
            workspace: workspaceDir,
            agentDir,
            model,
            bindings: {
                added: bindingResult.added.map(agents_bindings_js_1.describeBinding),
                updated: bindingResult.updated.map(agents_bindings_js_1.describeBinding),
                skipped: bindingResult.skipped.map(agents_bindings_js_1.describeBinding),
                conflicts: bindingResult.conflicts.map((conflict) => `${(0, agents_bindings_js_1.describeBinding)(conflict.binding)} (agent=${conflict.existingAgentId})`),
            },
        };
        if (opts.json) {
            (0, runtime_js_1.writeRuntimeJson)(runtime, payload);
        }
        else {
            runtime.log(`Agent: ${agentId}`);
            runtime.log(`Workspace: ${(0, utils_js_1.shortenHomePath)(workspaceDir)}`);
            runtime.log(`Agent dir: ${(0, utils_js_1.shortenHomePath)(agentDir)}`);
            if (model) {
                runtime.log(`Model: ${model}`);
            }
            if (bindingResult.conflicts.length > 0) {
                runtime.error([
                    "Skipped bindings already claimed by another agent:",
                    ...bindingResult.conflicts.map((conflict) => `- ${(0, agents_bindings_js_1.describeBinding)(conflict.binding)} (agent=${conflict.existingAgentId})`),
                ].join("\n"));
            }
        }
        return;
    }
    const prompter = (0, clack_prompter_js_1.createClackPrompter)();
    try {
        await prompter.intro("Add OpenClaw agent");
        const name = nameInput ??
            (await prompter.text({
                message: "Agent name",
                validate: (value) => {
                    if (!value?.trim()) {
                        return "Required";
                    }
                    const normalized = (0, session_key_js_1.normalizeAgentId)(value);
                    if (normalized === session_key_js_1.DEFAULT_AGENT_ID) {
                        return `"${session_key_js_1.DEFAULT_AGENT_ID}" is reserved. Choose another name.`;
                    }
                    return undefined;
                },
            }));
        const agentName = (0, string_coerce_js_1.normalizeOptionalString)(name) ?? "";
        const agentId = (0, session_key_js_1.normalizeAgentId)(agentName);
        if (agentName !== agentId) {
            await prompter.note(`Normalized id to "${agentId}".`, "Agent id");
        }
        const existingAgent = (0, agents_config_js_1.listAgentEntries)(cfg).find((agent) => (0, session_key_js_1.normalizeAgentId)(agent.id) === agentId);
        if (existingAgent) {
            const shouldUpdate = await prompter.confirm({
                message: `Agent "${agentId}" already exists. Update it?`,
                initialValue: false,
            });
            if (!shouldUpdate) {
                await prompter.outro("No changes made.");
                return;
            }
        }
        const workspaceDefault = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
        const workspaceInput = await prompter.text({
            message: "Workspace directory",
            initialValue: workspaceDefault,
            validate: (value) => (value?.trim() ? undefined : "Required"),
        });
        const workspaceDir = (0, utils_js_1.resolveUserPath)((0, string_coerce_js_1.normalizeOptionalString)(workspaceInput) || workspaceDefault);
        const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, agentId);
        let nextConfig = (0, agents_config_js_1.applyAgentConfig)(cfg, {
            agentId,
            name: agentName,
            workspace: workspaceDir,
            agentDir,
        });
        const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
        if (defaultAgentId !== agentId) {
            const sourceAuthPath = (0, paths_js_1.resolveAuthStorePath)((0, agent_scope_js_1.resolveAgentDir)(cfg, defaultAgentId));
            const destAuthPath = (0, paths_js_1.resolveAuthStorePath)(agentDir);
            const sameAuthPath = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.resolve(sourceAuthPath)) ===
                (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.resolve(destAuthPath));
            if (!sameAuthPath &&
                (await fileExists(sourceAuthPath)) &&
                !(await fileExists(destAuthPath))) {
                const shouldCopy = await prompter.confirm({
                    message: `Copy auth profiles from "${defaultAgentId}"?`,
                    initialValue: false,
                });
                if (shouldCopy) {
                    await promises_1.default.mkdir(node_path_1.default.dirname(destAuthPath), { recursive: true });
                    await promises_1.default.copyFile(sourceAuthPath, destAuthPath);
                    await prompter.note(`Copied auth profiles from "${defaultAgentId}".`, "Auth profiles");
                }
            }
        }
        const wantsAuth = await prompter.confirm({
            message: "Configure model/auth for this agent now?",
            initialValue: false,
        });
        if (wantsAuth) {
            const authStore = (0, auth_profiles_js_1.ensureAuthProfileStore)(agentDir, {
                allowKeychainPrompt: false,
            });
            const authChoice = await (0, auth_choice_prompt_js_1.promptAuthChoiceGrouped)({
                prompter,
                store: authStore,
                includeSkip: true,
                config: nextConfig,
            });
            const authResult = await (0, auth_choice_js_1.applyAuthChoice)({
                authChoice,
                config: nextConfig,
                prompter,
                runtime,
                agentDir,
                setDefaultModel: false,
                agentId,
            });
            nextConfig = authResult.config;
            if (authResult.agentModelOverride) {
                nextConfig = (0, agents_config_js_1.applyAgentConfig)(nextConfig, {
                    agentId,
                    model: authResult.agentModelOverride,
                });
            }
        }
        await (0, auth_choice_js_1.warnIfModelConfigLooksOff)(nextConfig, prompter, {
            agentId,
            agentDir,
        });
        let selection = [];
        const channelAccountIds = {};
        nextConfig = await (0, onboard_channels_js_1.setupChannels)(nextConfig, runtime, prompter, {
            allowSignalInstall: true,
            onSelection: (value) => {
                selection = value;
            },
            promptAccountIds: true,
            onAccountId: (channel, accountId) => {
                channelAccountIds[channel] = accountId;
            },
        });
        if (selection.length > 0) {
            const wantsBindings = await prompter.confirm({
                message: "Route selected channels to this agent now? (bindings)",
                initialValue: false,
            });
            if (wantsBindings) {
                const desiredBindings = (0, agents_bindings_js_1.buildChannelBindings)({
                    agentId,
                    selection,
                    config: nextConfig,
                    accountIds: channelAccountIds,
                });
                const result = (0, agents_bindings_js_1.applyAgentBindings)(nextConfig, desiredBindings);
                nextConfig = result.config;
                if (result.conflicts.length > 0) {
                    await prompter.note([
                        "Skipped bindings already claimed by another agent:",
                        ...result.conflicts.map((conflict) => `- ${(0, agents_bindings_js_1.describeBinding)(conflict.binding)} (agent=${conflict.existingAgentId})`),
                    ].join("\n"), "Routing bindings");
                }
            }
            else {
                await prompter.note([
                    "Routing unchanged. Add bindings when you're ready.",
                    "Docs: https://docs.openclaw.ai/concepts/multi-agent",
                ].join("\n"), "Routing");
            }
        }
        await (0, config_js_1.replaceConfigFile)({
            nextConfig,
            ...(baseHash !== undefined ? { baseHash } : {}),
        });
        (0, logging_js_1.logConfigUpdated)(runtime);
        await (0, onboard_helpers_js_1.ensureWorkspaceAndSessions)(workspaceDir, runtime, {
            skipBootstrap: Boolean(nextConfig.agents?.defaults?.skipBootstrap),
            agentId,
        });
        const payload = {
            agentId,
            name: agentName,
            workspace: workspaceDir,
            agentDir,
        };
        if (opts.json) {
            (0, runtime_js_1.writeRuntimeJson)(runtime, payload);
        }
        await prompter.outro(`Agent "${agentId}" ready.`);
    }
    catch (err) {
        if (err instanceof prompts_js_1.WizardCancelledError) {
            runtime.exit(1);
            return;
        }
        throw err;
    }
}
