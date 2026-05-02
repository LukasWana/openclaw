"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TALK_SILENCE_TIMEOUT_MS_BY_PLATFORM = void 0;
exports.describeTalkSilenceTimeoutDefaults = describeTalkSilenceTimeoutDefaults;
exports.TALK_SILENCE_TIMEOUT_MS_BY_PLATFORM = {
    macos: 700,
    android: 700,
    ios: 900,
};
function describeTalkSilenceTimeoutDefaults() {
    const macos = exports.TALK_SILENCE_TIMEOUT_MS_BY_PLATFORM.macos;
    const ios = exports.TALK_SILENCE_TIMEOUT_MS_BY_PLATFORM.ios;
    return `${macos} ms on macOS and Android, ${ios} ms on iOS`;
}
