"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.noteChromeMcpBrowserReadiness = noteChromeMcpBrowserReadiness;
const facade_loader_js_1 = require("../plugin-sdk/facade-loader.js");
const note_js_1 = require("../terminal/note.js");
function loadBrowserDoctorSurface() {
    return (0, facade_loader_js_1.loadBundledPluginPublicSurfaceModuleSync)({
        dirName: "browser",
        artifactBasename: "browser-doctor.js",
    });
}
async function noteChromeMcpBrowserReadiness(cfg, deps) {
    try {
        await loadBrowserDoctorSurface().noteChromeMcpBrowserReadiness(cfg, deps);
    }
    catch (error) {
        const noteFn = deps?.noteFn ?? note_js_1.note;
        const message = error instanceof Error ? error.message : String(error);
        noteFn(`- Browser health check is unavailable: ${message}`, "Browser");
    }
}
