"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runStatusJsonCommand = runStatusJsonCommand;
const runtime_js_1 = require("../runtime.js");
const status_json_runtime_ts_1 = require("./status-json-runtime.ts");
async function runStatusJsonCommand(params) {
    const scan = await params.scanStatusJsonFast({ timeoutMs: params.opts.timeoutMs, all: params.opts.all }, params.runtime);
    (0, runtime_js_1.writeRuntimeJson)(params.runtime, await (0, status_json_runtime_ts_1.resolveStatusJsonOutput)({
        scan,
        opts: params.opts,
        includeSecurityAudit: params.includeSecurityAudit,
        includePluginCompatibility: params.includePluginCompatibility,
        suppressHealthErrors: params.suppressHealthErrors,
    }));
}
