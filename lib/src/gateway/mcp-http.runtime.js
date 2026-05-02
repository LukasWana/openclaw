"use strict";
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var _McpLoopbackToolCache_entries;
Object.defineProperty(exports, "__esModule", { value: true });
exports.setActiveMcpLoopbackRuntime = exports.getActiveMcpLoopbackRuntime = exports.createMcpLoopbackServerConfig = exports.clearActiveMcpLoopbackRuntime = exports.McpLoopbackToolCache = void 0;
const mcp_http_loopback_runtime_js_1 = require("./mcp-http.loopback-runtime.js");
Object.defineProperty(exports, "clearActiveMcpLoopbackRuntime", { enumerable: true, get: function () { return mcp_http_loopback_runtime_js_1.clearActiveMcpLoopbackRuntime; } });
Object.defineProperty(exports, "createMcpLoopbackServerConfig", { enumerable: true, get: function () { return mcp_http_loopback_runtime_js_1.createMcpLoopbackServerConfig; } });
Object.defineProperty(exports, "getActiveMcpLoopbackRuntime", { enumerable: true, get: function () { return mcp_http_loopback_runtime_js_1.getActiveMcpLoopbackRuntime; } });
Object.defineProperty(exports, "setActiveMcpLoopbackRuntime", { enumerable: true, get: function () { return mcp_http_loopback_runtime_js_1.setActiveMcpLoopbackRuntime; } });
const mcp_http_schema_js_1 = require("./mcp-http.schema.js");
const tool_resolution_js_1 = require("./tool-resolution.js");
const TOOL_CACHE_TTL_MS = 30000;
const NATIVE_TOOL_EXCLUDE = new Set(["read", "write", "edit", "apply_patch", "exec", "process"]);
class McpLoopbackToolCache {
    constructor() {
        _McpLoopbackToolCache_entries.set(this, new Map());
    }
    resolve(params) {
        const cacheKey = [
            params.sessionKey,
            params.messageProvider ?? "",
            params.accountId ?? "",
            params.senderIsOwner === true ? "owner" : params.senderIsOwner === false ? "non-owner" : "",
        ].join("\u0000");
        const now = Date.now();
        const cached = __classPrivateFieldGet(this, _McpLoopbackToolCache_entries, "f").get(cacheKey);
        if (cached && cached.configRef === params.cfg && now - cached.time < TOOL_CACHE_TTL_MS) {
            return cached;
        }
        const next = (0, tool_resolution_js_1.resolveGatewayScopedTools)({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
            messageProvider: params.messageProvider,
            accountId: params.accountId,
            senderIsOwner: params.senderIsOwner,
            surface: "loopback",
            excludeToolNames: NATIVE_TOOL_EXCLUDE,
        });
        const nextEntry = {
            tools: next.tools,
            toolSchema: (0, mcp_http_schema_js_1.buildMcpToolSchema)(next.tools),
            configRef: params.cfg,
            time: now,
        };
        __classPrivateFieldGet(this, _McpLoopbackToolCache_entries, "f").set(cacheKey, nextEntry);
        for (const [key, entry] of __classPrivateFieldGet(this, _McpLoopbackToolCache_entries, "f")) {
            if (now - entry.time >= TOOL_CACHE_TTL_MS) {
                __classPrivateFieldGet(this, _McpLoopbackToolCache_entries, "f").delete(key);
            }
        }
        return nextEntry;
    }
}
exports.McpLoopbackToolCache = McpLoopbackToolCache;
_McpLoopbackToolCache_entries = new WeakMap();
