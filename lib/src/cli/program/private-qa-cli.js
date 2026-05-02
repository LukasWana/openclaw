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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPrivateQaCliEnabled = isPrivateQaCliEnabled;
exports.loadPrivateQaCliModule = loadPrivateQaCliModule;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const openclaw_root_js_1 = require("../../infra/openclaw-root.js");
const PRIVATE_QA_DIST_RELATIVE_PATH = node_path_1.default.join("dist", "plugin-sdk", "qa-lab.js");
function isPrivateQaCliEnabled(env = process.env) {
    return env.OPENCLAW_ENABLE_PRIVATE_QA_CLI === "1";
}
function resolvePrivateQaSourceModuleSpecifier(params) {
    const env = params?.env ?? process.env;
    if (!isPrivateQaCliEnabled(env)) {
        return null;
    }
    const resolvePackageRootSync = params?.resolvePackageRootSync ?? openclaw_root_js_1.resolveOpenClawPackageRootSync;
    const packageRoot = resolvePackageRootSync({
        argv1: params?.argv1 ?? process.argv[1],
        cwd: params?.cwd ?? process.cwd(),
        moduleUrl: params?.moduleUrl ?? import.meta.url,
    });
    if (!packageRoot) {
        return null;
    }
    const existsSync = params?.existsSync ?? node_fs_1.default.existsSync;
    const sourceModulePath = node_path_1.default.join(packageRoot, PRIVATE_QA_DIST_RELATIVE_PATH);
    if (!existsSync(node_path_1.default.join(packageRoot, ".git")) ||
        !existsSync(node_path_1.default.join(packageRoot, "src")) ||
        !existsSync(sourceModulePath)) {
        return null;
    }
    return (0, node_url_1.pathToFileURL)(sourceModulePath).href;
}
async function dynamicImportPrivateQaCliModule(specifier) {
    return (await Promise.resolve(`${specifier}`).then(s => __importStar(require(s))));
}
function loadPrivateQaCliModule(params) {
    const specifier = resolvePrivateQaSourceModuleSpecifier(params);
    if (!specifier) {
        throw new Error("Private QA CLI is only available from an OpenClaw source checkout.");
    }
    return (params?.importModule ?? dynamicImportPrivateQaCliModule)(specifier);
}
