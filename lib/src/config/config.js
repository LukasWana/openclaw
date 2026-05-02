"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateConfigObjectWithPlugins = exports.validateConfigObjectRawWithPlugins = exports.validateConfigObjectRaw = exports.validateConfigObject = exports.replaceConfigFile = exports.mutateConfigFile = exports.ConfigMutationConflictError = exports.writeConfigFile = exports.setRuntimeConfigSnapshot = exports.setRuntimeConfigSnapshotRefreshHandler = exports.resolveConfigSnapshotHash = exports.resetConfigRuntimeState = exports.readSourceConfigSnapshotForWrite = exports.readSourceConfigSnapshot = exports.readConfigFileSnapshotForWrite = exports.readConfigFileSnapshot = exports.parseConfigJson5 = exports.readSourceConfigBestEffort = exports.readBestEffortConfig = exports.loadConfig = exports.projectConfigOntoRuntimeSourceSnapshot = exports.getRuntimeConfigSourceSnapshot = exports.getRuntimeConfigSnapshot = exports.getRuntimeConfig = exports.createConfigIO = exports.registerConfigWriteListener = exports.clearRuntimeConfigSnapshot = exports.ConfigRuntimeRefreshError = exports.clearConfigCache = void 0;
var io_js_1 = require("./io.js");
Object.defineProperty(exports, "clearConfigCache", { enumerable: true, get: function () { return io_js_1.clearConfigCache; } });
Object.defineProperty(exports, "ConfigRuntimeRefreshError", { enumerable: true, get: function () { return io_js_1.ConfigRuntimeRefreshError; } });
Object.defineProperty(exports, "clearRuntimeConfigSnapshot", { enumerable: true, get: function () { return io_js_1.clearRuntimeConfigSnapshot; } });
Object.defineProperty(exports, "registerConfigWriteListener", { enumerable: true, get: function () { return io_js_1.registerConfigWriteListener; } });
Object.defineProperty(exports, "createConfigIO", { enumerable: true, get: function () { return io_js_1.createConfigIO; } });
Object.defineProperty(exports, "getRuntimeConfig", { enumerable: true, get: function () { return io_js_1.getRuntimeConfig; } });
Object.defineProperty(exports, "getRuntimeConfigSnapshot", { enumerable: true, get: function () { return io_js_1.getRuntimeConfigSnapshot; } });
Object.defineProperty(exports, "getRuntimeConfigSourceSnapshot", { enumerable: true, get: function () { return io_js_1.getRuntimeConfigSourceSnapshot; } });
Object.defineProperty(exports, "projectConfigOntoRuntimeSourceSnapshot", { enumerable: true, get: function () { return io_js_1.projectConfigOntoRuntimeSourceSnapshot; } });
Object.defineProperty(exports, "loadConfig", { enumerable: true, get: function () { return io_js_1.loadConfig; } });
Object.defineProperty(exports, "readBestEffortConfig", { enumerable: true, get: function () { return io_js_1.readBestEffortConfig; } });
Object.defineProperty(exports, "readSourceConfigBestEffort", { enumerable: true, get: function () { return io_js_1.readSourceConfigBestEffort; } });
Object.defineProperty(exports, "parseConfigJson5", { enumerable: true, get: function () { return io_js_1.parseConfigJson5; } });
Object.defineProperty(exports, "readConfigFileSnapshot", { enumerable: true, get: function () { return io_js_1.readConfigFileSnapshot; } });
Object.defineProperty(exports, "readConfigFileSnapshotForWrite", { enumerable: true, get: function () { return io_js_1.readConfigFileSnapshotForWrite; } });
Object.defineProperty(exports, "readSourceConfigSnapshot", { enumerable: true, get: function () { return io_js_1.readSourceConfigSnapshot; } });
Object.defineProperty(exports, "readSourceConfigSnapshotForWrite", { enumerable: true, get: function () { return io_js_1.readSourceConfigSnapshotForWrite; } });
Object.defineProperty(exports, "resetConfigRuntimeState", { enumerable: true, get: function () { return io_js_1.resetConfigRuntimeState; } });
Object.defineProperty(exports, "resolveConfigSnapshotHash", { enumerable: true, get: function () { return io_js_1.resolveConfigSnapshotHash; } });
Object.defineProperty(exports, "setRuntimeConfigSnapshotRefreshHandler", { enumerable: true, get: function () { return io_js_1.setRuntimeConfigSnapshotRefreshHandler; } });
Object.defineProperty(exports, "setRuntimeConfigSnapshot", { enumerable: true, get: function () { return io_js_1.setRuntimeConfigSnapshot; } });
Object.defineProperty(exports, "writeConfigFile", { enumerable: true, get: function () { return io_js_1.writeConfigFile; } });
var mutate_js_1 = require("./mutate.js");
Object.defineProperty(exports, "ConfigMutationConflictError", { enumerable: true, get: function () { return mutate_js_1.ConfigMutationConflictError; } });
Object.defineProperty(exports, "mutateConfigFile", { enumerable: true, get: function () { return mutate_js_1.mutateConfigFile; } });
Object.defineProperty(exports, "replaceConfigFile", { enumerable: true, get: function () { return mutate_js_1.replaceConfigFile; } });
__exportStar(require("./paths.js"), exports);
__exportStar(require("./runtime-overrides.js"), exports);
__exportStar(require("./types.js"), exports);
var validation_js_1 = require("./validation.js");
Object.defineProperty(exports, "validateConfigObject", { enumerable: true, get: function () { return validation_js_1.validateConfigObject; } });
Object.defineProperty(exports, "validateConfigObjectRaw", { enumerable: true, get: function () { return validation_js_1.validateConfigObjectRaw; } });
Object.defineProperty(exports, "validateConfigObjectRawWithPlugins", { enumerable: true, get: function () { return validation_js_1.validateConfigObjectRawWithPlugins; } });
Object.defineProperty(exports, "validateConfigObjectWithPlugins", { enumerable: true, get: function () { return validation_js_1.validateConfigObjectWithPlugins; } });
