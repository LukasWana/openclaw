"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.statusJsonCommand = statusJsonCommand;
const status_json_command_ts_1 = require("./status-json-command.ts");
const status_scan_fast_json_js_1 = require("./status.scan.fast-json.js");
async function statusJsonCommand(opts, runtime) {
    await (0, status_json_command_ts_1.runStatusJsonCommand)({
        opts,
        runtime,
        scanStatusJsonFast: status_scan_fast_json_js_1.scanStatusJsonFast,
        includeSecurityAudit: opts.all === true,
        suppressHealthErrors: true,
    });
}
