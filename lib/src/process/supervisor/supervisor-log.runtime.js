"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.warnProcessSupervisorSpawnFailure = warnProcessSupervisorSpawnFailure;
const subsystem_js_1 = require("../../logging/subsystem.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("process/supervisor");
function warnProcessSupervisorSpawnFailure(message) {
    log.warn(message);
}
