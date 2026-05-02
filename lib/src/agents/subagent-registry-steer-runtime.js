"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.configureSubagentRegistrySteerRuntime = configureSubagentRegistrySteerRuntime;
exports.replaceSubagentRunAfterSteer = replaceSubagentRunAfterSteer;
let replaceSubagentRunAfterSteerImpl = null;
function configureSubagentRegistrySteerRuntime(params) {
    replaceSubagentRunAfterSteerImpl = params.replaceSubagentRunAfterSteer;
}
function replaceSubagentRunAfterSteer(params) {
    return replaceSubagentRunAfterSteerImpl?.(params) ?? false;
}
