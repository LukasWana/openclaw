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
exports.__testing = void 0;
exports.createGaxiosCompatFetch = createGaxiosCompatFetch;
exports.installGaxiosFetchCompat = installGaxiosFetchCompat;
const node_module_1 = require("node:module");
const node_url_1 = require("node:url");
const record_coerce_js_1 = require("../shared/record-coerce.js");
const TEST_GAXIOS_CONSTRUCTOR_OVERRIDE = "__OPENCLAW_TEST_GAXIOS_CONSTRUCTOR__";
let installState = "not-installed";
function hasDispatcher(value) {
    const record = (0, record_coerce_js_1.asNullableObjectRecord)(value);
    return record !== null && typeof record.dispatch === "function";
}
function hasProxyAgentShape(value) {
    const record = (0, record_coerce_js_1.asNullableObjectRecord)(value);
    return record !== null && record.proxy instanceof URL;
}
function hasTlsAgentShape(value) {
    const record = (0, record_coerce_js_1.asNullableObjectRecord)(value);
    return record !== null && (0, record_coerce_js_1.asNullableObjectRecord)(record.options) !== null;
}
function resolveTlsOptions(init, url) {
    const explicit = {
        cert: init.cert,
        key: init.key,
    };
    if (explicit.cert !== undefined || explicit.key !== undefined) {
        return explicit;
    }
    const agent = typeof init.agent === "function" ? init.agent(url) : init.agent;
    if (hasProxyAgentShape(agent)) {
        return {
            cert: agent.connectOpts?.cert,
            key: agent.connectOpts?.key,
        };
    }
    if (hasTlsAgentShape(agent)) {
        return {
            cert: agent.options?.cert,
            key: agent.options?.key,
        };
    }
    return {};
}
function urlMayUseProxy(url, noProxy = []) {
    const rules = [...noProxy];
    const envRules = (process.env.NO_PROXY ?? process.env.no_proxy)?.split(",") ?? [];
    for (const rule of envRules) {
        const trimmed = rule.trim();
        if (trimmed.length > 0) {
            rules.push(trimmed);
        }
    }
    for (const rule of rules) {
        if (rule instanceof RegExp) {
            if (rule.test(url.toString())) {
                return false;
            }
            continue;
        }
        if (rule instanceof URL) {
            if (rule.origin === url.origin) {
                return false;
            }
            continue;
        }
        if (rule.startsWith("*.") || rule.startsWith(".")) {
            const cleanedRule = rule.replace(/^\*\./, ".");
            if (url.hostname.endsWith(cleanedRule)) {
                return false;
            }
            continue;
        }
        if (rule === url.origin || rule === url.hostname || rule === url.href) {
            return false;
        }
    }
    return true;
}
function resolveProxyUri(init, url) {
    if (init.proxy) {
        const proxyUri = String(init.proxy);
        return urlMayUseProxy(url, init.noProxy) ? proxyUri : undefined;
    }
    const envProxy = process.env.HTTPS_PROXY ??
        process.env.https_proxy ??
        process.env.HTTP_PROXY ??
        process.env.http_proxy;
    if (!envProxy) {
        return undefined;
    }
    return urlMayUseProxy(url, init.noProxy) ? envProxy : undefined;
}
function loadUndiciRuntimeDeps() {
    const require = (0, node_module_1.createRequire)(import.meta.url);
    const undici = require("undici");
    return {
        ProxyAgent: undici.ProxyAgent,
        UndiciAgent: undici.Agent,
    };
}
function buildDispatcher(init, url) {
    if (init.dispatcher) {
        return init.dispatcher;
    }
    const agent = typeof init.agent === "function" ? init.agent(url) : init.agent;
    if (hasDispatcher(agent)) {
        return agent;
    }
    const { cert, key } = resolveTlsOptions(init, url);
    const proxyUri = resolveProxyUri(init, url) ?? (hasProxyAgentShape(agent) ? String(agent.proxy) : undefined);
    if (proxyUri) {
        const { ProxyAgent } = loadUndiciRuntimeDeps();
        return new ProxyAgent({
            requestTls: cert !== undefined || key !== undefined ? { cert, key } : undefined,
            uri: proxyUri,
        });
    }
    if (cert !== undefined || key !== undefined) {
        const { UndiciAgent } = loadUndiciRuntimeDeps();
        return new UndiciAgent({
            connect: { cert, key },
        });
    }
    return undefined;
}
function isModuleNotFoundError(err) {
    const record = (0, record_coerce_js_1.asNullableObjectRecord)(err);
    return (record !== null &&
        (record.code === "ERR_MODULE_NOT_FOUND" || record.code === "MODULE_NOT_FOUND"));
}
function hasGaxiosConstructorShape(value) {
    return (typeof value === "function" &&
        "prototype" in value &&
        (0, record_coerce_js_1.asNullableObjectRecord)(value.prototype) !== null &&
        typeof value.prototype._defaultAdapter === "function");
}
function getTestGaxiosConstructorOverride() {
    const testGlobal = globalThis;
    if (!Object.prototype.hasOwnProperty.call(testGlobal, TEST_GAXIOS_CONSTRUCTOR_OVERRIDE)) {
        return undefined;
    }
    const override = testGlobal[TEST_GAXIOS_CONSTRUCTOR_OVERRIDE];
    if (override === null) {
        return null;
    }
    if (hasGaxiosConstructorShape(override)) {
        return override;
    }
    throw new Error("invalid gaxios test constructor override");
}
function isDirectGaxiosImportMiss(err) {
    if (!isModuleNotFoundError(err)) {
        return false;
    }
    return (typeof err.message === "string" &&
        (err.message.includes("Cannot find package 'gaxios'") ||
            err.message.includes("Cannot find module 'gaxios'")));
}
async function loadGaxiosConstructor() {
    const testOverride = getTestGaxiosConstructorOverride();
    if (testOverride !== undefined) {
        return testOverride;
    }
    try {
        const require = (0, node_module_1.createRequire)(import.meta.url);
        const resolvedPath = require.resolve("gaxios");
        const mod = await Promise.resolve(`${(0, node_url_1.pathToFileURL)(resolvedPath).href}`).then(s => __importStar(require(s)));
        const candidate = (0, record_coerce_js_1.asNullableObjectRecord)(mod)?.Gaxios;
        if (!hasGaxiosConstructorShape(candidate)) {
            throw new Error("gaxios: missing Gaxios export");
        }
        return candidate;
    }
    catch (err) {
        if (isDirectGaxiosImportMiss(err)) {
            return null;
        }
        throw err;
    }
}
function installLegacyWindowFetchShim() {
    if (typeof globalThis.fetch !== "function" ||
        typeof globalThis.window !== "undefined") {
        return;
    }
    globalThis.window = { fetch: globalThis.fetch };
}
function createGaxiosCompatFetch(baseFetch = globalThis.fetch.bind(globalThis)) {
    return async (input, init) => {
        const gaxiosInit = (init ?? {});
        const requestUrl = input instanceof Request
            ? new URL(input.url)
            : new URL(typeof input === "string" ? input : input.toString());
        const dispatcher = buildDispatcher(gaxiosInit, requestUrl);
        const nextInit = { ...gaxiosInit };
        delete nextInit.agent;
        delete nextInit.cert;
        delete nextInit.fetchImplementation;
        delete nextInit.key;
        delete nextInit.noProxy;
        delete nextInit.proxy;
        if (dispatcher) {
            nextInit.dispatcher = dispatcher;
        }
        return baseFetch(input, nextInit);
    };
}
async function installGaxiosFetchCompat() {
    if (installState !== "not-installed" || typeof globalThis.fetch !== "function") {
        return;
    }
    installState = "installing";
    try {
        const Gaxios = await loadGaxiosConstructor();
        if (!Gaxios) {
            installLegacyWindowFetchShim();
            installState = "shimmed";
            return;
        }
        const prototype = Gaxios.prototype;
        const originalDefaultAdapter = prototype._defaultAdapter;
        const compatFetch = createGaxiosCompatFetch();
        prototype._defaultAdapter = function patchedDefaultAdapter(config) {
            if (config.fetchImplementation) {
                return originalDefaultAdapter.call(this, config);
            }
            return originalDefaultAdapter.call(this, {
                ...config,
                fetchImplementation: compatFetch,
            });
        };
        installState = "installed";
    }
    catch (err) {
        installState = "not-installed";
        throw err;
    }
}
exports.__testing = {
    resetGaxiosFetchCompatForTests() {
        installState = "not-installed";
    },
};
