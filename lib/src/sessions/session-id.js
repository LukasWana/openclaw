"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SESSION_ID_RE = void 0;
exports.looksLikeSessionId = looksLikeSessionId;
exports.SESSION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function looksLikeSessionId(value) {
    return exports.SESSION_ID_RE.test(value.trim());
}
