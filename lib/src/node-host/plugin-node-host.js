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
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureNodeHostPluginRegistry = ensureNodeHostPluginRegistry;
exports.listRegisteredNodeHostCapsAndCommands = listRegisteredNodeHostCapsAndCommands;
exports.invokeRegisteredNodeHostCommand = invokeRegisteredNodeHostCommand;
const runtime_js_1 = require("../plugins/runtime.js");
let pluginRegistryLoaderModulePromise;
async function loadPluginRegistryLoaderModule() {
    pluginRegistryLoaderModulePromise ?? (pluginRegistryLoaderModulePromise = Promise.resolve().then(() => __importStar(require("../plugins/runtime/runtime-registry-loader.js"))));
    return await pluginRegistryLoaderModulePromise;
}
async function ensureNodeHostPluginRegistry(params) {
    (await loadPluginRegistryLoaderModule()).ensurePluginRegistryLoaded({
        scope: "all",
        config: params.config,
        activationSourceConfig: params.config,
        env: params.env,
    });
}
function listRegisteredNodeHostCapsAndCommands() {
    const registry = (0, runtime_js_1.getActivePluginRegistry)();
    const caps = new Set();
    const commands = new Set();
    for (const entry of registry?.nodeHostCommands ?? []) {
        if (entry.command.cap) {
            caps.add(entry.command.cap);
        }
        commands.add(entry.command.command);
    }
    return {
        caps: [...caps].toSorted((left, right) => left.localeCompare(right)),
        commands: [...commands].toSorted((left, right) => left.localeCompare(right)),
    };
}
async function invokeRegisteredNodeHostCommand(command, paramsJSON) {
    const registry = (0, runtime_js_1.getActivePluginRegistry)();
    const match = (registry?.nodeHostCommands ?? []).find((entry) => entry.command.command === command);
    if (!match) {
        return null;
    }
    return await match.command.handle(paramsJSON);
}
