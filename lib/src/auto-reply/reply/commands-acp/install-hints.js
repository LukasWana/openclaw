"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAcpInstallCommandHint = resolveAcpInstallCommandHint;
const node_fs_1 = require("node:fs");
const node_path_1 = __importDefault(require("node:path"));
const bundled_sources_js_1 = require("../../../plugins/bundled-sources.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
function resolveAcpInstallCommandHint(cfg) {
    const configured = (0, string_coerce_js_1.normalizeOptionalString)(cfg.acp?.runtime?.installCommand);
    if (configured) {
        return configured;
    }
    const workspaceDir = process.cwd();
    const backendId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(cfg.acp?.backend) ?? "acpx";
    if (backendId === "acpx") {
        const workspaceLocalPath = node_path_1.default.join(workspaceDir, "extensions", "acpx");
        if ((0, node_fs_1.existsSync)(workspaceLocalPath)) {
            return `openclaw plugins install ${workspaceLocalPath}`;
        }
        const bundledInstallHint = (0, bundled_sources_js_1.resolveBundledPluginInstallCommandHint)({
            pluginId: backendId,
            workspaceDir,
        });
        if (bundledInstallHint) {
            const localPath = bundledInstallHint.replace(/^openclaw plugins install /u, "");
            const resolvedLocalPath = node_path_1.default.resolve(localPath);
            const relativeToWorkspace = node_path_1.default.relative(workspaceDir, resolvedLocalPath);
            const belongsToWorkspace = relativeToWorkspace.length === 0 ||
                (!relativeToWorkspace.startsWith("..") && !node_path_1.default.isAbsolute(relativeToWorkspace));
            if (belongsToWorkspace && (0, node_fs_1.existsSync)(resolvedLocalPath)) {
                return bundledInstallHint;
            }
        }
        return "openclaw plugins install acpx";
    }
    return `Install and enable the plugin that provides ACP backend "${backendId}".`;
}
