"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.openClawRootFs = exports.openClawRootFsSync = void 0;
var node_fs_1 = require("node:fs");
Object.defineProperty(exports, "openClawRootFsSync", { enumerable: true, get: function () { return __importDefault(node_fs_1).default; } });
var promises_1 = require("node:fs/promises");
Object.defineProperty(exports, "openClawRootFs", { enumerable: true, get: function () { return __importDefault(promises_1).default; } });
