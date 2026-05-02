"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readSystemdUserLingerStatus = readSystemdUserLingerStatus;
exports.enableSystemdUserLinger = enableSystemdUserLinger;
const node_os_1 = __importDefault(require("node:os"));
const errors_js_1 = require("../infra/errors.js");
const exec_js_1 = require("../process/exec.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveLoginctlUser(env) {
    const fromEnv = (0, string_coerce_js_1.normalizeOptionalString)(env.USER) || (0, string_coerce_js_1.normalizeOptionalString)(env.LOGNAME);
    if (fromEnv) {
        return fromEnv;
    }
    try {
        return node_os_1.default.userInfo().username;
    }
    catch {
        return null;
    }
}
async function readSystemdUserLingerStatus(env) {
    const user = resolveLoginctlUser(env);
    if (!user) {
        return null;
    }
    try {
        const { stdout } = await (0, exec_js_1.runExec)("loginctl", ["show-user", user, "-p", "Linger"], {
            timeoutMs: 5000,
        });
        const line = stdout
            .split("\n")
            .map((entry) => entry.trim())
            .find((entry) => entry.startsWith("Linger="));
        const value = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(line?.split("=")[1]);
        if (value === "yes" || value === "no") {
            return { user, linger: value };
        }
    }
    catch {
        // ignore; loginctl may be unavailable
    }
    return null;
}
async function enableSystemdUserLinger(params) {
    const user = params.user ?? resolveLoginctlUser(params.env);
    if (!user) {
        return { ok: false, stdout: "", stderr: "Missing user", code: 1 };
    }
    const needsSudo = typeof process.getuid === "function" ? process.getuid() !== 0 : true;
    const sudoArgs = needsSudo && params.sudoMode !== undefined
        ? ["sudo", ...(params.sudoMode === "non-interactive" ? ["-n"] : [])]
        : [];
    const argv = [...sudoArgs, "loginctl", "enable-linger", user];
    try {
        const result = await (0, exec_js_1.runCommandWithTimeout)(argv, { timeoutMs: 30000 });
        return {
            ok: result.code === 0,
            stdout: result.stdout,
            stderr: result.stderr,
            code: result.code ?? 1,
        };
    }
    catch (error) {
        const message = (0, errors_js_1.formatErrorMessage)(error);
        return { ok: false, stdout: "", stderr: message, code: 1 };
    }
}
