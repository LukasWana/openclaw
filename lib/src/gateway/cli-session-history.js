"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveClaudeCliSessionFilePath = exports.readClaudeCliSessionMessages = exports.mergeImportedChatHistoryMessages = void 0;
exports.augmentChatHistoryWithCliSessionImports = augmentChatHistoryWithCliSessionImports;
const model_selection_js_1 = require("../agents/model-selection.js");
const cli_session_history_claude_js_1 = require("./cli-session-history.claude.js");
Object.defineProperty(exports, "readClaudeCliSessionMessages", { enumerable: true, get: function () { return cli_session_history_claude_js_1.readClaudeCliSessionMessages; } });
Object.defineProperty(exports, "resolveClaudeCliSessionFilePath", { enumerable: true, get: function () { return cli_session_history_claude_js_1.resolveClaudeCliSessionFilePath; } });
const cli_session_history_merge_js_1 = require("./cli-session-history.merge.js");
Object.defineProperty(exports, "mergeImportedChatHistoryMessages", { enumerable: true, get: function () { return cli_session_history_merge_js_1.mergeImportedChatHistoryMessages; } });
function augmentChatHistoryWithCliSessionImports(params) {
    const cliSessionId = (0, cli_session_history_claude_js_1.resolveClaudeCliBindingSessionId)(params.entry);
    if (!cliSessionId) {
        return params.localMessages;
    }
    const normalizedProvider = (0, model_selection_js_1.normalizeProviderId)(params.provider ?? "");
    if (normalizedProvider &&
        normalizedProvider !== cli_session_history_claude_js_1.CLAUDE_CLI_PROVIDER &&
        params.localMessages.length > 0) {
        return params.localMessages;
    }
    const importedMessages = (0, cli_session_history_claude_js_1.readClaudeCliSessionMessages)({
        cliSessionId,
        homeDir: params.homeDir,
    });
    return (0, cli_session_history_merge_js_1.mergeImportedChatHistoryMessages)({
        localMessages: params.localMessages,
        importedMessages,
    });
}
