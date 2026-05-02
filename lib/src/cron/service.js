"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.CronService = void 0;
const ops = __importStar(require("./service/ops.js"));
const state_js_1 = require("./service/state.js");
class CronService {
    constructor(deps) {
        this.state = (0, state_js_1.createCronServiceState)(deps);
    }
    async start() {
        await ops.start(this.state);
    }
    stop() {
        ops.stop(this.state);
    }
    async status() {
        return await ops.status(this.state);
    }
    async list(opts) {
        return await ops.list(this.state, opts);
    }
    async listPage(opts) {
        return await ops.listPage(this.state, opts);
    }
    async add(input) {
        return await ops.add(this.state, input);
    }
    async update(id, patch) {
        return await ops.update(this.state, id, patch);
    }
    async remove(id) {
        return await ops.remove(this.state, id);
    }
    async run(id, mode) {
        return await ops.run(this.state, id, mode);
    }
    async enqueueRun(id, mode) {
        const result = await ops.enqueueRun(this.state, id, mode);
        if (result.ok && "runnable" in result) {
            throw new Error("cron enqueueRun returned unresolved runnable disposition");
        }
        return result;
    }
    getJob(id) {
        return this.state.store?.jobs.find((job) => job.id === id);
    }
    wake(opts) {
        return ops.wakeNow(this.state, opts);
    }
}
exports.CronService = CronService;
