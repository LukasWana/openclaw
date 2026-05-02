"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultRuntime = void 0;
exports.createNonExitingRuntime = createNonExitingRuntime;
exports.writeRuntimeJson = writeRuntimeJson;
const progress_line_js_1 = require("./terminal/progress-line.js");
const restore_js_1 = require("./terminal/restore.js");
function shouldEmitRuntimeLog(env = process.env) {
    if (env.VITEST !== "true") {
        return true;
    }
    if (env.OPENCLAW_TEST_RUNTIME_LOG === "1") {
        return true;
    }
    const maybeMockedLog = console.log;
    return typeof maybeMockedLog.mock === "object";
}
function shouldEmitRuntimeStdout(env = process.env) {
    if (env.VITEST !== "true") {
        return true;
    }
    if (env.OPENCLAW_TEST_RUNTIME_LOG === "1") {
        return true;
    }
    const stdout = process.stdout;
    return typeof stdout.write.mock === "object";
}
function isPipeClosedError(err) {
    const code = err?.code;
    return code === "EPIPE" || code === "EIO";
}
function hasRuntimeOutputWriter(runtime) {
    return typeof runtime.writeStdout === "function";
}
function writeStdout(value) {
    if (!shouldEmitRuntimeStdout()) {
        return;
    }
    (0, progress_line_js_1.clearActiveProgressLine)();
    const line = value.endsWith("\n") ? value : `${value}\n`;
    try {
        process.stdout.write(line);
    }
    catch (err) {
        if (isPipeClosedError(err)) {
            return;
        }
        throw err;
    }
}
function createRuntimeIo() {
    return {
        log: (...args) => {
            if (!shouldEmitRuntimeLog()) {
                return;
            }
            (0, progress_line_js_1.clearActiveProgressLine)();
            console.log(...args);
        },
        error: (...args) => {
            (0, progress_line_js_1.clearActiveProgressLine)();
            console.error(...args);
        },
        writeStdout,
        writeJson: (value, space = 2) => {
            writeStdout(JSON.stringify(value, null, space > 0 ? space : undefined));
        },
    };
}
exports.defaultRuntime = {
    ...createRuntimeIo(),
    exit: (code) => {
        (0, restore_js_1.restoreTerminalState)("runtime exit", { resumeStdinIfPaused: false });
        process.exit(code);
        throw new Error("unreachable"); // satisfies tests when mocked
    },
};
function createNonExitingRuntime() {
    return {
        ...createRuntimeIo(),
        exit: (code) => {
            throw new Error(`exit ${code}`);
        },
    };
}
function writeRuntimeJson(runtime, value, space = 2) {
    if (hasRuntimeOutputWriter(runtime)) {
        runtime.writeJson(value, space);
        return;
    }
    runtime.log(JSON.stringify(value, null, space > 0 ? space : undefined));
}
