"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.colorize = exports.isRich = exports.theme = void 0;
const chalk_1 = __importStar(require("chalk"));
const palette_js_1 = require("./palette.js");
const hasForceColor = typeof process.env.FORCE_COLOR === "string" &&
    process.env.FORCE_COLOR.trim().length > 0 &&
    process.env.FORCE_COLOR.trim() !== "0";
const baseChalk = process.env.NO_COLOR && !hasForceColor ? new chalk_1.Chalk({ level: 0 }) : chalk_1.default;
const hex = (value) => baseChalk.hex(value);
exports.theme = {
    accent: hex(palette_js_1.LOBSTER_PALETTE.accent),
    accentBright: hex(palette_js_1.LOBSTER_PALETTE.accentBright),
    accentDim: hex(palette_js_1.LOBSTER_PALETTE.accentDim),
    info: hex(palette_js_1.LOBSTER_PALETTE.info),
    success: hex(palette_js_1.LOBSTER_PALETTE.success),
    warn: hex(palette_js_1.LOBSTER_PALETTE.warn),
    error: hex(palette_js_1.LOBSTER_PALETTE.error),
    muted: hex(palette_js_1.LOBSTER_PALETTE.muted),
    heading: baseChalk.bold.hex(palette_js_1.LOBSTER_PALETTE.accent),
    command: hex(palette_js_1.LOBSTER_PALETTE.accentBright),
    option: hex(palette_js_1.LOBSTER_PALETTE.warn),
};
const isRich = () => baseChalk.level > 0;
exports.isRich = isRich;
const colorize = (rich, color, value) => rich ? color(value) : value;
exports.colorize = colorize;
