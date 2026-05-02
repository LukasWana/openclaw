"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadDeviceAuthToken = loadDeviceAuthToken;
exports.storeDeviceAuthToken = storeDeviceAuthToken;
exports.clearDeviceAuthToken = clearDeviceAuthToken;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const zod_1 = require("zod");
const paths_js_1 = require("../config/paths.js");
const device_auth_store_js_1 = require("../shared/device-auth-store.js");
const zod_parse_js_1 = require("../utils/zod-parse.js");
const DEVICE_AUTH_FILE = "device-auth.json";
const DeviceAuthStoreSchema = zod_1.z.object({
    version: zod_1.z.literal(1),
    deviceId: zod_1.z.string(),
    tokens: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()),
});
function resolveDeviceAuthPath(env = process.env) {
    return node_path_1.default.join((0, paths_js_1.resolveStateDir)(env), "identity", DEVICE_AUTH_FILE);
}
function readStore(filePath) {
    try {
        if (!node_fs_1.default.existsSync(filePath)) {
            return null;
        }
        const raw = node_fs_1.default.readFileSync(filePath, "utf8");
        return (0, zod_parse_js_1.safeParseJsonWithSchema)(DeviceAuthStoreSchema, raw);
    }
    catch {
        return null;
    }
}
function writeStore(filePath, store) {
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(filePath), { recursive: true });
    node_fs_1.default.writeFileSync(filePath, `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 });
    try {
        node_fs_1.default.chmodSync(filePath, 0o600);
    }
    catch {
        // best-effort
    }
}
function loadDeviceAuthToken(params) {
    const filePath = resolveDeviceAuthPath(params.env);
    return (0, device_auth_store_js_1.loadDeviceAuthTokenFromStore)({
        adapter: { readStore: () => readStore(filePath), writeStore: (_store) => { } },
        deviceId: params.deviceId,
        role: params.role,
    });
}
function storeDeviceAuthToken(params) {
    const filePath = resolveDeviceAuthPath(params.env);
    return (0, device_auth_store_js_1.storeDeviceAuthTokenInStore)({
        adapter: {
            readStore: () => readStore(filePath),
            writeStore: (store) => writeStore(filePath, store),
        },
        deviceId: params.deviceId,
        role: params.role,
        token: params.token,
        scopes: params.scopes,
    });
}
function clearDeviceAuthToken(params) {
    const filePath = resolveDeviceAuthPath(params.env);
    (0, device_auth_store_js_1.clearDeviceAuthTokenFromStore)({
        adapter: {
            readStore: () => readStore(filePath),
            writeStore: (store) => writeStore(filePath, store),
        },
        deviceId: params.deviceId,
        role: params.role,
    });
}
