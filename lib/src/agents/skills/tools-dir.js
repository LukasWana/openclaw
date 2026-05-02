"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSkillToolsRootDir = resolveSkillToolsRootDir;
const node_path_1 = __importDefault(require("node:path"));
const install_safe_path_js_1 = require("../../infra/install-safe-path.js");
const utils_js_1 = require("../../utils.js");
const frontmatter_js_1 = require("./frontmatter.js");
function resolveSkillToolsRootDir(entry) {
    const key = (0, frontmatter_js_1.resolveSkillKey)(entry.skill, entry);
    const safeKey = (0, install_safe_path_js_1.safePathSegmentHashed)(key);
    return node_path_1.default.join((0, utils_js_1.resolveConfigDir)(), "tools", safeKey);
}
