"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.copyToClipboard = copyToClipboard;
const exec_js_1 = require("../process/exec.js");
async function copyToClipboard(value) {
    const attempts = [
        { argv: ["pbcopy"] },
        { argv: ["xclip", "-selection", "clipboard"] },
        { argv: ["wl-copy"] },
        { argv: ["clip.exe"] }, // WSL / Windows
        { argv: ["powershell", "-NoProfile", "-Command", "Set-Clipboard"] },
    ];
    for (const attempt of attempts) {
        try {
            const result = await (0, exec_js_1.runCommandWithTimeout)(attempt.argv, {
                timeoutMs: 3000,
                input: value,
            });
            if (result.code === 0 && !result.killed) {
                return true;
            }
        }
        catch {
            // keep trying the next fallback
        }
    }
    return false;
}
