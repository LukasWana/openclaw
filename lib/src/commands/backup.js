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
exports.backupCreateCommand = backupCreateCommand;
const backup_create_js_1 = require("../infra/backup-create.js");
const runtime_js_1 = require("../runtime.js");
let backupVerifyRuntimePromise;
function loadBackupVerifyRuntime() {
    backupVerifyRuntimePromise ?? (backupVerifyRuntimePromise = Promise.resolve().then(() => __importStar(require("./backup-verify.js"))));
    return backupVerifyRuntimePromise;
}
async function backupCreateCommand(runtime, opts = {}) {
    const result = await (0, backup_create_js_1.createBackupArchive)(opts);
    if (opts.verify && !opts.dryRun) {
        const { backupVerifyCommand } = await loadBackupVerifyRuntime();
        await backupVerifyCommand({
            ...runtime,
            log: () => { },
        }, { archive: result.archivePath, json: false });
        result.verified = true;
    }
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, result);
    }
    else {
        runtime.log((0, backup_create_js_1.formatBackupCreateSummary)(result).join("\n"));
    }
    return result;
}
