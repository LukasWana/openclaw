"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createEmbeddedPiSessionEventHandler = createEmbeddedPiSessionEventHandler;
const pi_embedded_subscribe_handlers_lifecycle_js_1 = require("./pi-embedded-subscribe.handlers.lifecycle.js");
const pi_embedded_subscribe_handlers_messages_js_1 = require("./pi-embedded-subscribe.handlers.messages.js");
const pi_embedded_subscribe_handlers_tools_js_1 = require("./pi-embedded-subscribe.handlers.tools.js");
const pi_embedded_subscribe_promise_js_1 = require("./pi-embedded-subscribe.promise.js");
function createEmbeddedPiSessionEventHandler(ctx) {
    let pendingEventChain = null;
    const scheduleEvent = (evt, handler, options) => {
        const run = () => {
            try {
                return handler();
            }
            catch (err) {
                ctx.log.debug(`${evt.type} handler failed: ${String(err)}`);
                return;
            }
        };
        if (!pendingEventChain) {
            const result = run();
            if (!(0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(result)) {
                return;
            }
            const task = result
                .catch((err) => {
                ctx.log.debug(`${evt.type} handler failed: ${String(err)}`);
            })
                .finally(() => {
                if (pendingEventChain === task) {
                    pendingEventChain = null;
                }
            });
            if (!options?.detach) {
                pendingEventChain = task;
            }
            return;
        }
        const task = pendingEventChain
            .then(() => run())
            .catch((err) => {
            ctx.log.debug(`${evt.type} handler failed: ${String(err)}`);
        })
            .finally(() => {
            if (pendingEventChain === task) {
                pendingEventChain = null;
            }
        });
        if (!options?.detach) {
            pendingEventChain = task;
        }
    };
    return (evt) => {
        switch (evt.type) {
            case "message_start":
                scheduleEvent(evt, () => {
                    (0, pi_embedded_subscribe_handlers_messages_js_1.handleMessageStart)(ctx, evt);
                });
                return;
            case "message_update":
                scheduleEvent(evt, () => {
                    (0, pi_embedded_subscribe_handlers_messages_js_1.handleMessageUpdate)(ctx, evt);
                });
                return;
            case "message_end":
                scheduleEvent(evt, () => {
                    return (0, pi_embedded_subscribe_handlers_messages_js_1.handleMessageEnd)(ctx, evt);
                });
                return;
            case "tool_execution_start":
                scheduleEvent(evt, () => {
                    return (0, pi_embedded_subscribe_handlers_tools_js_1.handleToolExecutionStart)(ctx, evt);
                });
                return;
            case "tool_execution_update":
                scheduleEvent(evt, () => {
                    (0, pi_embedded_subscribe_handlers_tools_js_1.handleToolExecutionUpdate)(ctx, evt);
                });
                return;
            case "tool_execution_end":
                scheduleEvent(evt, () => {
                    return (0, pi_embedded_subscribe_handlers_tools_js_1.handleToolExecutionEnd)(ctx, evt);
                }, { detach: true });
                return;
            case "agent_start":
                scheduleEvent(evt, () => {
                    (0, pi_embedded_subscribe_handlers_lifecycle_js_1.handleAgentStart)(ctx);
                });
                return;
            case "auto_compaction_start":
                scheduleEvent(evt, () => {
                    (0, pi_embedded_subscribe_handlers_lifecycle_js_1.handleAutoCompactionStart)(ctx);
                });
                return;
            case "auto_compaction_end":
                scheduleEvent(evt, () => {
                    (0, pi_embedded_subscribe_handlers_lifecycle_js_1.handleAutoCompactionEnd)(ctx, evt);
                });
                return;
            case "agent_end":
                scheduleEvent(evt, () => {
                    return (0, pi_embedded_subscribe_handlers_lifecycle_js_1.handleAgentEnd)(ctx);
                });
                return;
            default:
                return;
        }
    };
}
