"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setVerbose = setVerbose;
exports.isVerbose = isVerbose;
exports.setYes = setYes;
exports.isYes = isYes;
let globalVerbose = false;
let globalYes = false;
function setVerbose(v) {
    globalVerbose = v;
}
function isVerbose() {
    return globalVerbose;
}
function setYes(v) {
    globalYes = v;
}
function isYes() {
    return globalYes;
}
