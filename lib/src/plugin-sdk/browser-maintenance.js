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
exports.closeTrackedBrowserTabsForSessions = closeTrackedBrowserTabsForSessions;
exports.movePathToTrash = movePathToTrash;
const facade_loader_js_1 = require("./facade-loader.js");
let cachedBrowserMaintenanceSurface;
function hasRequestedSessionKeys(sessionKeys) {
    return sessionKeys.some((key) => Boolean(key?.trim()));
}
function loadBrowserMaintenanceSurface() {
    cachedBrowserMaintenanceSurface ?? (cachedBrowserMaintenanceSurface = (0, facade_loader_js_1.loadBundledPluginPublicSurfaceModuleSync)({
        dirName: "browser",
        artifactBasename: "browser-maintenance.js",
    }));
    return cachedBrowserMaintenanceSurface;
}
async function closeTrackedBrowserTabsForSessions(params) {
    if (!hasRequestedSessionKeys(params.sessionKeys)) {
        return 0;
    }
    let surface;
    try {
        surface = loadBrowserMaintenanceSurface();
    }
    catch (error) {
        params.onWarn?.(`browser cleanup unavailable: ${String(error)}`);
        return 0;
    }
    return await surface.closeTrackedBrowserTabsForSessions(params);
}
async function movePathToTrash(targetPath) {
    const [{ default: fs }, { default: os }, { default: path }, { generateSecureToken }, { runExec },] = await Promise.all([
        Promise.resolve().then(() => __importStar(require("node:fs"))),
        Promise.resolve().then(() => __importStar(require("node:os"))),
        Promise.resolve().then(() => __importStar(require("node:path"))),
        Promise.resolve().then(() => __importStar(require("../infra/secure-random.js"))),
        Promise.resolve().then(() => __importStar(require("../process/exec.js"))),
    ]);
    try {
        await runExec("trash", [targetPath], { timeoutMs: 10000 });
        return targetPath;
    }
    catch {
        const trashDir = path.join(os.homedir(), ".Trash");
        fs.mkdirSync(trashDir, { recursive: true });
        const base = path.basename(targetPath);
        let dest = path.join(trashDir, `${base}-${Date.now()}`);
        if (fs.existsSync(dest)) {
            dest = path.join(trashDir, `${base}-${Date.now()}-${generateSecureToken(6)}`);
        }
        fs.renameSync(targetPath, dest);
        return dest;
    }
}
