"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCliArgvInvocation = resolveCliArgvInvocation;
const argv_js_1 = require("./argv.js");
function resolveCliArgvInvocation(argv) {
    return {
        argv,
        commandPath: (0, argv_js_1.getCommandPathWithRootOptions)(argv, 2),
        primary: (0, argv_js_1.getPrimaryCommand)(argv),
        hasHelpOrVersion: (0, argv_js_1.hasHelpOrVersion)(argv),
        isRootHelpInvocation: (0, argv_js_1.isRootHelpInvocation)(argv),
    };
}
