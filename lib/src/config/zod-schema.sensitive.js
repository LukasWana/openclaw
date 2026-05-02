"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sensitive = void 0;
const zod_1 = require("zod");
// Everything registered here will be redacted when the config is exposed,
// e.g. sent to the dashboard
exports.sensitive = zod_1.z.registry();
