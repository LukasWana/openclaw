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
exports.isStatefulTargetBuiltinDriverId = isStatefulTargetBuiltinDriverId;
exports.ensureStatefulTargetBuiltinsRegistered = ensureStatefulTargetBuiltinsRegistered;
exports.resetStatefulTargetBuiltinsForTesting = resetStatefulTargetBuiltinsForTesting;
const stateful_target_drivers_js_1 = require("./stateful-target-drivers.js");
let builtinsRegisteredPromise = null;
function isStatefulTargetBuiltinDriverId(id) {
    return id.trim() === "acp";
}
async function ensureStatefulTargetBuiltinsRegistered() {
    if (builtinsRegisteredPromise) {
        await builtinsRegisteredPromise;
        return;
    }
    builtinsRegisteredPromise = (async () => {
        const { acpStatefulBindingTargetDriver } = await Promise.resolve().then(() => __importStar(require("./acp-stateful-target-driver.js")));
        (0, stateful_target_drivers_js_1.registerStatefulBindingTargetDriver)(acpStatefulBindingTargetDriver);
    })();
    try {
        await builtinsRegisteredPromise;
    }
    catch (error) {
        builtinsRegisteredPromise = null;
        throw error;
    }
}
async function resetStatefulTargetBuiltinsForTesting() {
    builtinsRegisteredPromise = null;
    const { acpStatefulBindingTargetDriver } = await Promise.resolve().then(() => __importStar(require("./acp-stateful-target-driver.js")));
    (0, stateful_target_drivers_js_1.unregisterStatefulBindingTargetDriver)(acpStatefulBindingTargetDriver.id);
}
