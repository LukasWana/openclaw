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
exports.probeGatewayStatus = probeGatewayStatus;
const errors_js_1 = require("../../infra/errors.js");
const progress_js_1 = require("../progress.js");
function resolveProbeFailureMessage(result) {
    const closeHint = result.close
        ? `gateway closed (${result.close.code}): ${result.close.reason}`
        : null;
    if (closeHint && (!result.error || result.error === "timeout")) {
        return closeHint;
    }
    return result.error ?? closeHint ?? "gateway probe failed";
}
async function probeGatewayStatus(opts) {
    try {
        const result = await (0, progress_js_1.withProgress)({
            label: "Checking gateway status...",
            indeterminate: true,
            enabled: opts.json !== true,
        }, async () => {
            if (opts.requireRpc) {
                const { callGateway } = await Promise.resolve().then(() => __importStar(require("../../gateway/call.js")));
                await callGateway({
                    url: opts.url,
                    token: opts.token,
                    password: opts.password,
                    tlsFingerprint: opts.tlsFingerprint,
                    method: "status",
                    timeoutMs: opts.timeoutMs,
                    ...(opts.configPath ? { configPath: opts.configPath } : {}),
                });
                return { ok: true };
            }
            const { probeGateway } = await Promise.resolve().then(() => __importStar(require("../../gateway/probe.js")));
            return await probeGateway({
                url: opts.url,
                auth: {
                    token: opts.token,
                    password: opts.password,
                },
                tlsFingerprint: opts.tlsFingerprint,
                timeoutMs: opts.timeoutMs,
                includeDetails: false,
            });
        });
        if (result.ok) {
            return { ok: true };
        }
        return {
            ok: false,
            error: resolveProbeFailureMessage(result),
        };
    }
    catch (err) {
        return {
            ok: false,
            error: (0, errors_js_1.formatErrorMessage)(err),
        };
    }
}
