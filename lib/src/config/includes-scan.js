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
exports.collectIncludePathsRecursive = collectIncludePathsRecursive;
const fs = __importStar(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const json5_1 = __importDefault(require("json5"));
const includes_js_1 = require("./includes.js");
function listDirectIncludes(parsed) {
    const out = [];
    const visit = (value) => {
        if (!value) {
            return;
        }
        if (Array.isArray(value)) {
            for (const item of value) {
                visit(item);
            }
            return;
        }
        if (typeof value !== "object") {
            return;
        }
        const rec = value;
        const includeVal = rec[includes_js_1.INCLUDE_KEY];
        if (typeof includeVal === "string") {
            out.push(includeVal);
        }
        else if (Array.isArray(includeVal)) {
            for (const item of includeVal) {
                if (typeof item === "string") {
                    out.push(item);
                }
            }
        }
        for (const v of Object.values(rec)) {
            visit(v);
        }
    };
    visit(parsed);
    return out;
}
function resolveIncludePath(baseConfigPath, includePath) {
    return node_path_1.default.normalize(node_path_1.default.isAbsolute(includePath)
        ? includePath
        : node_path_1.default.resolve(node_path_1.default.dirname(baseConfigPath), includePath));
}
async function collectIncludePathsRecursive(params) {
    const visited = new Set();
    const result = [];
    const walk = async (basePath, parsed, depth) => {
        if (depth > includes_js_1.MAX_INCLUDE_DEPTH) {
            return;
        }
        for (const raw of listDirectIncludes(parsed)) {
            const resolved = resolveIncludePath(basePath, raw);
            if (visited.has(resolved)) {
                continue;
            }
            visited.add(resolved);
            result.push(resolved);
            const rawText = await fs.readFile(resolved, "utf-8").catch(() => null);
            if (!rawText) {
                continue;
            }
            const nestedParsed = (() => {
                try {
                    return json5_1.default.parse(rawText);
                }
                catch {
                    return null;
                }
            })();
            if (nestedParsed) {
                await walk(resolved, nestedParsed, depth + 1);
            }
        }
    };
    await walk(params.configPath, params.parsed, 0);
    return result;
}
