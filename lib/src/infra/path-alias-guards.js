"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PATH_ALIAS_POLICIES = void 0;
exports.assertNoPathAliasEscape = assertNoPathAliasEscape;
const boundary_path_js_1 = require("./boundary-path.js");
const hardlink_guards_js_1 = require("./hardlink-guards.js");
exports.PATH_ALIAS_POLICIES = boundary_path_js_1.BOUNDARY_PATH_ALIAS_POLICIES;
async function assertNoPathAliasEscape(params) {
    const resolved = await (0, boundary_path_js_1.resolveBoundaryPath)({
        absolutePath: params.absolutePath,
        rootPath: params.rootPath,
        boundaryLabel: params.boundaryLabel,
        policy: params.policy,
    });
    const allowFinalSymlink = params.policy?.allowFinalSymlinkForUnlink === true;
    if (allowFinalSymlink && resolved.kind === "symlink") {
        return;
    }
    await (0, hardlink_guards_js_1.assertNoHardlinkedFinalPath)({
        filePath: resolved.absolutePath,
        root: resolved.rootPath,
        boundaryLabel: params.boundaryLabel,
        allowFinalHardlinkForUnlink: params.policy?.allowFinalHardlinkForUnlink,
    });
}
