"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.realpathSync = exports.statSync = exports.readFileSync = exports.existsSync = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
exports.existsSync = node_fs_1.default.existsSync.bind(node_fs_1.default);
exports.readFileSync = node_fs_1.default.readFileSync.bind(node_fs_1.default);
exports.statSync = node_fs_1.default.statSync.bind(node_fs_1.default);
exports.realpathSync = node_fs_1.default.realpathSync.bind(node_fs_1.default);
