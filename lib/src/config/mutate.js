"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigMutationConflictError = void 0;
exports.replaceConfigFile = replaceConfigFile;
exports.mutateConfigFile = mutateConfigFile;
const io_js_1 = require("./io.js");
class ConfigMutationConflictError extends Error {
    constructor(message, params) {
        super(message);
        this.name = "ConfigMutationConflictError";
        this.currentHash = params.currentHash;
    }
}
exports.ConfigMutationConflictError = ConfigMutationConflictError;
function assertBaseHashMatches(snapshot, expectedHash) {
    const currentHash = (0, io_js_1.resolveConfigSnapshotHash)(snapshot) ?? null;
    if (expectedHash !== undefined && expectedHash !== currentHash) {
        throw new ConfigMutationConflictError("config changed since last load", {
            currentHash,
        });
    }
    return currentHash;
}
async function replaceConfigFile(params) {
    const prepared = params.snapshot && params.writeOptions
        ? { snapshot: params.snapshot, writeOptions: params.writeOptions }
        : await (0, io_js_1.readConfigFileSnapshotForWrite)();
    const { snapshot, writeOptions } = prepared;
    const previousHash = assertBaseHashMatches(snapshot, params.baseHash);
    await (0, io_js_1.writeConfigFile)(params.nextConfig, {
        baseSnapshot: snapshot,
        ...writeOptions,
        ...params.writeOptions,
    });
    return {
        path: snapshot.path,
        previousHash,
        snapshot,
        nextConfig: params.nextConfig,
    };
}
async function mutateConfigFile(params) {
    const { snapshot, writeOptions } = await (0, io_js_1.readConfigFileSnapshotForWrite)();
    const previousHash = assertBaseHashMatches(snapshot, params.baseHash);
    const baseConfig = params.base === "runtime" ? snapshot.runtimeConfig : snapshot.sourceConfig;
    const draft = structuredClone(baseConfig);
    const result = (await params.mutate(draft, { snapshot, previousHash }));
    await (0, io_js_1.writeConfigFile)(draft, {
        ...writeOptions,
        ...params.writeOptions,
    });
    return {
        path: snapshot.path,
        previousHash,
        snapshot,
        nextConfig: draft,
        result,
    };
}
