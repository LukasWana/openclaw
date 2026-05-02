"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shortenText = void 0;
const shortenText = (value, maxLen) => {
    const chars = Array.from(value);
    if (chars.length <= maxLen) {
        return value;
    }
    return `${chars.slice(0, Math.max(0, maxLen - 1)).join("")}…`;
};
exports.shortenText = shortenText;
