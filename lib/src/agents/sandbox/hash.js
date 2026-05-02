"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashTextSha256 = hashTextSha256;
const node_crypto_1 = __importDefault(require("node:crypto"));
function hashTextSha256(value) {
    return node_crypto_1.default.createHash("sha256").update(value).digest("hex");
}
