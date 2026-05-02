"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractText = exports.extractMediaPlaceholder = void 0;
exports.getActiveWebListener = getActiveWebListener;
exports.getWebAuthAgeMs = getWebAuthAgeMs;
exports.logWebSelfId = logWebSelfId;
exports.loginWeb = loginWeb;
exports.logoutWeb = logoutWeb;
exports.readWebSelfId = readWebSelfId;
exports.webAuthExists = webAuthExists;
exports.sendWebChannelMessage = sendWebChannelMessage;
exports.sendWebChannelPoll = sendWebChannelPoll;
exports.sendWebChannelReaction = sendWebChannelReaction;
exports.createRuntimeWebChannelLoginTool = createRuntimeWebChannelLoginTool;
exports.createWebChannelSocket = createWebChannelSocket;
exports.formatError = formatError;
exports.getStatusCode = getStatusCode;
exports.pickWebChannel = pickWebChannel;
exports.resolveWebChannelAuthDir = resolveWebChannelAuthDir;
exports.handleWebChannelAction = handleWebChannelAction;
exports.loadWebMedia = loadWebMedia;
exports.loadWebMediaRaw = loadWebMediaRaw;
exports.monitorWebChannel = monitorWebChannel;
exports.monitorWebInbox = monitorWebInbox;
exports.optimizeImageToJpeg = optimizeImageToJpeg;
exports.runWebHeartbeatOnce = runWebHeartbeatOnce;
exports.startWebLoginWithQr = startWebLoginWithQr;
exports.waitForWebChannelConnection = waitForWebChannelConnection;
exports.waitForWebLogin = waitForWebLogin;
exports.getDefaultLocalRoots = getDefaultLocalRoots;
exports.resolveHeartbeatRecipients = resolveHeartbeatRecipients;
const web_media_js_1 = require("../../media/web-media.js");
const runtime_plugin_boundary_js_1 = require("./runtime-plugin-boundary.js");
let cachedHeavyModulePath = null;
let cachedHeavyModule = null;
let cachedLightModulePath = null;
let cachedLightModule = null;
const jitiLoaders = new Map();
function resolveWebChannelPluginRecord() {
    return (0, runtime_plugin_boundary_js_1.resolvePluginRuntimeRecordByEntryBaseNames)(["light-runtime-api", "runtime-api"], () => {
        throw new Error("web channel plugin runtime is unavailable: missing plugin that provides light-runtime-api and runtime-api");
    });
}
function resolveWebChannelRuntimeModulePath(record, entryBaseName) {
    const modulePath = (0, runtime_plugin_boundary_js_1.resolvePluginRuntimeModulePath)(record, entryBaseName, () => {
        throw new Error(`web channel plugin runtime is unavailable: missing ${entryBaseName}`);
    });
    if (!modulePath) {
        throw new Error(`web channel plugin runtime is unavailable: missing ${entryBaseName}`);
    }
    return modulePath;
}
function loadCurrentHeavyModuleSync() {
    const modulePath = resolveWebChannelRuntimeModulePath(resolveWebChannelPluginRecord(), "runtime-api");
    return (0, runtime_plugin_boundary_js_1.loadPluginBoundaryModuleWithJiti)(modulePath, jitiLoaders);
}
function loadWebChannelLightModule() {
    const modulePath = resolveWebChannelRuntimeModulePath(resolveWebChannelPluginRecord(), "light-runtime-api");
    if (cachedLightModule && cachedLightModulePath === modulePath) {
        return cachedLightModule;
    }
    const loaded = (0, runtime_plugin_boundary_js_1.loadPluginBoundaryModuleWithJiti)(modulePath, jitiLoaders);
    cachedLightModulePath = modulePath;
    cachedLightModule = loaded;
    return loaded;
}
async function loadWebChannelHeavyModule() {
    const record = resolveWebChannelPluginRecord();
    const modulePath = resolveWebChannelRuntimeModulePath(record, "runtime-api");
    if (cachedHeavyModule && cachedHeavyModulePath === modulePath) {
        return cachedHeavyModule;
    }
    const loaded = (0, runtime_plugin_boundary_js_1.loadPluginBoundaryModuleWithJiti)(modulePath, jitiLoaders);
    cachedHeavyModulePath = modulePath;
    cachedHeavyModule = loaded;
    return loaded;
}
function getLightExport(exportName) {
    const loaded = loadWebChannelLightModule();
    const value = loaded[exportName];
    if (value == null) {
        throw new Error(`web channel plugin runtime is missing export '${exportName}'`);
    }
    return value;
}
async function getHeavyExport(exportName) {
    const loaded = await loadWebChannelHeavyModule();
    const value = loaded[exportName];
    if (value == null) {
        throw new Error(`web channel plugin runtime is missing export '${exportName}'`);
    }
    return value;
}
function getActiveWebListener(...args) {
    return getLightExport("getActiveWebListener")(...args);
}
function getWebAuthAgeMs(...args) {
    return getLightExport("getWebAuthAgeMs")(...args);
}
function logWebSelfId(...args) {
    return getLightExport("logWebSelfId")(...args);
}
function loginWeb(...args) {
    return loadWebChannelHeavyModule().then((loaded) => loaded.loginWeb(...args));
}
function logoutWeb(...args) {
    return getLightExport("logoutWeb")(...args);
}
function readWebSelfId(...args) {
    return getLightExport("readWebSelfId")(...args);
}
function webAuthExists(...args) {
    return getLightExport("webAuthExists")(...args);
}
function sendWebChannelMessage(...args) {
    return loadWebChannelHeavyModule().then((loaded) => loaded.sendMessageWhatsApp(...args));
}
function sendWebChannelPoll(...args) {
    return loadWebChannelHeavyModule().then((loaded) => loaded.sendPollWhatsApp(...args));
}
function sendWebChannelReaction(...args) {
    return loadWebChannelHeavyModule().then((loaded) => loaded.sendReactionWhatsApp(...args));
}
function createRuntimeWebChannelLoginTool(...args) {
    return getLightExport("createWhatsAppLoginTool")(...args);
}
function createWebChannelSocket(...args) {
    return loadWebChannelHeavyModule().then((loaded) => loaded.createWaSocket(...args));
}
function formatError(...args) {
    return getLightExport("formatError")(...args);
}
function getStatusCode(...args) {
    return getLightExport("getStatusCode")(...args);
}
function pickWebChannel(...args) {
    return getLightExport("pickWebChannel")(...args);
}
function resolveWebChannelAuthDir() {
    return getLightExport("WA_WEB_AUTH_DIR");
}
async function handleWebChannelAction(...args) {
    return (await getHeavyExport("handleWhatsAppAction"))(...args);
}
async function loadWebMedia(...args) {
    return await (0, web_media_js_1.loadWebMedia)(...args);
}
async function loadWebMediaRaw(...args) {
    return await (0, web_media_js_1.loadWebMediaRaw)(...args);
}
function monitorWebChannel(...args) {
    return loadWebChannelHeavyModule().then((loaded) => loaded.monitorWebChannel(...args));
}
async function monitorWebInbox(...args) {
    return (await getHeavyExport("monitorWebInbox"))(...args);
}
async function optimizeImageToJpeg(...args) {
    return await (0, web_media_js_1.optimizeImageToJpeg)(...args);
}
async function runWebHeartbeatOnce(...args) {
    return (await getHeavyExport("runWebHeartbeatOnce"))(...args);
}
async function startWebLoginWithQr(...args) {
    return (await getHeavyExport("startWebLoginWithQr"))(...args);
}
async function waitForWebChannelConnection(...args) {
    return (await getHeavyExport("waitForWaConnection"))(...args);
}
async function waitForWebLogin(...args) {
    return (await getHeavyExport("waitForWebLogin"))(...args);
}
const extractMediaPlaceholder = (...args) => loadCurrentHeavyModuleSync().extractMediaPlaceholder(...args);
exports.extractMediaPlaceholder = extractMediaPlaceholder;
const extractText = (...args) => loadCurrentHeavyModuleSync().extractText(...args);
exports.extractText = extractText;
function getDefaultLocalRoots(...args) {
    return (0, web_media_js_1.getDefaultLocalRoots)(...args);
}
function resolveHeartbeatRecipients(...args) {
    return loadCurrentHeavyModuleSync().resolveHeartbeatRecipients(...args);
}
