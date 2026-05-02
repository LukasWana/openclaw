"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGatewaySidecars = exports.startGatewayPostAttachRuntime = exports.__testing = exports.startGatewayEarlyRuntime = void 0;
var server_startup_early_js_1 = require("./server-startup-early.js");
Object.defineProperty(exports, "startGatewayEarlyRuntime", { enumerable: true, get: function () { return server_startup_early_js_1.startGatewayEarlyRuntime; } });
var server_startup_post_attach_js_1 = require("./server-startup-post-attach.js");
Object.defineProperty(exports, "__testing", { enumerable: true, get: function () { return server_startup_post_attach_js_1.__testing; } });
Object.defineProperty(exports, "startGatewayPostAttachRuntime", { enumerable: true, get: function () { return server_startup_post_attach_js_1.startGatewayPostAttachRuntime; } });
Object.defineProperty(exports, "startGatewaySidecars", { enumerable: true, get: function () { return server_startup_post_attach_js_1.startGatewaySidecars; } });
