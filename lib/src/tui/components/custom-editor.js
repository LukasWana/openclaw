"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomEditor = void 0;
const pi_tui_1 = require("@mariozechner/pi-tui");
class CustomEditor extends pi_tui_1.Editor {
    handleInput(data) {
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.alt("enter")) && this.onAltEnter) {
            this.onAltEnter();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.alt("up")) && this.onAltUp) {
            this.onAltUp();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.ctrl("l")) && this.onCtrlL) {
            this.onCtrlL();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.ctrl("o")) && this.onCtrlO) {
            this.onCtrlO();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.ctrl("p")) && this.onCtrlP) {
            this.onCtrlP();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.ctrl("g")) && this.onCtrlG) {
            this.onCtrlG();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.ctrl("t")) && this.onCtrlT) {
            this.onCtrlT();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.shift("tab")) && this.onShiftTab) {
            this.onShiftTab();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.escape) && this.onEscape && !this.isShowingAutocomplete()) {
            this.onEscape();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.ctrl("c")) && this.onCtrlC) {
            this.onCtrlC();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.ctrl("d"))) {
            if (this.getText().length === 0 && this.onCtrlD) {
                this.onCtrlD();
            }
            return;
        }
        super.handleInput(data);
    }
}
exports.CustomEditor = CustomEditor;
