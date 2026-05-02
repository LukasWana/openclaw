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
exports.resolveMoonshotThinkingType = resolveMoonshotThinkingType;
exports.createMoonshotThinkingWrapper = createMoonshotThinkingWrapper;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const stream_payload_utils_js_1 = require("./stream-payload-utils.js");
let piAiRuntimePromise;
async function loadDefaultStreamFn() {
    piAiRuntimePromise ?? (piAiRuntimePromise = Promise.resolve().then(() => __importStar(require("@mariozechner/pi-ai"))));
    const runtime = await piAiRuntimePromise;
    return runtime.streamSimple;
}
function normalizeMoonshotThinkingType(value) {
    if (typeof value === "boolean") {
        return value ? "enabled" : "disabled";
    }
    if (typeof value === "string") {
        const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
        if (!normalized) {
            return undefined;
        }
        if (["enabled", "enable", "on", "true"].includes(normalized)) {
            return "enabled";
        }
        if (["disabled", "disable", "off", "false"].includes(normalized)) {
            return "disabled";
        }
        return undefined;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
        return normalizeMoonshotThinkingType(value.type);
    }
    return undefined;
}
function isMoonshotToolChoiceCompatible(toolChoice) {
    if (toolChoice == null || toolChoice === "auto" || toolChoice === "none") {
        return true;
    }
    if (typeof toolChoice === "object" && !Array.isArray(toolChoice)) {
        const typeValue = toolChoice.type;
        return typeValue === "auto" || typeValue === "none";
    }
    return false;
}
function isPinnedToolChoice(toolChoice) {
    if (!toolChoice || typeof toolChoice !== "object" || Array.isArray(toolChoice)) {
        return false;
    }
    const typeValue = toolChoice.type;
    return typeValue === "tool" || typeValue === "function";
}
function resolveMoonshotThinkingType(params) {
    const configured = normalizeMoonshotThinkingType(params.configuredThinking);
    if (configured) {
        return configured;
    }
    if (!params.thinkingLevel) {
        return undefined;
    }
    return params.thinkingLevel === "off" ? "disabled" : "enabled";
}
function createMoonshotThinkingWrapper(baseStreamFn, thinkingType) {
    return async (model, context, options) => {
        const underlying = baseStreamFn ?? (await loadDefaultStreamFn());
        return (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, options, (payloadObj) => {
            let effectiveThinkingType = normalizeMoonshotThinkingType(payloadObj.thinking);
            if (thinkingType) {
                payloadObj.thinking = { type: thinkingType };
                effectiveThinkingType = thinkingType;
            }
            if (effectiveThinkingType === "enabled" &&
                !isMoonshotToolChoiceCompatible(payloadObj.tool_choice)) {
                if (payloadObj.tool_choice === "required") {
                    payloadObj.tool_choice = "auto";
                }
                else if (isPinnedToolChoice(payloadObj.tool_choice)) {
                    payloadObj.thinking = { type: "disabled" };
                }
            }
        });
    };
}
