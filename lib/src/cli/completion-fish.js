"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.escapeFishDescription = escapeFishDescription;
exports.buildFishSubcommandCompletionLine = buildFishSubcommandCompletionLine;
exports.buildFishOptionCompletionLine = buildFishOptionCompletionLine;
function escapeFishDescription(value) {
    return value.replace(/'/g, "'\\''");
}
function parseOptionFlags(flags) {
    const parts = flags.split(/[ ,|]+/);
    const long = parts.find((flag) => flag.startsWith("--"))?.replace(/^--/, "");
    const short = parts
        .find((flag) => flag.startsWith("-") && !flag.startsWith("--"))
        ?.replace(/^-/, "");
    return { long, short };
}
function buildFishSubcommandCompletionLine(params) {
    const desc = escapeFishDescription(params.description);
    return `complete -c ${params.rootCmd} -n "${params.condition}" -a "${params.name}" -d '${desc}'\n`;
}
function buildFishOptionCompletionLine(params) {
    const { short, long } = parseOptionFlags(params.flags);
    const desc = escapeFishDescription(params.description);
    let line = `complete -c ${params.rootCmd} -n "${params.condition}"`;
    if (short) {
        line += ` -s ${short}`;
    }
    if (long) {
        line += ` -l ${long}`;
    }
    line += ` -d '${desc}'\n`;
    return line;
}
