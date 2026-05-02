"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isReadHttpMethod = isReadHttpMethod;
exports.respondPlainText = respondPlainText;
exports.respondNotFound = respondNotFound;
function isReadHttpMethod(method) {
    return method === "GET" || method === "HEAD";
}
function respondPlainText(res, statusCode, body) {
    res.statusCode = statusCode;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end(body);
}
function respondNotFound(res) {
    respondPlainText(res, 404, "Not Found");
}
