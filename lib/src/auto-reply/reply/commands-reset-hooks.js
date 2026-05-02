"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.emitResetCommandHooks = emitResetCommandHooks;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const globals_js_1 = require("../../globals.js");
const internal_hooks_js_1 = require("../../hooks/internal-hooks.js");
const hook_runner_global_js_1 = require("../../plugins/hook-runner-global.js");
const session_key_js_1 = require("../../routing/session-key.js");
let routeReplyRuntimePromise = null;
function loadRouteReplyRuntime() {
    routeReplyRuntimePromise ?? (routeReplyRuntimePromise = Promise.resolve().then(() => __importStar(require("./route-reply.runtime.js"))));
    return routeReplyRuntimePromise;
}
function parseTranscriptMessages(content) {
    const messages = [];
    for (const line of content.split("\n")) {
        if (!line.trim()) {
            continue;
        }
        try {
            const entry = JSON.parse(line);
            if (entry.type === "message" && entry.message) {
                messages.push(entry.message);
            }
        }
        catch {
            // Skip malformed lines from partially-written transcripts.
        }
    }
    return messages;
}
async function findLatestArchivedTranscript(sessionFile) {
    try {
        const dir = node_path_1.default.dirname(sessionFile);
        const base = node_path_1.default.basename(sessionFile);
        const resetPrefix = `${base}.reset.`;
        const archived = (await promises_1.default.readdir(dir))
            .filter((name) => name.startsWith(resetPrefix))
            .toSorted();
        const latest = archived[archived.length - 1];
        return latest ? node_path_1.default.join(dir, latest) : undefined;
    }
    catch {
        return undefined;
    }
}
async function loadBeforeResetTranscript(params) {
    const sessionFile = params.sessionFile;
    if (!sessionFile) {
        (0, globals_js_1.logVerbose)("before_reset: no session file available, firing hook with empty messages");
        return { sessionFile, messages: [] };
    }
    try {
        return {
            sessionFile,
            messages: parseTranscriptMessages(await promises_1.default.readFile(sessionFile, "utf-8")),
        };
    }
    catch (err) {
        if (err?.code !== "ENOENT") {
            (0, globals_js_1.logVerbose)(`before_reset: failed to read session file ${sessionFile}; firing hook with empty messages (${String(err)})`);
            return { sessionFile, messages: [] };
        }
    }
    const archivedSessionFile = await findLatestArchivedTranscript(sessionFile);
    if (!archivedSessionFile) {
        (0, globals_js_1.logVerbose)(`before_reset: failed to find archived transcript for ${sessionFile}; firing hook with empty messages`);
        return { sessionFile, messages: [] };
    }
    try {
        return {
            sessionFile: archivedSessionFile,
            messages: parseTranscriptMessages(await promises_1.default.readFile(archivedSessionFile, "utf-8")),
        };
    }
    catch (err) {
        (0, globals_js_1.logVerbose)(`before_reset: failed to read archived session file ${archivedSessionFile}; firing hook with empty messages (${String(err)})`);
        return { sessionFile: archivedSessionFile, messages: [] };
    }
}
async function emitResetCommandHooks(params) {
    const hookEvent = (0, internal_hooks_js_1.createInternalHookEvent)("command", params.action, params.sessionKey ?? "", {
        sessionEntry: params.sessionEntry,
        previousSessionEntry: params.previousSessionEntry,
        commandSource: params.command.surface,
        senderId: params.command.senderId,
        workspaceDir: params.workspaceDir,
        cfg: params.cfg,
    });
    await (0, internal_hooks_js_1.triggerInternalHook)(hookEvent);
    params.command.resetHookTriggered = true;
    if (hookEvent.messages.length > 0) {
        const channel = params.ctx.OriginatingChannel || params.command.channel;
        const to = params.ctx.OriginatingTo || params.command.from || params.command.to;
        if (channel && to) {
            const { routeReply } = await loadRouteReplyRuntime();
            await routeReply({
                payload: { text: hookEvent.messages.join("\n\n") },
                channel,
                to,
                sessionKey: params.sessionKey,
                accountId: params.ctx.AccountId,
                requesterSenderId: params.command.senderId,
                requesterSenderName: params.ctx.SenderName,
                requesterSenderUsername: params.ctx.SenderUsername,
                requesterSenderE164: params.ctx.SenderE164,
                threadId: params.ctx.MessageThreadId,
                cfg: params.cfg,
            });
        }
    }
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    if (hookRunner?.hasHooks("before_reset")) {
        const prevEntry = params.previousSessionEntry;
        void (async () => {
            const { sessionFile, messages } = await loadBeforeResetTranscript({
                sessionFile: prevEntry?.sessionFile,
            });
            try {
                await hookRunner.runBeforeReset({ sessionFile, messages, reason: params.action }, {
                    agentId: (0, session_key_js_1.resolveAgentIdFromSessionKey)(params.sessionKey),
                    sessionKey: params.sessionKey,
                    sessionId: prevEntry?.sessionId,
                    workspaceDir: params.workspaceDir,
                });
            }
            catch (err) {
                (0, globals_js_1.logVerbose)(`before_reset hook failed: ${String(err)}`);
            }
        })();
    }
}
