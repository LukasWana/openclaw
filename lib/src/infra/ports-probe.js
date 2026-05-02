"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.tryListenOnPort = tryListenOnPort;
const node_net_1 = __importDefault(require("node:net"));
async function tryListenOnPort(params) {
    const listenOptions = { port: params.port };
    if (params.host) {
        listenOptions.host = params.host;
    }
    if (typeof params.exclusive === "boolean") {
        listenOptions.exclusive = params.exclusive;
    }
    await new Promise((resolve, reject) => {
        const tester = node_net_1.default
            .createServer()
            .once("error", (err) => reject(err))
            .once("listening", () => {
            tester.close(() => resolve());
        })
            .listen(listenOptions);
    });
}
