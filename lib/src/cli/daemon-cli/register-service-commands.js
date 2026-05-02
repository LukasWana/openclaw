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
exports.addGatewayServiceCommands = addGatewayServiceCommands;
const command_options_js_1 = require("../command-options.js");
let daemonInstallModulePromise;
let daemonLifecycleModulePromise;
let daemonStatusModulePromise;
function loadDaemonInstallModule() {
    daemonInstallModulePromise ?? (daemonInstallModulePromise = Promise.resolve().then(() => __importStar(require("./install.runtime.js"))));
    return daemonInstallModulePromise;
}
function loadDaemonLifecycleModule() {
    daemonLifecycleModulePromise ?? (daemonLifecycleModulePromise = Promise.resolve().then(() => __importStar(require("./lifecycle.runtime.js"))));
    return daemonLifecycleModulePromise;
}
function loadDaemonStatusModule() {
    daemonStatusModulePromise ?? (daemonStatusModulePromise = Promise.resolve().then(() => __importStar(require("./status.runtime.js"))));
    return daemonStatusModulePromise;
}
function resolveInstallOptions(cmdOpts, command) {
    const parentForce = (0, command_options_js_1.inheritOptionFromParent)(command, "force");
    const parentPort = (0, command_options_js_1.inheritOptionFromParent)(command, "port");
    const parentToken = (0, command_options_js_1.inheritOptionFromParent)(command, "token");
    return {
        ...cmdOpts,
        force: Boolean(cmdOpts.force || parentForce),
        port: cmdOpts.port ?? parentPort,
        token: cmdOpts.token ?? parentToken,
    };
}
function resolveRpcOptions(cmdOpts, command) {
    const parentToken = (0, command_options_js_1.inheritOptionFromParent)(command, "token");
    const parentPassword = (0, command_options_js_1.inheritOptionFromParent)(command, "password");
    return {
        ...cmdOpts,
        token: cmdOpts.token ?? parentToken,
        password: cmdOpts.password ?? parentPassword,
    };
}
function addGatewayServiceCommands(parent, opts) {
    parent
        .command("status")
        .description(opts?.statusDescription ?? "Show gateway service status + probe the Gateway")
        .option("--url <url>", "Gateway WebSocket URL (defaults to config/remote/local)")
        .option("--token <token>", "Gateway token (if required)")
        .option("--password <password>", "Gateway password (password auth)")
        .option("--timeout <ms>", "Timeout in ms", "10000")
        .option("--no-probe", "Skip RPC probe")
        .option("--require-rpc", "Exit non-zero when the RPC probe fails", false)
        .option("--deep", "Scan system-level services", false)
        .option("--json", "Output JSON", false)
        .action(async (cmdOpts, command) => {
        const { runDaemonStatus } = await loadDaemonStatusModule();
        await runDaemonStatus({
            rpc: resolveRpcOptions(cmdOpts, command),
            probe: Boolean(cmdOpts.probe),
            requireRpc: Boolean(cmdOpts.requireRpc),
            deep: Boolean(cmdOpts.deep),
            json: Boolean(cmdOpts.json),
        });
    });
    parent
        .command("install")
        .description("Install the Gateway service (launchd/systemd/schtasks)")
        .option("--port <port>", "Gateway port")
        .option("--runtime <runtime>", "Daemon runtime (node|bun). Default: node")
        .option("--token <token>", "Gateway token (token auth)")
        .option("--force", "Reinstall/overwrite if already installed", false)
        .option("--json", "Output JSON", false)
        .action(async (cmdOpts, command) => {
        const { runDaemonInstall } = await loadDaemonInstallModule();
        await runDaemonInstall(resolveInstallOptions(cmdOpts, command));
    });
    parent
        .command("uninstall")
        .description("Uninstall the Gateway service (launchd/systemd/schtasks)")
        .option("--json", "Output JSON", false)
        .action(async (cmdOpts) => {
        const { runDaemonUninstall } = await loadDaemonLifecycleModule();
        await runDaemonUninstall(cmdOpts);
    });
    parent
        .command("start")
        .description("Start the Gateway service (launchd/systemd/schtasks)")
        .option("--json", "Output JSON", false)
        .action(async (cmdOpts) => {
        const { runDaemonStart } = await loadDaemonLifecycleModule();
        await runDaemonStart(cmdOpts);
    });
    parent
        .command("stop")
        .description("Stop the Gateway service (launchd/systemd/schtasks)")
        .option("--json", "Output JSON", false)
        .action(async (cmdOpts) => {
        const { runDaemonStop } = await loadDaemonLifecycleModule();
        await runDaemonStop(cmdOpts);
    });
    parent
        .command("restart")
        .description("Restart the Gateway service (launchd/systemd/schtasks)")
        .option("--json", "Output JSON", false)
        .action(async (cmdOpts) => {
        const { runDaemonRestart } = await loadDaemonLifecycleModule();
        await runDaemonRestart(cmdOpts);
    });
}
