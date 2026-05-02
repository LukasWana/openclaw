"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTaskFlowRegistryStore = getTaskFlowRegistryStore;
exports.getTaskFlowRegistryObservers = getTaskFlowRegistryObservers;
exports.configureTaskFlowRegistryRuntime = configureTaskFlowRegistryRuntime;
exports.resetTaskFlowRegistryRuntimeForTests = resetTaskFlowRegistryRuntimeForTests;
const task_flow_registry_store_sqlite_js_1 = require("./task-flow-registry.store.sqlite.js");
const defaultFlowRegistryStore = {
    loadSnapshot: task_flow_registry_store_sqlite_js_1.loadTaskFlowRegistryStateFromSqlite,
    saveSnapshot: task_flow_registry_store_sqlite_js_1.saveTaskFlowRegistryStateToSqlite,
    upsertFlow: task_flow_registry_store_sqlite_js_1.upsertTaskFlowRegistryRecordToSqlite,
    deleteFlow: task_flow_registry_store_sqlite_js_1.deleteTaskFlowRegistryRecordFromSqlite,
    close: task_flow_registry_store_sqlite_js_1.closeTaskFlowRegistrySqliteStore,
};
let configuredFlowRegistryStore = defaultFlowRegistryStore;
let configuredFlowRegistryObservers = null;
function getTaskFlowRegistryStore() {
    return configuredFlowRegistryStore;
}
function getTaskFlowRegistryObservers() {
    return configuredFlowRegistryObservers;
}
function configureTaskFlowRegistryRuntime(params) {
    if (params.store) {
        configuredFlowRegistryStore = params.store;
    }
    if ("observers" in params) {
        configuredFlowRegistryObservers = params.observers ?? null;
    }
}
function resetTaskFlowRegistryRuntimeForTests() {
    configuredFlowRegistryStore.close?.();
    configuredFlowRegistryStore = defaultFlowRegistryStore;
    configuredFlowRegistryObservers = null;
}
