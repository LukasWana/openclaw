"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodesCli = registerNodesCli;
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const help_format_js_1 = require("../help-format.js");
const register_camera_js_1 = require("./register.camera.js");
const register_canvas_js_1 = require("./register.canvas.js");
const register_invoke_js_1 = require("./register.invoke.js");
const register_location_js_1 = require("./register.location.js");
const register_notify_js_1 = require("./register.notify.js");
const register_pairing_js_1 = require("./register.pairing.js");
const register_push_js_1 = require("./register.push.js");
const register_screen_js_1 = require("./register.screen.js");
const register_status_js_1 = require("./register.status.js");
function registerNodesCli(program) {
    const nodes = program
        .command("nodes")
        .description("Manage gateway-owned nodes (pairing, status, invoke, and media)")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        ["openclaw nodes status", "List known nodes with live status."],
        ["openclaw nodes pairing pending", "Show pending node pairing requests."],
        [
            'openclaw nodes invoke --node <id> --command system.which --params \'{"name":"uname"}\'',
            "Invoke a node command directly.",
        ],
        ["openclaw nodes camera snap --node <id>", "Capture a photo from a node camera."],
    ])}\n\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/nodes", "docs.openclaw.ai/cli/nodes")}\n`);
    (0, register_status_js_1.registerNodesStatusCommands)(nodes);
    (0, register_pairing_js_1.registerNodesPairingCommands)(nodes);
    (0, register_invoke_js_1.registerNodesInvokeCommands)(nodes);
    (0, register_notify_js_1.registerNodesNotifyCommand)(nodes);
    (0, register_push_js_1.registerNodesPushCommand)(nodes);
    (0, register_canvas_js_1.registerNodesCanvasCommands)(nodes);
    (0, register_camera_js_1.registerNodesCameraCommands)(nodes);
    (0, register_screen_js_1.registerNodesScreenCommands)(nodes);
    (0, register_location_js_1.registerNodesLocationCommands)(nodes);
}
