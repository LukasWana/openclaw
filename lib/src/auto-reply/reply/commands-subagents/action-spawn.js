"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSubagentsSpawnAction = handleSubagentsSpawnAction;
const subagent_spawn_js_1 = require("../../../agents/subagent-spawn.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const shared_js_1 = require("./shared.js");
async function handleSubagentsSpawnAction(ctx) {
    const { params, requesterKey, restTokens } = ctx;
    const requesterSessionEntry = params.sessionStore?.[requesterKey] ?? params.sessionEntry;
    const agentId = restTokens[0];
    const taskParts = [];
    let model;
    let thinking;
    for (let i = 1; i < restTokens.length; i++) {
        if (restTokens[i] === "--model" && i + 1 < restTokens.length) {
            i += 1;
            model = restTokens[i];
        }
        else if (restTokens[i] === "--thinking" && i + 1 < restTokens.length) {
            i += 1;
            thinking = restTokens[i];
        }
        else {
            taskParts.push(restTokens[i]);
        }
    }
    const task = taskParts.join(" ").trim();
    if (!agentId || !task) {
        return (0, shared_js_1.stopWithText)("Usage: /subagents spawn <agentId> <task> [--model <model>] [--thinking <level>]");
    }
    const commandTo = (0, string_coerce_js_1.normalizeOptionalString)(params.command.to) ?? "";
    const originatingTo = (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.OriginatingTo) ?? "";
    const fallbackTo = (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.To) ?? "";
    const normalizedTo = originatingTo || commandTo || fallbackTo || undefined;
    const result = await (0, subagent_spawn_js_1.spawnSubagentDirect)({
        task,
        agentId,
        model,
        thinking,
        mode: "run",
        cleanup: "keep",
        expectsCompletionMessage: true,
    }, {
        agentSessionKey: requesterKey,
        agentChannel: params.ctx.OriginatingChannel ?? params.command.channel,
        agentAccountId: params.ctx.AccountId,
        agentTo: normalizedTo,
        agentThreadId: params.ctx.MessageThreadId,
        agentGroupId: requesterSessionEntry?.groupId ?? null,
        agentGroupChannel: requesterSessionEntry?.groupChannel ?? null,
        agentGroupSpace: requesterSessionEntry?.space ?? null,
    });
    if (result.status === "accepted") {
        return (0, shared_js_1.stopWithText)(`Spawned subagent ${agentId} (session ${result.childSessionKey}, run ${result.runId?.slice(0, 8)}).`);
    }
    return (0, shared_js_1.stopWithText)(`Spawn failed: ${result.error ?? result.status}`);
}
