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
exports.loadSqliteVecExtension = loadSqliteVecExtension;
const errors_js_1 = require("../../infra/errors.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
async function loadSqliteVecExtension(params) {
    try {
        const sqliteVec = await Promise.resolve().then(() => __importStar(require("sqlite-vec")));
        const resolvedPath = (0, string_coerce_js_1.normalizeOptionalString)(params.extensionPath);
        const extensionPath = resolvedPath ?? sqliteVec.getLoadablePath();
        params.db.enableLoadExtension(true);
        if (resolvedPath) {
            params.db.loadExtension(extensionPath);
        }
        else {
            sqliteVec.load(params.db);
        }
        return { ok: true, extensionPath };
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return { ok: false, error: message };
    }
}
