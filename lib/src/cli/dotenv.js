"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadCliDotEnv = loadCliDotEnv;
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const dotenv_js_1 = require("../infra/dotenv.js");
function loadCliDotEnv(opts) {
    const quiet = opts?.quiet ?? true;
    const cwdEnvPath = node_path_1.default.join(process.cwd(), ".env");
    (0, dotenv_js_1.loadWorkspaceDotEnvFile)(cwdEnvPath, { quiet });
    // Then load the global fallback set without overriding any env vars that
    // were already set or loaded from CWD. This includes the Ubuntu fresh-install
    // gateway.env compatibility path.
    (0, dotenv_js_1.loadGlobalRuntimeDotEnvFiles)({
        quiet,
        stateEnvPath: node_path_1.default.join((0, paths_js_1.resolveStateDir)(process.env), ".env"),
    });
}
