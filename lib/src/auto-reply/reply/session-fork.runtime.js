"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.forkSessionFromParentRuntime = forkSessionFromParentRuntime;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const paths_js_1 = require("../../config/sessions/paths.js");
function forkSessionFromParentRuntime(params) {
    const parentSessionFile = (0, paths_js_1.resolveSessionFilePath)(params.parentEntry.sessionId, params.parentEntry, { agentId: params.agentId, sessionsDir: params.sessionsDir });
    if (!parentSessionFile || !node_fs_1.default.existsSync(parentSessionFile)) {
        return null;
    }
    try {
        const manager = pi_coding_agent_1.SessionManager.open(parentSessionFile);
        const leafId = manager.getLeafId();
        if (leafId) {
            const sessionFile = manager.createBranchedSession(leafId) ?? manager.getSessionFile();
            const sessionId = manager.getSessionId();
            if (sessionFile && sessionId) {
                return { sessionId, sessionFile };
            }
        }
        const sessionId = node_crypto_1.default.randomUUID();
        const timestamp = new Date().toISOString();
        const fileTimestamp = timestamp.replace(/[:.]/g, "-");
        const sessionFile = node_path_1.default.join(manager.getSessionDir(), `${fileTimestamp}_${sessionId}.jsonl`);
        const header = {
            type: "session",
            version: pi_coding_agent_1.CURRENT_SESSION_VERSION,
            id: sessionId,
            timestamp,
            cwd: manager.getCwd(),
            parentSession: parentSessionFile,
        };
        node_fs_1.default.writeFileSync(sessionFile, `${JSON.stringify(header)}\n`, {
            encoding: "utf-8",
            mode: 0o600,
            flag: "wx",
        });
        return { sessionId, sessionFile };
    }
    catch {
        return null;
    }
}
