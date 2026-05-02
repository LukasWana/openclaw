"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emitDoctorNotes = emitDoctorNotes;
function emitDoctorNotes(params) {
    for (const change of params.changeNotes ?? []) {
        params.note(change, "Doctor changes");
    }
    for (const warning of params.warningNotes ?? []) {
        params.note(warning, "Doctor warnings");
    }
}
