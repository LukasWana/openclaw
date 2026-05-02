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
exports.resolveFileModuleUrl = resolveFileModuleUrl;
exports.importFileModule = importFileModule;
exports.resolveFunctionModuleExport = resolveFunctionModuleExport;
const node_url_1 = require("node:url");
function resolveFileModuleUrl(params) {
    const url = (0, node_url_1.pathToFileURL)(params.modulePath).href;
    if (!params.cacheBust) {
        return url;
    }
    const ts = params.nowMs ?? Date.now();
    return `${url}?t=${ts}`;
}
async function importFileModule(params) {
    const specifier = resolveFileModuleUrl(params);
    return (await Promise.resolve(`${specifier}`).then(s => __importStar(require(s))));
}
function resolveFunctionModuleExport(params) {
    const explicitExport = params.exportName?.trim();
    if (explicitExport) {
        const candidate = params.mod[explicitExport];
        return typeof candidate === "function" ? candidate : undefined;
    }
    const fallbacks = params.fallbackExportNames ?? ["default"];
    for (const exportName of fallbacks) {
        const candidate = params.mod[exportName];
        if (typeof candidate === "function") {
            return candidate;
        }
    }
    return undefined;
}
