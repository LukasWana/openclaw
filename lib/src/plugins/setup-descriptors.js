"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listSetupProviderIds = listSetupProviderIds;
exports.listSetupCliBackendIds = listSetupCliBackendIds;
function listSetupProviderIds(record) {
    return record.setup?.providers?.map((entry) => entry.id) ?? record.providers;
}
function listSetupCliBackendIds(record) {
    return record.setup?.cliBackends ?? record.cliBackends;
}
