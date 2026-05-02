"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayControlUiRootState = resolveGatewayControlUiRootState;
const node_path_1 = __importDefault(require("node:path"));
const control_ui_assets_js_1 = require("../infra/control-ui-assets.js");
async function resolveGatewayControlUiRootState(params) {
    if (params.controlUiRootOverride) {
        const resolvedOverride = (0, control_ui_assets_js_1.resolveControlUiRootOverrideSync)(params.controlUiRootOverride);
        const resolvedOverridePath = node_path_1.default.resolve(params.controlUiRootOverride);
        if (!resolvedOverride) {
            params.log.warn(`gateway: controlUi.root not found at ${resolvedOverridePath}`);
        }
        return resolvedOverride
            ? { kind: "resolved", path: resolvedOverride }
            : { kind: "invalid", path: resolvedOverridePath };
    }
    if (!params.controlUiEnabled) {
        return undefined;
    }
    const resolveRoot = () => (0, control_ui_assets_js_1.resolveControlUiRootSync)({
        moduleUrl: import.meta.url,
        argv1: process.argv[1],
        cwd: process.cwd(),
    });
    let resolvedRoot = resolveRoot();
    if (!resolvedRoot) {
        const ensureResult = await (0, control_ui_assets_js_1.ensureControlUiAssetsBuilt)(params.gatewayRuntime);
        if (!ensureResult.ok && ensureResult.message) {
            params.log.warn(`gateway: ${ensureResult.message}`);
        }
        resolvedRoot = resolveRoot();
    }
    if (!resolvedRoot) {
        return { kind: "missing" };
    }
    return {
        kind: (0, control_ui_assets_js_1.isPackageProvenControlUiRootSync)(resolvedRoot, {
            moduleUrl: import.meta.url,
            argv1: process.argv[1],
            cwd: process.cwd(),
        })
            ? "bundled"
            : "resolved",
        path: resolvedRoot,
    };
}
