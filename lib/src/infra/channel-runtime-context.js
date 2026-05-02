"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerChannelRuntimeContext = registerChannelRuntimeContext;
exports.getChannelRuntimeContext = getChannelRuntimeContext;
exports.watchChannelRuntimeContexts = watchChannelRuntimeContexts;
exports.createTaskScopedChannelRuntime = createTaskScopedChannelRuntime;
const NOOP_DISPOSE = () => { };
function resolveScopedRuntimeContextRegistry(params) {
    const runtimeContexts = resolveRuntimeContextRegistry(params);
    if (runtimeContexts &&
        typeof runtimeContexts.register === "function" &&
        typeof runtimeContexts.get === "function" &&
        typeof runtimeContexts.watch === "function") {
        return runtimeContexts;
    }
    throw new Error("channelRuntime must provide runtimeContexts.register/get/watch; pass createPluginRuntime().channel or omit channelRuntime.");
}
function resolveRuntimeContextRegistry(params) {
    return params.channelRuntime?.runtimeContexts ?? null;
}
function registerChannelRuntimeContext(params) {
    const runtimeContexts = resolveRuntimeContextRegistry(params);
    if (!runtimeContexts) {
        return null;
    }
    return runtimeContexts.register({
        channelId: params.channelId,
        accountId: params.accountId,
        capability: params.capability,
        context: params.context,
        abortSignal: params.abortSignal,
    });
}
function getChannelRuntimeContext(params) {
    const runtimeContexts = resolveRuntimeContextRegistry(params);
    if (!runtimeContexts) {
        return undefined;
    }
    return runtimeContexts.get({
        channelId: params.channelId,
        accountId: params.accountId,
        capability: params.capability,
    });
}
function watchChannelRuntimeContexts(params) {
    const runtimeContexts = resolveRuntimeContextRegistry(params);
    if (!runtimeContexts) {
        return null;
    }
    return runtimeContexts.watch({
        channelId: params.channelId,
        accountId: params.accountId,
        capability: params.capability,
        onEvent: params.onEvent,
    });
}
function createTaskScopedChannelRuntime(params) {
    const baseRuntime = params.channelRuntime;
    if (!baseRuntime) {
        return {
            channelRuntime: undefined,
            dispose: NOOP_DISPOSE,
        };
    }
    const runtimeContexts = resolveScopedRuntimeContextRegistry({ channelRuntime: baseRuntime });
    const trackedLeases = new Set();
    const trackLease = (lease) => {
        trackedLeases.add(lease);
        let disposed = false;
        return {
            dispose: () => {
                if (disposed) {
                    return;
                }
                disposed = true;
                trackedLeases.delete(lease);
                lease.dispose();
            },
        };
    };
    const scopedRuntime = {
        ...baseRuntime,
        runtimeContexts: {
            ...runtimeContexts,
            register: (registerParams) => {
                const lease = runtimeContexts.register(registerParams);
                return trackLease(lease);
            },
        },
    };
    return {
        channelRuntime: scopedRuntime,
        dispose: () => {
            for (const lease of Array.from(trackedLeases)) {
                lease.dispose();
            }
        },
    };
}
