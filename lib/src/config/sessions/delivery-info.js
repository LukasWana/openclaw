"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseSessionThreadInfo = void 0;
exports.extractDeliveryInfo = extractDeliveryInfo;
const delivery_context_shared_js_1 = require("../../utils/delivery-context.shared.js");
const io_js_1 = require("../io.js");
const paths_js_1 = require("./paths.js");
const store_js_1 = require("./store.js");
var thread_info_js_1 = require("./thread-info.js");
Object.defineProperty(exports, "parseSessionThreadInfo", { enumerable: true, get: function () { return thread_info_js_1.parseSessionThreadInfo; } });
const thread_info_js_2 = require("./thread-info.js");
function extractDeliveryInfo(sessionKey) {
    const hasRoutableDeliveryContext = (context) => Boolean(context?.channel && context?.to);
    const { baseSessionKey, threadId } = (0, thread_info_js_2.parseSessionThreadInfo)(sessionKey);
    if (!sessionKey || !baseSessionKey) {
        return { deliveryContext: undefined, threadId };
    }
    let deliveryContext;
    try {
        const cfg = (0, io_js_1.loadConfig)();
        const storePath = (0, paths_js_1.resolveStorePath)(cfg.session?.store);
        const store = (0, store_js_1.loadSessionStore)(storePath);
        let entry = store[sessionKey];
        let storedDeliveryContext = (0, delivery_context_shared_js_1.deliveryContextFromSession)(entry);
        if (!hasRoutableDeliveryContext(storedDeliveryContext) && baseSessionKey !== sessionKey) {
            entry = store[baseSessionKey];
            storedDeliveryContext = (0, delivery_context_shared_js_1.deliveryContextFromSession)(entry);
        }
        if (hasRoutableDeliveryContext(storedDeliveryContext)) {
            deliveryContext = {
                channel: storedDeliveryContext.channel,
                to: storedDeliveryContext.to,
                accountId: storedDeliveryContext.accountId,
                threadId: storedDeliveryContext.threadId != null
                    ? String(storedDeliveryContext.threadId)
                    : undefined,
            };
        }
    }
    catch {
        // ignore: best-effort
    }
    return { deliveryContext, threadId };
}
