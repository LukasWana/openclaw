"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSubagentsLogAction = handleSubagentsLogAction;
const call_js_1 = require("../../../gateway/call.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const subagents_utils_js_1 = require("../subagents-utils.js");
const shared_js_1 = require("./shared.js");
async function handleSubagentsLogAction(ctx) {
    const { runs, restTokens } = ctx;
    const target = restTokens[0];
    if (!target) {
        return (0, shared_js_1.stopWithText)("📜 Usage: /subagents log <id|#> [limit]");
    }
    const includeTools = restTokens.some((token) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(token) === "tools");
    const limitToken = restTokens.find((token) => /^\d+$/.test(token));
    const limit = limitToken ? Math.min(200, Math.max(1, Number.parseInt(limitToken, 10))) : 20;
    const targetResolution = (0, shared_js_1.resolveSubagentEntryForToken)(runs, target);
    if ("reply" in targetResolution) {
        return targetResolution.reply;
    }
    const history = await (0, call_js_1.callGateway)({
        method: "chat.history",
        params: { sessionKey: targetResolution.entry.childSessionKey, limit },
    });
    const rawMessages = Array.isArray(history?.messages) ? history.messages : [];
    const filtered = includeTools ? rawMessages : (0, shared_js_1.stripToolMessages)(rawMessages);
    const lines = (0, shared_js_1.formatLogLines)(filtered);
    const header = `📜 Subagent log: ${(0, subagents_utils_js_1.formatRunLabel)(targetResolution.entry)}`;
    if (lines.length === 0) {
        return (0, shared_js_1.stopWithText)(`${header}\n(no messages)`);
    }
    return (0, shared_js_1.stopWithText)([header, ...lines].join("\n"));
}
