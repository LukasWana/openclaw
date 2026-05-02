"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startChannelApprovalHandlerBootstrap = startChannelApprovalHandlerBootstrap;
const approvals_js_1 = require("../channels/plugins/approvals.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const approval_handler_runtime_js_1 = require("./approval-handler-runtime.js");
const channel_runtime_context_js_1 = require("./channel-runtime-context.js");
const APPROVAL_HANDLER_BOOTSTRAP_RETRY_MS = 1000;
async function startChannelApprovalHandlerBootstrap(params) {
    const capability = (0, approvals_js_1.resolveChannelApprovalCapability)(params.plugin);
    if (!capability?.nativeRuntime || !params.channelRuntime) {
        return async () => { };
    }
    const channelLabel = params.plugin.meta.label || params.plugin.id;
    const logger = params.logger ?? (0, subsystem_js_1.createSubsystemLogger)(`${params.plugin.id}/approval-bootstrap`);
    let activeGeneration = 0;
    let activeHandler = null;
    let retryTimer = null;
    const invalidateActiveHandler = () => {
        activeGeneration += 1;
    };
    const clearRetryTimer = () => {
        if (!retryTimer) {
            return;
        }
        clearTimeout(retryTimer);
        retryTimer = null;
    };
    const stopHandler = async () => {
        const handler = activeHandler;
        activeHandler = null;
        if (!handler) {
            return;
        }
        await handler.stop();
    };
    const startHandlerForContext = async (context, generation) => {
        if (generation !== activeGeneration) {
            return;
        }
        await stopHandler();
        if (generation !== activeGeneration) {
            return;
        }
        const handler = await (0, approval_handler_runtime_js_1.createChannelApprovalHandlerFromCapability)({
            capability,
            label: `${params.plugin.id}/native-approvals`,
            clientDisplayName: `${channelLabel} Native Approvals (${params.accountId})`,
            channel: params.plugin.id,
            channelLabel,
            cfg: params.cfg,
            accountId: params.accountId,
            context,
        });
        if (!handler) {
            return;
        }
        if (generation !== activeGeneration) {
            await handler.stop().catch(() => { });
            return;
        }
        activeHandler = handler;
        try {
            await handler.start();
        }
        catch (error) {
            if (activeHandler === handler) {
                activeHandler = null;
            }
            await handler.stop().catch(() => { });
            throw error;
        }
    };
    const spawn = (label, promise) => {
        void promise.catch((error) => {
            logger.error(`${label}: ${String(error)}`);
        });
    };
    const scheduleRetryForContext = (context, generation) => {
        if (generation !== activeGeneration) {
            return;
        }
        clearRetryTimer();
        retryTimer = setTimeout(() => {
            retryTimer = null;
            if (generation !== activeGeneration) {
                return;
            }
            spawn("failed to retry native approval handler", startHandlerForRegisteredContext(context, generation));
        }, APPROVAL_HANDLER_BOOTSTRAP_RETRY_MS);
        retryTimer.unref?.();
    };
    const startHandlerForRegisteredContext = async (context, generation) => {
        try {
            await startHandlerForContext(context, generation);
        }
        catch (error) {
            if (generation === activeGeneration) {
                logger.error(`failed to start native approval handler: ${String(error)}`);
                scheduleRetryForContext(context, generation);
            }
        }
    };
    const unsubscribe = (0, channel_runtime_context_js_1.watchChannelRuntimeContexts)({
        channelRuntime: params.channelRuntime,
        channelId: params.plugin.id,
        accountId: params.accountId,
        capability: approval_handler_runtime_js_1.CHANNEL_APPROVAL_NATIVE_RUNTIME_CONTEXT_CAPABILITY,
        onEvent: (event) => {
            if (event.type === "registered") {
                clearRetryTimer();
                invalidateActiveHandler();
                const generation = activeGeneration;
                spawn("failed to start native approval handler", startHandlerForRegisteredContext(event.context, generation));
                return;
            }
            clearRetryTimer();
            invalidateActiveHandler();
            spawn("failed to stop native approval handler", stopHandler());
        },
    }) ?? (() => { });
    const existingContext = (0, channel_runtime_context_js_1.getChannelRuntimeContext)({
        channelRuntime: params.channelRuntime,
        channelId: params.plugin.id,
        accountId: params.accountId,
        capability: approval_handler_runtime_js_1.CHANNEL_APPROVAL_NATIVE_RUNTIME_CONTEXT_CAPABILITY,
    });
    if (existingContext !== undefined) {
        clearRetryTimer();
        invalidateActiveHandler();
        await startHandlerForContext(existingContext, activeGeneration);
    }
    return async () => {
        unsubscribe();
        clearRetryTimer();
        invalidateActiveHandler();
        await stopHandler();
    };
}
