"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasExplicitOptions = hasExplicitOptions;
exports.inheritOptionFromParent = inheritOptionFromParent;
function hasExplicitOptions(command, names) {
    if (typeof command.getOptionValueSource !== "function") {
        return false;
    }
    return names.some((name) => command.getOptionValueSource(name) === "cli");
}
function getOptionSource(command, name) {
    if (typeof command.getOptionValueSource !== "function") {
        return undefined;
    }
    return command.getOptionValueSource(name);
}
// Defensive guardrail: allow expected parent/grandparent inheritance without unbounded deep traversal.
const MAX_INHERIT_DEPTH = 2;
function inheritOptionFromParent(command, name) {
    if (!command) {
        return undefined;
    }
    const childSource = getOptionSource(command, name);
    if (childSource && childSource !== "default") {
        return undefined;
    }
    let depth = 0;
    let ancestor = command.parent;
    while (ancestor && depth < MAX_INHERIT_DEPTH) {
        const source = getOptionSource(ancestor, name);
        if (source && source !== "default") {
            return ancestor.opts()[name];
        }
        depth += 1;
        ancestor = ancestor.parent;
    }
    return undefined;
}
