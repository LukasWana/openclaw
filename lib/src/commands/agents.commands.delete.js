"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.agentsDeleteCommand = agentsDeleteCommand;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const config_js_1 = require("../config/config.js");
const logging_js_1 = require("../config/logging.js");
const sessions_js_1 = require("../config/sessions.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const runtime_js_2 = require("../runtime.js");
const clack_prompter_js_1 = require("../wizard/clack-prompter.js");
const agents_command_shared_js_1 = require("./agents.command-shared.js");
const agents_config_js_1 = require("./agents.config.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
async function agentsDeleteCommand(opts, runtime = runtime_js_2.defaultRuntime) {
    const configSnapshot = await (0, agents_command_shared_js_1.requireValidConfigFileSnapshot)(runtime);
    if (!configSnapshot) {
        return;
    }
    const cfg = configSnapshot.sourceConfig ?? configSnapshot.config;
    const baseHash = configSnapshot.hash;
    const input = opts.id?.trim();
    if (!input) {
        runtime.error("Agent id is required.");
        runtime.exit(1);
        return;
    }
    const agentId = (0, session_key_js_1.normalizeAgentId)(input);
    if (agentId !== input) {
        runtime.log(`Normalized agent id to "${agentId}".`);
    }
    if (agentId === session_key_js_1.DEFAULT_AGENT_ID) {
        runtime.error(`"${session_key_js_1.DEFAULT_AGENT_ID}" cannot be deleted.`);
        runtime.exit(1);
        return;
    }
    if ((0, agents_config_js_1.findAgentEntryIndex)((0, agents_config_js_1.listAgentEntries)(cfg), agentId) < 0) {
        runtime.error(`Agent "${agentId}" not found.`);
        runtime.exit(1);
        return;
    }
    if (!opts.force) {
        if (!process.stdin.isTTY) {
            runtime.error("Non-interactive session. Re-run with --force.");
            runtime.exit(1);
            return;
        }
        const prompter = (0, clack_prompter_js_1.createClackPrompter)();
        const confirmed = await prompter.confirm({
            message: `Delete agent "${agentId}" and prune workspace/state?`,
            initialValue: false,
        });
        if (!confirmed) {
            runtime.log("Cancelled.");
            return;
        }
    }
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, agentId);
    const sessionsDir = (0, sessions_js_1.resolveSessionTranscriptsDirForAgent)(agentId);
    const result = (0, agents_config_js_1.pruneAgentConfig)(cfg, agentId);
    await (0, config_js_1.replaceConfigFile)({
        nextConfig: result.config,
        ...(baseHash !== undefined ? { baseHash } : {}),
    });
    if (!opts.json) {
        (0, logging_js_1.logConfigUpdated)(runtime);
    }
    const quietRuntime = opts.json ? (0, agents_command_shared_js_1.createQuietRuntime)(runtime) : runtime;
    await (0, onboard_helpers_js_1.moveToTrash)(workspaceDir, quietRuntime);
    await (0, onboard_helpers_js_1.moveToTrash)(agentDir, quietRuntime);
    await (0, onboard_helpers_js_1.moveToTrash)(sessionsDir, quietRuntime);
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, {
            agentId,
            workspace: workspaceDir,
            agentDir,
            sessionsDir,
            removedBindings: result.removedBindings,
            removedAllow: result.removedAllow,
        });
    }
    else {
        runtime.log(`Deleted agent: ${agentId}`);
    }
}
