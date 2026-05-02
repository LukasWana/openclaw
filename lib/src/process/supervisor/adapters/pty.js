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
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPtyAdapter = createPtyAdapter;
const kill_tree_js_1 = require("../../kill-tree.js");
const env_js_1 = require("./env.js");
const FORCE_KILL_WAIT_FALLBACK_MS = 4000;
async function createPtyAdapter(params) {
    const module = (await Promise.resolve().then(() => __importStar(require("@lydell/node-pty"))));
    const spawn = module.spawn ?? module.default?.spawn;
    if (!spawn) {
        throw new Error("PTY support is unavailable (node-pty spawn not found).");
    }
    const pty = spawn(params.shell, params.args, {
        cwd: params.cwd,
        env: params.env ? (0, env_js_1.toStringEnv)(params.env) : undefined,
        name: params.name ?? process.env.TERM ?? "xterm-256color",
        cols: params.cols ?? 120,
        rows: params.rows ?? 30,
    });
    let dataListener = null;
    let exitListener = null;
    let waitResult = null;
    let resolveWait = null;
    let waitPromise = null;
    let forceKillWaitFallbackTimer = null;
    const clearForceKillWaitFallback = () => {
        if (!forceKillWaitFallbackTimer) {
            return;
        }
        clearTimeout(forceKillWaitFallbackTimer);
        forceKillWaitFallbackTimer = null;
    };
    const settleWait = (value) => {
        if (waitResult) {
            return;
        }
        clearForceKillWaitFallback();
        waitResult = value;
        if (resolveWait) {
            const resolve = resolveWait;
            resolveWait = null;
            resolve(value);
        }
    };
    const scheduleForceKillWaitFallback = (signal) => {
        clearForceKillWaitFallback();
        // Some PTY hosts fail to emit onExit after kill; use a delayed fallback
        // so callers can still unblock without marking termination immediately.
        forceKillWaitFallbackTimer = setTimeout(() => {
            settleWait({ code: null, signal });
        }, FORCE_KILL_WAIT_FALLBACK_MS);
        forceKillWaitFallbackTimer.unref();
    };
    exitListener =
        pty.onExit((event) => {
            const signal = event.signal && event.signal !== 0 ? event.signal : null;
            settleWait({ code: event.exitCode ?? null, signal });
        }) ?? null;
    const stdin = {
        destroyed: false,
        write: (data, cb) => {
            try {
                pty.write(data);
                cb?.(null);
            }
            catch (err) {
                cb?.(err);
            }
        },
        end: () => {
            try {
                const eof = process.platform === "win32" ? "\x1a" : "\x04";
                pty.write(eof);
            }
            catch {
                // ignore EOF errors
            }
        },
    };
    const onStdout = (listener) => {
        dataListener =
            pty.onData((chunk) => {
                listener(chunk);
            }) ?? null;
    };
    const onStderr = (_listener) => {
        // PTY gives a unified output stream.
    };
    const wait = async () => {
        if (waitResult) {
            return waitResult;
        }
        if (!waitPromise) {
            waitPromise = new Promise((resolve) => {
                resolveWait = resolve;
                if (waitResult) {
                    const settled = waitResult;
                    resolveWait = null;
                    resolve(settled);
                }
            });
        }
        return waitPromise;
    };
    const kill = (signal = "SIGKILL") => {
        try {
            if (signal === "SIGKILL" && typeof pty.pid === "number" && pty.pid > 0) {
                (0, kill_tree_js_1.killProcessTree)(pty.pid);
            }
            else if (process.platform === "win32") {
                pty.kill();
            }
            else {
                pty.kill(signal);
            }
        }
        catch {
            // ignore kill errors
        }
        if (signal === "SIGKILL") {
            scheduleForceKillWaitFallback(signal);
        }
    };
    const dispose = () => {
        try {
            dataListener?.dispose();
        }
        catch {
            // ignore disposal errors
        }
        try {
            exitListener?.dispose();
        }
        catch {
            // ignore disposal errors
        }
        clearForceKillWaitFallback();
        dataListener = null;
        exitListener = null;
        settleWait({ code: null, signal: null });
    };
    return {
        pid: pty.pid || undefined,
        stdin,
        onStdout,
        onStderr,
        wait,
        kill,
        dispose,
    };
}
