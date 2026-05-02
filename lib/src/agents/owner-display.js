"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOwnerDisplaySetting = resolveOwnerDisplaySetting;
exports.ensureOwnerDisplaySecret = ensureOwnerDisplaySecret;
const node_crypto_1 = __importDefault(require("node:crypto"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
/**
 * Resolve owner display settings for prompt rendering.
 * Keep auth secrets decoupled from owner hash secrets.
 */
function resolveOwnerDisplaySetting(config) {
    const ownerDisplay = config?.commands?.ownerDisplay;
    if (ownerDisplay !== "hash") {
        return { ownerDisplay, ownerDisplaySecret: undefined };
    }
    return {
        ownerDisplay: "hash",
        ownerDisplaySecret: (0, string_coerce_js_1.normalizeOptionalString)(config?.commands?.ownerDisplaySecret),
    };
}
/**
 * Ensure hash mode has a dedicated secret.
 * Returns updated config and generated secret when autofill was needed.
 */
function ensureOwnerDisplaySecret(config, generateSecret = () => node_crypto_1.default.randomBytes(32).toString("hex")) {
    const settings = resolveOwnerDisplaySetting(config);
    if (settings.ownerDisplay !== "hash" || settings.ownerDisplaySecret) {
        return { config };
    }
    const generatedSecret = generateSecret();
    return {
        config: {
            ...config,
            commands: {
                ...config.commands,
                ownerDisplay: "hash",
                ownerDisplaySecret: generatedSecret,
            },
        },
        generatedSecret,
    };
}
