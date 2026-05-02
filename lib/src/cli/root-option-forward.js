"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.forwardConsumedCliRootOption = forwardConsumedCliRootOption;
const cli_root_options_js_1 = require("../infra/cli-root-options.js");
function forwardConsumedCliRootOption(args, index, out) {
    const consumedRootOption = (0, cli_root_options_js_1.consumeRootOptionToken)(args, index);
    if (consumedRootOption <= 0) {
        return 0;
    }
    for (let offset = 0; offset < consumedRootOption; offset += 1) {
        const token = args[index + offset];
        if (token !== undefined) {
            out.push(token);
        }
    }
    return consumedRootOption;
}
