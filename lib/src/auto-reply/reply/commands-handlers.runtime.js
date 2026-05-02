"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadCommandHandlers = loadCommandHandlers;
const commands_acp_js_1 = require("./commands-acp.js");
const commands_allowlist_js_1 = require("./commands-allowlist.js");
const commands_approve_js_1 = require("./commands-approve.js");
const commands_bash_js_1 = require("./commands-bash.js");
const commands_btw_js_1 = require("./commands-btw.js");
const commands_compact_js_1 = require("./commands-compact.js");
const commands_config_js_1 = require("./commands-config.js");
const commands_context_command_js_1 = require("./commands-context-command.js");
const commands_info_js_1 = require("./commands-info.js");
const commands_mcp_js_1 = require("./commands-mcp.js");
const commands_models_js_1 = require("./commands-models.js");
const commands_plugin_js_1 = require("./commands-plugin.js");
const commands_plugins_js_1 = require("./commands-plugins.js");
const commands_session_js_1 = require("./commands-session.js");
const commands_subagents_js_1 = require("./commands-subagents.js");
const commands_tasks_js_1 = require("./commands-tasks.js");
const commands_tts_js_1 = require("./commands-tts.js");
const commands_whoami_js_1 = require("./commands-whoami.js");
function loadCommandHandlers() {
    return [
        commands_plugin_js_1.handlePluginCommand,
        commands_btw_js_1.handleBtwCommand,
        commands_bash_js_1.handleBashCommand,
        commands_session_js_1.handleActivationCommand,
        commands_session_js_1.handleSendPolicyCommand,
        commands_session_js_1.handleFastCommand,
        commands_session_js_1.handleUsageCommand,
        commands_session_js_1.handleSessionCommand,
        commands_session_js_1.handleRestartCommand,
        commands_tts_js_1.handleTtsCommands,
        commands_info_js_1.handleHelpCommand,
        commands_info_js_1.handleCommandsListCommand,
        commands_info_js_1.handleToolsCommand,
        commands_info_js_1.handleStatusCommand,
        commands_tasks_js_1.handleTasksCommand,
        commands_allowlist_js_1.handleAllowlistCommand,
        commands_approve_js_1.handleApproveCommand,
        commands_context_command_js_1.handleContextCommand,
        commands_info_js_1.handleExportSessionCommand,
        commands_whoami_js_1.handleWhoamiCommand,
        commands_subagents_js_1.handleSubagentsCommand,
        commands_acp_js_1.handleAcpCommand,
        commands_mcp_js_1.handleMcpCommand,
        commands_plugins_js_1.handlePluginsCommand,
        commands_config_js_1.handleConfigCommand,
        commands_config_js_1.handleDebugCommand,
        commands_models_js_1.handleModelsCommand,
        commands_session_js_1.handleStopCommand,
        commands_compact_js_1.handleCompactCommand,
        commands_session_js_1.handleAbortTrigger,
    ];
}
