"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.AcpSessionManager = void 0;
exports.getAcpSessionManager = getAcpSessionManager;
const manager_core_js_1 = require("./manager.core.js");
var manager_core_js_2 = require("./manager.core.js");
Object.defineProperty(exports, "AcpSessionManager", { enumerable: true, get: function () { return manager_core_js_2.AcpSessionManager; } });
let ACP_SESSION_MANAGER_SINGLETON = null;
function getAcpSessionManager() {
    if (!ACP_SESSION_MANAGER_SINGLETON) {
        ACP_SESSION_MANAGER_SINGLETON = new manager_core_js_1.AcpSessionManager();
    }
    return ACP_SESSION_MANAGER_SINGLETON;
}
exports.__testing = {
    resetAcpSessionManagerForTests() {
        ACP_SESSION_MANAGER_SINGLETON = null;
    },
    setAcpSessionManagerForTests(manager) {
        ACP_SESSION_MANAGER_SINGLETON = manager;
    },
};
