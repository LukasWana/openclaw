"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeRunDoctorStartupChannelMaintenance = maybeRunDoctorStartupChannelMaintenance;
const lifecycle_startup_js_1 = require("../channels/plugins/lifecycle-startup.js");
async function maybeRunDoctorStartupChannelMaintenance(params) {
    if (!params.shouldRepair) {
        return;
    }
    await (0, lifecycle_startup_js_1.runChannelPluginStartupMaintenance)({
        cfg: params.cfg,
        env: params.env ?? process.env,
        log: {
            info: (message) => params.runtime.log(message),
            warn: (message) => params.runtime.error(message),
        },
        trigger: "doctor-fix",
        logPrefix: "doctor",
    });
}
