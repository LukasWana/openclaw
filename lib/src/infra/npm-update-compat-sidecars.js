"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NPM_UPDATE_OMITTED_BUNDLED_PLUGIN_ROOTS = exports.NPM_UPDATE_COMPAT_SIDECAR_PATHS = exports.NPM_UPDATE_COMPAT_SIDECARS = void 0;
exports.NPM_UPDATE_COMPAT_SIDECARS = [
    {
        path: "dist/extensions/qa-channel/runtime-api.js",
        content: "// Compatibility stub for older OpenClaw updaters. The QA channel implementation is not packaged.\nexport {};\n",
    },
    {
        path: "dist/extensions/qa-lab/runtime-api.js",
        content: "// Compatibility stub for older OpenClaw updaters. The QA lab implementation is not packaged.\nexport {};\n",
    },
];
exports.NPM_UPDATE_COMPAT_SIDECAR_PATHS = new Set(exports.NPM_UPDATE_COMPAT_SIDECARS.map((entry) => entry.path));
exports.NPM_UPDATE_OMITTED_BUNDLED_PLUGIN_ROOTS = new Set([
    "dist/extensions/qa-lab",
    "dist/extensions/qa-matrix",
]);
