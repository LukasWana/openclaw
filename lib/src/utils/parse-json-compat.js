"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseJsonWithJson5Fallback = parseJsonWithJson5Fallback;
const json5_1 = __importDefault(require("json5"));
function parseJsonWithJson5Fallback(raw) {
    try {
        return JSON.parse(raw);
    }
    catch {
        return json5_1.default.parse(raw);
    }
}
