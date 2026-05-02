"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTaskRegistryStore = getTaskRegistryStore;
exports.getTaskRegistryObservers = getTaskRegistryObservers;
exports.configureTaskRegistryRuntime = configureTaskRegistryRuntime;
exports.resetTaskRegistryRuntimeForTests = resetTaskRegistryRuntimeForTests;
const task_registry_store_sqlite_js_1 = require("./task-registry.store.sqlite.js");
const defaultTaskRegistryStore = {
    loadSnapshot: task_registry_store_sqlite_js_1.loadTaskRegistryStateFromSqlite,
    saveSnapshot: task_registry_store_sqlite_js_1.saveTaskRegistryStateToSqlite,
    upsertTaskWithDeliveryState: task_registry_store_sqlite_js_1.upsertTaskWithDeliveryStateToSqlite,
    upsertTask: task_registry_store_sqlite_js_1.upsertTaskRegistryRecordToSqlite,
    deleteTaskWithDeliveryState: task_registry_store_sqlite_js_1.deleteTaskAndDeliveryStateFromSqlite,
    deleteTask: task_registry_store_sqlite_js_1.deleteTaskRegistryRecordFromSqlite,
    upsertDeliveryState: task_registry_store_sqlite_js_1.upsertTaskDeliveryStateToSqlite,
    deleteDeliveryState: task_registry_store_sqlite_js_1.deleteTaskDeliveryStateFromSqlite,
    close: task_registry_store_sqlite_js_1.closeTaskRegistrySqliteStore,
};
let configuredTaskRegistryStore = defaultTaskRegistryStore;
let configuredTaskRegistryObservers = null;
function getTaskRegistryStore() {
    return configuredTaskRegistryStore;
}
function getTaskRegistryObservers() {
    return configuredTaskRegistryObservers;
}
function configureTaskRegistryRuntime(params) {
    if (params.store) {
        configuredTaskRegistryStore = params.store;
    }
    if ("observers" in params) {
        configuredTaskRegistryObservers = params.observers ?? null;
    }
}
function resetTaskRegistryRuntimeForTests() {
    configuredTaskRegistryStore.close?.();
    configuredTaskRegistryStore = defaultTaskRegistryStore;
    configuredTaskRegistryObservers = null;
}
