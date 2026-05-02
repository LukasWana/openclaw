"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createReplyMediaPathNormalizer = createReplyMediaPathNormalizer;
const node_path_1 = __importDefault(require("node:path"));
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const path_policy_js_1 = require("../../agents/path-policy.js");
const sandbox_paths_js_1 = require("../../agents/sandbox-paths.js");
const sandbox_js_1 = require("../../agents/sandbox.js");
const globals_js_1 = require("../../globals.js");
const media_source_url_js_1 = require("../../media/media-source-url.js");
const outbound_attachment_js_1 = require("../../media/outbound-attachment.js");
const read_capability_js_1 = require("../../media/read-capability.js");
const store_js_1 = require("../../media/store.js");
const utils_js_1 = require("../../utils.js");
const FILE_URL_RE = /^file:\/\//i;
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:[\\/]/;
const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const HAS_FILE_EXT_RE = /\.\w{1,10}$/;
const MANAGED_GLOBAL_MEDIA_SUBDIRS = new Set(["outbound"]);
function isManagedGlobalReplyMediaPath(candidate) {
    const globalMediaRoot = node_path_1.default.join((0, utils_js_1.resolveConfigDir)(), "media");
    const relative = node_path_1.default.relative(node_path_1.default.resolve(globalMediaRoot), node_path_1.default.resolve(candidate));
    if (!relative || relative.startsWith("..") || node_path_1.default.isAbsolute(relative)) {
        return false;
    }
    const firstSegment = relative.split(node_path_1.default.sep)[0] ?? "";
    return MANAGED_GLOBAL_MEDIA_SUBDIRS.has(firstSegment) || firstSegment.startsWith("tool-");
}
function isLikelyLocalMediaSource(media) {
    return (FILE_URL_RE.test(media) ||
        media.startsWith("/") ||
        media.startsWith("./") ||
        media.startsWith("../") ||
        media.startsWith("~") ||
        WINDOWS_DRIVE_RE.test(media) ||
        media.startsWith("\\\\") ||
        (!SCHEME_RE.test(media) &&
            (media.includes("/") || media.includes("\\") || HAS_FILE_EXT_RE.test(media))));
}
function getPayloadMediaList(payload) {
    return (0, reply_payload_1.resolveSendableOutboundReplyParts)(payload).mediaUrls;
}
function resolveReplyMediaMaxBytes(params) {
    const channelId = params.channel?.trim();
    const accountId = params.accountId?.trim();
    const channelCfg = channelId ? params.cfg.channels?.[channelId] : undefined;
    const channelObj = channelCfg && typeof channelCfg === "object"
        ? channelCfg
        : undefined;
    const channelMediaMax = typeof channelObj?.mediaMaxMb === "number" ? channelObj.mediaMaxMb : undefined;
    const accountsObj = channelObj?.accounts && typeof channelObj.accounts === "object"
        ? channelObj.accounts
        : undefined;
    const accountCfg = accountId && accountsObj ? accountsObj[accountId] : undefined;
    const accountMediaMax = accountCfg && typeof accountCfg === "object"
        ? accountCfg.mediaMaxMb
        : undefined;
    const limitMb = (typeof accountMediaMax === "number" ? accountMediaMax : undefined) ??
        channelMediaMax ??
        params.cfg.agents?.defaults?.mediaMaxMb;
    return typeof limitMb === "number" && Number.isFinite(limitMb) && limitMb > 0
        ? Math.floor(limitMb * 1024 * 1024)
        : store_js_1.MEDIA_MAX_BYTES;
}
function createReplyMediaPathNormalizer(params) {
    const agentId = params.sessionKey
        ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: params.sessionKey, config: params.cfg })
        : undefined;
    const maxBytes = resolveReplyMediaMaxBytes({
        cfg: params.cfg,
        channel: params.messageProvider,
        accountId: params.accountId,
    });
    let sandboxRootPromise;
    const persistedMediaBySource = new Map();
    const resolveSandboxRoot = async () => {
        if (!sandboxRootPromise) {
            sandboxRootPromise = (0, sandbox_js_1.ensureSandboxWorkspaceForSession)({
                config: params.cfg,
                sessionKey: params.sessionKey,
                workspaceDir: params.workspaceDir,
            }).then((sandbox) => sandbox?.workspaceDir);
        }
        return await sandboxRootPromise;
    };
    const resolveMediaAccessForSource = (media) => (0, read_capability_js_1.resolveAgentScopedOutboundMediaAccess)({
        cfg: params.cfg,
        agentId,
        workspaceDir: params.workspaceDir,
        mediaSources: [media],
        sessionKey: params.sessionKey,
        messageProvider: params.sessionKey ? undefined : params.messageProvider,
        accountId: params.accountId,
        requesterSenderId: params.requesterSenderId,
        requesterSenderName: params.requesterSenderName,
        requesterSenderUsername: params.requesterSenderUsername,
        requesterSenderE164: params.requesterSenderE164,
        groupId: params.groupId,
        groupChannel: params.groupChannel,
        groupSpace: params.groupSpace,
    });
    const persistLocalReplyMedia = async (media) => {
        if (!isLikelyLocalMediaSource(media)) {
            return media;
        }
        if (node_path_1.default.isAbsolute(media) && isManagedGlobalReplyMediaPath(media)) {
            return media;
        }
        const cached = persistedMediaBySource.get(media);
        if (cached) {
            return await cached;
        }
        const persistPromise = (0, outbound_attachment_js_1.resolveOutboundAttachmentFromUrl)(media, maxBytes, {
            mediaAccess: resolveMediaAccessForSource(media),
        })
            .then((saved) => saved.path)
            .catch((err) => {
            persistedMediaBySource.delete(media);
            throw err;
        });
        persistedMediaBySource.set(media, persistPromise);
        return await persistPromise;
    };
    const resolveWorkspaceRelativeMedia = (media) => {
        const relativeWorkspacePath = (0, path_policy_js_1.toRelativeWorkspacePath)(params.workspaceDir, media, {
            cwd: params.workspaceDir,
        });
        return (0, path_policy_js_1.resolvePathFromInput)(relativeWorkspacePath, params.workspaceDir);
    };
    const normalizeMediaSource = async (raw) => {
        const media = raw.trim();
        if (!media) {
            return media;
        }
        (0, sandbox_paths_js_1.assertMediaNotDataUrl)(media);
        if ((0, media_source_url_js_1.isPassThroughRemoteMediaSource)(media)) {
            return media;
        }
        const isRelativeLocalMedia = isLikelyLocalMediaSource(media) &&
            !FILE_URL_RE.test(media) &&
            !media.startsWith("~") &&
            !node_path_1.default.isAbsolute(media) &&
            !WINDOWS_DRIVE_RE.test(media);
        const sandboxRoot = await resolveSandboxRoot();
        if (sandboxRoot) {
            let sandboxResolvedMedia;
            try {
                sandboxResolvedMedia = await (0, sandbox_paths_js_1.resolveSandboxedMediaSource)({
                    media,
                    sandboxRoot,
                });
            }
            catch (err) {
                if (FILE_URL_RE.test(media)) {
                    throw new Error("Host-local MEDIA file URLs are blocked in normal replies. Use a safe path or the message tool.", { cause: err });
                }
                throw err;
            }
            return await persistLocalReplyMedia(sandboxResolvedMedia);
        }
        if (isRelativeLocalMedia) {
            return await persistLocalReplyMedia(resolveWorkspaceRelativeMedia(media));
        }
        if (!isLikelyLocalMediaSource(media)) {
            return media;
        }
        if (FILE_URL_RE.test(media)) {
            throw new Error("Host-local MEDIA file URLs are blocked in normal replies. Use a safe path or the message tool.");
        }
        return await persistLocalReplyMedia(media);
    };
    return async (payload) => {
        const mediaList = getPayloadMediaList(payload);
        if (mediaList.length === 0) {
            return payload;
        }
        const normalizedMedia = [];
        const seen = new Set();
        for (const media of mediaList) {
            let normalized;
            try {
                normalized = await normalizeMediaSource(media);
            }
            catch (err) {
                (0, globals_js_1.logVerbose)(`dropping blocked reply media ${media}: ${String(err)}`);
                continue;
            }
            if (!normalized || seen.has(normalized)) {
                continue;
            }
            seen.add(normalized);
            normalizedMedia.push(normalized);
        }
        if (normalizedMedia.length === 0) {
            return {
                ...payload,
                mediaUrl: undefined,
                mediaUrls: undefined,
            };
        }
        return {
            ...payload,
            mediaUrl: normalizedMedia[0],
            mediaUrls: normalizedMedia,
        };
    };
}
