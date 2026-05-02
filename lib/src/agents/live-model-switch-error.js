"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LiveSessionModelSwitchError = void 0;
class LiveSessionModelSwitchError extends Error {
    constructor(selection) {
        super(`Live session model switch requested: ${selection.provider}/${selection.model}`);
        this.name = "LiveSessionModelSwitchError";
        this.provider = selection.provider;
        this.model = selection.model;
        this.authProfileId = selection.authProfileId;
        this.authProfileIdSource = selection.authProfileIdSource;
    }
}
exports.LiveSessionModelSwitchError = LiveSessionModelSwitchError;
