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
exports.truncateCloseReason = void 0;
exports.startGatewayServer = startGatewayServer;
exports.__resetModelCatalogCacheForTest = __resetModelCatalogCacheForTest;
var close_reason_js_1 = require("./server/close-reason.js");
Object.defineProperty(exports, "truncateCloseReason", { enumerable: true, get: function () { return close_reason_js_1.truncateCloseReason; } });
async function loadServerImpl() {
    return await Promise.resolve().then(() => __importStar(require("./server.impl.js")));
}
async function startGatewayServer(...args) {
    const mod = await loadServerImpl();
    return await mod.startGatewayServer(...args);
}
async function __resetModelCatalogCacheForTest() {
    const mod = await loadServerImpl();
    mod.__resetModelCatalogCacheForTest();
}
