"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.supportsModelTools = supportsModelTools;
function supportsModelTools(model) {
    const compat = model.compat && typeof model.compat === "object"
        ? model.compat
        : undefined;
    return compat?.supportsTools !== false;
}
