"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PluginApprovalResolutions = exports.isPromptInjectionHookName = exports.PROMPT_INJECTION_HOOK_NAMES = exports.isPluginHookName = exports.PLUGIN_HOOK_NAMES = exports.stripPromptMutationFieldsFromLegacyHookResult = exports.PLUGIN_PROMPT_MUTATION_RESULT_FIELDS = void 0;
var hook_before_agent_start_types_js_1 = require("./hook-before-agent-start.types.js");
Object.defineProperty(exports, "PLUGIN_PROMPT_MUTATION_RESULT_FIELDS", { enumerable: true, get: function () { return hook_before_agent_start_types_js_1.PLUGIN_PROMPT_MUTATION_RESULT_FIELDS; } });
Object.defineProperty(exports, "stripPromptMutationFieldsFromLegacyHookResult", { enumerable: true, get: function () { return hook_before_agent_start_types_js_1.stripPromptMutationFieldsFromLegacyHookResult; } });
exports.PLUGIN_HOOK_NAMES = [
    "before_model_resolve",
    "before_prompt_build",
    "before_agent_start",
    "before_agent_reply",
    "llm_input",
    "llm_output",
    "agent_end",
    "before_compaction",
    "after_compaction",
    "before_reset",
    "inbound_claim",
    "message_received",
    "message_sending",
    "message_sent",
    "before_tool_call",
    "after_tool_call",
    "tool_result_persist",
    "before_message_write",
    "session_start",
    "session_end",
    "subagent_spawning",
    "subagent_delivery_target",
    "subagent_spawned",
    "subagent_ended",
    "gateway_start",
    "gateway_stop",
    "before_dispatch",
    "reply_dispatch",
    "before_install",
];
const assertAllPluginHookNamesListed = true;
void assertAllPluginHookNamesListed;
const pluginHookNameSet = new Set(exports.PLUGIN_HOOK_NAMES);
const isPluginHookName = (hookName) => typeof hookName === "string" && pluginHookNameSet.has(hookName);
exports.isPluginHookName = isPluginHookName;
exports.PROMPT_INJECTION_HOOK_NAMES = [
    "before_prompt_build",
    "before_agent_start",
];
const promptInjectionHookNameSet = new Set(exports.PROMPT_INJECTION_HOOK_NAMES);
const isPromptInjectionHookName = (hookName) => promptInjectionHookNameSet.has(hookName);
exports.isPromptInjectionHookName = isPromptInjectionHookName;
exports.PluginApprovalResolutions = {
    ALLOW_ONCE: "allow-once",
    ALLOW_ALWAYS: "allow-always",
    DENY: "deny",
    TIMEOUT: "timeout",
    CANCELLED: "cancelled",
};
