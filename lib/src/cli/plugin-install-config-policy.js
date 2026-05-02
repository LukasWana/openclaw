"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginInstallRequestContext = resolvePluginInstallRequestContext;
exports.resolvePluginInstallPreactionRequest = resolvePluginInstallPreactionRequest;
exports.resolvePluginInstallInvalidConfigPolicy = resolvePluginInstallInvalidConfigPolicy;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const bundled_sources_js_1 = require("../plugins/bundled-sources.js");
const manifest_js_1 = require("../plugins/manifest.js");
const utils_js_1 = require("../utils.js");
const plugins_command_helpers_js_1 = require("./plugins-command-helpers.js");
function isPluginInstallCommand(commandPath) {
    return commandPath[0] === "plugins" && commandPath[1] === "install";
}
function readBundledInstallRecoveryMetadata(rootDir) {
    const packageJsonPath = node_path_1.default.join(rootDir, "package.json");
    if (!node_fs_1.default.existsSync(packageJsonPath)) {
        return { allowInvalidConfigRecovery: false };
    }
    const manifest = (0, manifest_js_1.loadPluginManifest)(rootDir, false);
    const pluginId = manifest.ok ? manifest.manifest.id : undefined;
    try {
        const parsed = JSON.parse(node_fs_1.default.readFileSync(packageJsonPath, "utf8"));
        return {
            ...(pluginId ? { pluginId } : {}),
            allowInvalidConfigRecovery: parsed.openclaw?.install?.allowInvalidConfigRecovery === true,
        };
    }
    catch {
        return {
            ...(pluginId ? { pluginId } : {}),
            allowInvalidConfigRecovery: false,
        };
    }
}
function resolveBundledInstallRecoveryMetadata(request) {
    if (request.marketplace) {
        return {};
    }
    if (request.resolvedPath && node_fs_1.default.existsSync(node_path_1.default.join(request.resolvedPath, "package.json"))) {
        const direct = readBundledInstallRecoveryMetadata(request.resolvedPath);
        if (direct.pluginId || direct.allowInvalidConfigRecovery) {
            return direct;
        }
    }
    for (const value of [request.rawSpec.trim(), request.normalizedSpec.trim()]) {
        if (!value) {
            continue;
        }
        const bundled = (0, bundled_sources_js_1.findBundledPluginSource)({
            lookup: { kind: "npmSpec", value },
        });
        if (!bundled) {
            continue;
        }
        const recovered = readBundledInstallRecoveryMetadata(bundled.localPath);
        return {
            pluginId: recovered.pluginId ?? bundled.pluginId,
            allowInvalidConfigRecovery: recovered.allowInvalidConfigRecovery,
        };
    }
    return {};
}
function resolvePluginInstallArgvTokens(commandPath, argv) {
    const args = argv.slice(2);
    let cursor = 0;
    for (const segment of commandPath) {
        while (cursor < args.length && args[cursor] !== segment) {
            cursor += 1;
        }
        if (cursor >= args.length) {
            return [];
        }
        cursor += 1;
    }
    return args.slice(cursor);
}
function resolvePluginInstallArgvRequest(commandPath, argv) {
    if (!isPluginInstallCommand(commandPath)) {
        return null;
    }
    const tokens = resolvePluginInstallArgvTokens(commandPath, argv);
    let rawSpec = null;
    let marketplace;
    for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index];
        if (token.startsWith("--marketplace=")) {
            marketplace = token.slice("--marketplace=".length);
            continue;
        }
        if (token === "--marketplace") {
            const value = tokens[index + 1];
            if (typeof value === "string") {
                marketplace = value;
                index += 1;
            }
            continue;
        }
        if (token.startsWith("-")) {
            continue;
        }
        rawSpec ?? (rawSpec = token);
    }
    return rawSpec ? { rawSpec, marketplace } : null;
}
function resolvePluginInstallRequestContext(params) {
    if (params.marketplace) {
        return {
            ok: true,
            request: {
                rawSpec: params.rawSpec,
                normalizedSpec: params.rawSpec,
                marketplace: params.marketplace,
            },
        };
    }
    const fileSpec = (0, plugins_command_helpers_js_1.resolveFileNpmSpecToLocalPath)(params.rawSpec);
    if (fileSpec && !fileSpec.ok) {
        return {
            ok: false,
            error: fileSpec.error,
        };
    }
    const normalizedSpec = fileSpec && fileSpec.ok ? fileSpec.path : params.rawSpec;
    const recovered = resolveBundledInstallRecoveryMetadata({
        rawSpec: params.rawSpec,
        normalizedSpec,
        resolvedPath: (0, utils_js_1.resolveUserPath)(normalizedSpec),
        marketplace: params.marketplace,
    });
    return {
        ok: true,
        request: {
            rawSpec: params.rawSpec,
            normalizedSpec,
            resolvedPath: (0, utils_js_1.resolveUserPath)(normalizedSpec),
            ...(recovered.pluginId ? { bundledPluginId: recovered.pluginId } : {}),
            ...(recovered.allowInvalidConfigRecovery !== undefined
                ? { allowInvalidConfigRecovery: recovered.allowInvalidConfigRecovery }
                : {}),
        },
    };
}
function resolvePluginInstallPreactionRequest(params) {
    if (!isPluginInstallCommand(params.commandPath)) {
        return null;
    }
    const argvRequest = resolvePluginInstallArgvRequest(params.commandPath, params.argv);
    const opts = params.actionCommand.opts();
    const marketplace = (typeof opts.marketplace === "string" && opts.marketplace.trim()
        ? opts.marketplace
        : argvRequest?.marketplace) || undefined;
    const rawSpec = (typeof params.actionCommand.processedArgs?.[0] === "string"
        ? params.actionCommand.processedArgs[0]
        : argvRequest?.rawSpec) ?? null;
    if (!rawSpec) {
        return null;
    }
    const request = resolvePluginInstallRequestContext({ rawSpec, marketplace });
    return request.ok ? request.request : null;
}
function resolvePluginInstallInvalidConfigPolicy(request) {
    if (!request) {
        return "deny";
    }
    return request.allowInvalidConfigRecovery === true ? "allow-bundled-recovery" : "deny";
}
