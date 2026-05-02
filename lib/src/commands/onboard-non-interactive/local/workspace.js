"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveNonInteractiveWorkspaceDir = resolveNonInteractiveWorkspaceDir;
const utils_js_1 = require("../../../utils.js");
function resolveNonInteractiveWorkspaceDir(params) {
    const raw = (params.opts.workspace ??
        params.baseConfig.agents?.defaults?.workspace ??
        params.defaultWorkspaceDir).trim();
    return (0, utils_js_1.resolveUserPath)(raw);
}
