"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleProcessSendKeys = handleProcessSendKeys;
const bash_tools_shared_js_1 = require("./bash-tools.shared.js");
const pty_keys_js_1 = require("./pty-keys.js");
function failText(text) {
    return {
        content: [
            {
                type: "text",
                text,
            },
        ],
        details: { status: "failed" },
    };
}
async function writeToStdin(stdin, data) {
    await new Promise((resolve, reject) => {
        stdin.write(data, (err) => {
            if (err) {
                reject(err);
            }
            else {
                resolve();
            }
        });
    });
}
async function handleProcessSendKeys(params) {
    const request = {
        keys: params.keys,
        hex: params.hex,
        literal: params.literal,
    };
    if (params.session.cursorKeyMode === "unknown" && (0, pty_keys_js_1.hasCursorModeSensitiveKeys)(request)) {
        return failText(`Session ${params.sessionId} cursor key mode is not known yet. Poll or log until startup output appears, then retry send-keys.`);
    }
    const cursorKeyMode = params.session.cursorKeyMode === "unknown" ? undefined : params.session.cursorKeyMode;
    const { data, warnings } = (0, pty_keys_js_1.encodeKeySequence)(request, cursorKeyMode);
    if (!data) {
        return failText("No key data provided.");
    }
    await writeToStdin(params.stdin, data);
    return {
        content: [
            {
                type: "text",
                text: `Sent ${data.length} bytes to session ${params.sessionId}.` +
                    (warnings.length ? `\nWarnings:\n- ${warnings.join("\n- ")}` : ""),
            },
        ],
        details: {
            status: "running",
            sessionId: params.sessionId,
            name: (0, bash_tools_shared_js_1.deriveSessionName)(params.session.command),
        },
    };
}
