"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emitNodeRuntimeWarning = emitNodeRuntimeWarning;
const runtime_paths_js_1 = require("../daemon/runtime-paths.js");
async function emitNodeRuntimeWarning(params) {
    if (params.runtime !== "node") {
        return;
    }
    const systemNode = await (0, runtime_paths_js_1.resolveSystemNodeInfo)({ env: params.env });
    const warning = (0, runtime_paths_js_1.renderSystemNodeWarning)(systemNode, params.nodeProgram);
    if (warning) {
        params.warn?.(warning, params.title);
    }
}
