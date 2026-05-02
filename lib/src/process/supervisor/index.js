"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createProcessSupervisor = void 0;
exports.getProcessSupervisor = getProcessSupervisor;
const supervisor_js_1 = require("./supervisor.js");
let singleton = null;
function getProcessSupervisor() {
    if (singleton) {
        return singleton;
    }
    singleton = (0, supervisor_js_1.createProcessSupervisor)();
    return singleton;
}
var supervisor_js_2 = require("./supervisor.js");
Object.defineProperty(exports, "createProcessSupervisor", { enumerable: true, get: function () { return supervisor_js_2.createProcessSupervisor; } });
