"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.randomToken = randomToken;
const node_crypto_1 = __importDefault(require("node:crypto"));
function randomToken() {
    return node_crypto_1.default.randomBytes(24).toString("hex");
}
