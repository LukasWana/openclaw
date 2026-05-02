"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOsSummary = resolveOsSummary;
const node_child_process_1 = require("node:child_process");
const node_os_1 = __importDefault(require("node:os"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
function macosVersion() {
    const res = (0, node_child_process_1.spawnSync)("sw_vers", ["-productVersion"], { encoding: "utf-8" });
    const out = (0, string_coerce_js_1.normalizeOptionalString)(res.stdout) ?? "";
    return out || node_os_1.default.release();
}
function resolveOsSummary() {
    const platform = node_os_1.default.platform();
    const release = node_os_1.default.release();
    const arch = node_os_1.default.arch();
    const label = (() => {
        if (platform === "darwin") {
            return `macos ${macosVersion()} (${arch})`;
        }
        if (platform === "win32") {
            return `windows ${release} (${arch})`;
        }
        return `${platform} ${release} (${arch})`;
    })();
    return { platform, arch, release, label };
}
