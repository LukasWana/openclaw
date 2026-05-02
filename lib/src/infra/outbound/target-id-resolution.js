"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeResolveIdLikeTarget = maybeResolveIdLikeTarget;
const target_normalization_js_1 = require("./target-normalization.js");
async function maybeResolveIdLikeTarget(params) {
    const target = await (0, target_normalization_js_1.maybeResolvePluginMessagingTarget)({
        ...params,
        requireIdLike: true,
    });
    if (!target) {
        return undefined;
    }
    return target;
}
