"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readSessionStoreReadOnly = readSessionStoreReadOnly;
const node_fs_1 = __importDefault(require("node:fs"));
const zod_1 = require("zod");
const zod_parse_js_1 = require("../../utils/zod-parse.js");
const SessionStoreSchema = zod_1.z.record(zod_1.z.string(), zod_1.z.unknown());
function readSessionStoreReadOnly(storePath) {
    try {
        const raw = node_fs_1.default.readFileSync(storePath, "utf-8");
        if (!raw.trim()) {
            return {};
        }
        return (0, zod_parse_js_1.safeParseJsonWithSchema)(SessionStoreSchema, raw) ?? {};
    }
    catch {
        return {};
    }
}
