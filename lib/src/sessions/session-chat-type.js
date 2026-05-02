"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deriveSessionChatTypeFromKey = void 0;
exports.deriveSessionChatType = deriveSessionChatType;
const bootstrap_registry_js_1 = require("../channels/plugins/bootstrap-registry.js");
const session_chat_type_shared_js_1 = require("./session-chat-type-shared.js");
var session_chat_type_shared_js_2 = require("./session-chat-type-shared.js");
Object.defineProperty(exports, "deriveSessionChatTypeFromKey", { enumerable: true, get: function () { return session_chat_type_shared_js_2.deriveSessionChatTypeFromKey; } });
function deriveSessionChatType(sessionKey) {
    const builtInType = (0, session_chat_type_shared_js_1.deriveSessionChatTypeFromKey)(sessionKey);
    if (builtInType !== "unknown") {
        return builtInType;
    }
    return (0, session_chat_type_shared_js_1.deriveSessionChatTypeFromKey)(sessionKey, Array.from((0, bootstrap_registry_js_1.iterateBootstrapChannelPlugins)())
        .map((plugin) => plugin.messaging?.deriveLegacySessionChatType)
        .filter((deriveLegacySessionChatType) => Boolean(deriveLegacySessionChatType)));
}
