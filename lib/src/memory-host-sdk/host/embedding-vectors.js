"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeAndNormalizeEmbedding = sanitizeAndNormalizeEmbedding;
function sanitizeAndNormalizeEmbedding(vec) {
    const sanitized = vec.map((value) => (Number.isFinite(value) ? value : 0));
    const magnitude = Math.sqrt(sanitized.reduce((sum, value) => sum + value * value, 0));
    if (magnitude < 1e-10) {
        return sanitized;
    }
    return sanitized.map((value) => value / magnitude);
}
