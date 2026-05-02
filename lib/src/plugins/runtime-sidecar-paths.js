"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUNDLED_RUNTIME_SIDECAR_PATHS = void 0;
const bundled_runtime_sidecar_paths_json_1 = __importDefault(require("../../scripts/lib/bundled-runtime-sidecar-paths.json"));
function assertUniqueValues(values, label) {
    const seen = new Set();
    const duplicates = new Set();
    for (const value of values) {
        if (seen.has(value)) {
            duplicates.add(value);
            continue;
        }
        seen.add(value);
    }
    if (duplicates.size > 0) {
        throw new Error(`Duplicate ${label}: ${Array.from(duplicates).join(", ")}`);
    }
    return values;
}
exports.BUNDLED_RUNTIME_SIDECAR_PATHS = assertUniqueValues(bundled_runtime_sidecar_paths_json_1.default, "bundled runtime sidecar path");
