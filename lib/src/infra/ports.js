"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inspectPortUsage = exports.isDualStackLoopbackGatewayListeners = exports.formatPortDiagnostics = exports.classifyPortListener = exports.buildPortHints = exports.PortInUseError = void 0;
exports.describePortOwner = describePortOwner;
exports.ensurePortAvailable = ensurePortAvailable;
exports.handlePortError = handlePortError;
const globals_js_1 = require("../globals.js");
const logger_js_1 = require("../logger.js");
const runtime_js_1 = require("../runtime.js");
const errors_js_1 = require("./errors.js");
const ports_format_js_1 = require("./ports-format.js");
const ports_inspect_js_1 = require("./ports-inspect.js");
const ports_probe_js_1 = require("./ports-probe.js");
class PortInUseError extends Error {
    constructor(port, details) {
        super(`Port ${port} is already in use.`);
        this.name = "PortInUseError";
        this.port = port;
        this.details = details;
    }
}
exports.PortInUseError = PortInUseError;
async function describePortOwner(port) {
    const diagnostics = await (0, ports_inspect_js_1.inspectPortUsage)(port);
    if (diagnostics.listeners.length === 0) {
        return undefined;
    }
    return (0, ports_format_js_1.formatPortDiagnostics)(diagnostics).join("\n");
}
async function ensurePortAvailable(port) {
    // Detect EADDRINUSE early with a friendly message.
    try {
        await (0, ports_probe_js_1.tryListenOnPort)({ port });
    }
    catch (err) {
        if ((0, errors_js_1.isErrno)(err) && err.code === "EADDRINUSE") {
            throw new PortInUseError(port);
        }
        throw err;
    }
}
async function handlePortError(err, port, context, runtime = runtime_js_1.defaultRuntime) {
    // Uniform messaging for EADDRINUSE with optional owner details.
    if (err instanceof PortInUseError || ((0, errors_js_1.isErrno)(err) && err.code === "EADDRINUSE")) {
        const details = err instanceof PortInUseError
            ? (err.details ?? (await describePortOwner(port)))
            : await describePortOwner(port);
        runtime.error((0, globals_js_1.danger)(`${context} failed: port ${port} is already in use.`));
        if (details) {
            runtime.error((0, globals_js_1.info)("Port listener details:"));
            runtime.error(details);
            if (/openclaw|src\/index\.ts|dist\/index\.js/.test(details)) {
                runtime.error((0, globals_js_1.warn)("It looks like another OpenClaw instance is already running. Stop it or pick a different port."));
            }
        }
        runtime.error((0, globals_js_1.info)("Resolve by stopping the process using the port or passing --port <free-port>."));
        runtime.exit(1);
    }
    runtime.error((0, globals_js_1.danger)(`${context} failed: ${String(err)}`));
    if ((0, globals_js_1.shouldLogVerbose)()) {
        const stdout = err?.stdout;
        const stderr = err?.stderr;
        if (stdout?.trim()) {
            (0, logger_js_1.logDebug)(`stdout: ${stdout.trim()}`);
        }
        if (stderr?.trim()) {
            (0, logger_js_1.logDebug)(`stderr: ${stderr.trim()}`);
        }
    }
    runtime.exit(1);
    throw new Error("unreachable");
}
var ports_format_js_2 = require("./ports-format.js");
Object.defineProperty(exports, "buildPortHints", { enumerable: true, get: function () { return ports_format_js_2.buildPortHints; } });
Object.defineProperty(exports, "classifyPortListener", { enumerable: true, get: function () { return ports_format_js_2.classifyPortListener; } });
Object.defineProperty(exports, "formatPortDiagnostics", { enumerable: true, get: function () { return ports_format_js_2.formatPortDiagnostics; } });
Object.defineProperty(exports, "isDualStackLoopbackGatewayListeners", { enumerable: true, get: function () { return ports_format_js_2.isDualStackLoopbackGatewayListeners; } });
var ports_inspect_js_2 = require("./ports-inspect.js");
Object.defineProperty(exports, "inspectPortUsage", { enumerable: true, get: function () { return ports_inspect_js_2.inspectPortUsage; } });
