"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findRoutedCommand = findRoutedCommand;
const route_specs_js_1 = require("./route-specs.js");
function findRoutedCommand(path) {
    for (const route of route_specs_js_1.routedCommands) {
        if (route.match(path)) {
            return route;
        }
    }
    return null;
}
