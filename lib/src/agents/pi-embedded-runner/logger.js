"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.log = void 0;
const subsystem_js_1 = require("../../logging/subsystem.js");
exports.log = (0, subsystem_js_1.createSubsystemLogger)("agent/embedded");
