// Athena's play along: the sustain pedal (CC64) and the held notes with their velocity. Pure: node can test it.
// A note-off under the pedal does not release the note; it stays held until the pedal goes up.
// A note struck again while it is held keeps its place in the list, with its new velocity.
(function (root) {
  'use strict';
  var Sustain = {};
  Sustain.PEDAL = 64;                 // control change 64: value 64 or more is down, below 64 is up

  // one player's keys: each entry is { note, vel, down }; down = the key is still pressed
  Sustain.Keys = function () { this.reset(); };
  Sustain.Keys.prototype.reset = function () { this.list = []; this.pedalDown = false; };
  Sustain.Keys.prototype.find = function (note) {
    for (var i = 0; i < this.list.length; i++) if (this.list[i].note === note) return this.list[i];
    return null;
  };
  Sustain.Keys.prototype.noteOn = function (note, vel) {
    var e = this.find(note);
    if (e) { e.vel = vel; e.down = true; }
    else this.list.push({ note: note, vel: vel, down: true });
  };
  Sustain.Keys.prototype.noteOff = function (note) {
    var e = this.find(note);
    if (!e) return;
    e.down = false;
    if (!this.pedalDown) this.list = this.list.filter(function (x) { return x !== e; });   // the pedal keeps it
  };
  // the pedal: when it goes up, every note whose key was let go is released
  Sustain.Keys.prototype.pedal = function (down) {
    this.pedalDown = !!down;
    if (!this.pedalDown) this.list = this.list.filter(function (e) { return e.down; });
  };
  // one MIDI message: [status, data1, data2]. Returns the notes held now.
  Sustain.Keys.prototype.feed = function (d) {
    var cmd = d[0] & 0xf0, note = d[1], vel = d[2];
    if (cmd === 0x90 && vel > 0) this.noteOn(note, vel);
    else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) this.noteOff(note);
    else if (cmd === 0xB0 && note === Sustain.PEDAL) this.pedal(vel >= 64);
    return this.notes();
  };
  // the notes held now (sounding: key down, or sustained by the pedal), in the order they were struck
  Sustain.Keys.prototype.notes = function () { return this.list.map(function (e) { return e.note; }); };
  // the velocity of a held note (1 to 127), or 0 when it is not held
  Sustain.Keys.prototype.velocity = function (note) { var e = this.find(note); return e ? e.vel : 0; };
  // a held note whose key was let go, kept only by the pedal
  Sustain.Keys.prototype.sustained = function (note) { var e = this.find(note); return !!e && !e.down; };

  if (typeof module !== 'undefined' && module.exports) module.exports = Sustain; else root.Sustain = Sustain;
})(typeof window !== 'undefined' ? window : globalThis);
