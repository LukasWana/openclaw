"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listTasksForSessionKeyForStatus = listTasksForSessionKeyForStatus;
exports.listTasksForAgentIdForStatus = listTasksForAgentIdForStatus;
const task_registry_js_1 = require("./task-registry.js");
function listTasksForSessionKeyForStatus(sessionKey) {
    return (0, task_registry_js_1.listTasksForSessionKey)(sessionKey);
}
function listTasksForAgentIdForStatus(agentId) {
    return (0, task_registry_js_1.listTasksForAgentId)(agentId);
}
