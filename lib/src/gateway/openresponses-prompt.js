"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildAgentPrompt = buildAgentPrompt;
const agent_prompt_js_1 = require("./agent-prompt.js");
function extractTextContent(content) {
    if (typeof content === "string") {
        return content;
    }
    return content
        .map((part) => {
        if (part.type === "input_text") {
            return part.text;
        }
        if (part.type === "output_text") {
            return part.text;
        }
        return "";
    })
        .filter(Boolean)
        .join("\n");
}
function buildAgentPrompt(input) {
    if (typeof input === "string") {
        return { message: input };
    }
    const systemParts = [];
    const conversationEntries = [];
    for (const item of input) {
        if (item.type === "message") {
            const content = extractTextContent(item.content).trim();
            if (!content) {
                continue;
            }
            if (item.role === "system" || item.role === "developer") {
                systemParts.push(content);
                continue;
            }
            const normalizedRole = item.role === "assistant" ? "assistant" : "user";
            const sender = normalizedRole === "assistant" ? "Assistant" : "User";
            conversationEntries.push({
                role: normalizedRole,
                entry: { sender, body: content },
            });
        }
        else if (item.type === "function_call_output") {
            conversationEntries.push({
                role: "tool",
                entry: { sender: `Tool:${item.call_id}`, body: item.output },
            });
        }
        // Skip reasoning and item_reference for prompt building (Phase 1)
    }
    const message = (0, agent_prompt_js_1.buildAgentMessageFromConversationEntries)(conversationEntries);
    return {
        message,
        extraSystemPrompt: systemParts.length > 0 ? systemParts.join("\n\n") : undefined,
    };
}
