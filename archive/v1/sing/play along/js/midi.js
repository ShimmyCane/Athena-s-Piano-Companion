// Athena's play along: MIDI in and out, and the virtual test device. Own code.
// Input: a real keyboard (Web MIDI), the on-screen virtual keys, or a MIDI file played as if a keyboard were playing it.
// Every input goes through _feed, so the rest of the page cannot tell them apart.
// Output: sound from this device (the page's own tones, to the chosen audio output), or MIDI out to a synth (Web MIDI).
(function () {
  'use strict';
  var M = window.PlayMidi = {
    supported: !!navigator.requestMIDIAccess, access: null, inputs: [], outputs: [], outPort: null,
    held: [], last: null, status: 'off', name: '', onchange: null, outOn: false, fileTimers: [], soundOn: {},
    keys: new window.Sustain.Keys(), pedalDown: false, onpedal: null     // keys: the held notes with velocity, the sustain pedal (sustain.js)
  };

  // ---- a real device (Web MIDI)
  M.connect = function () {
    if (!M.supported) return Promise.reject(new Error('This browser cannot read MIDI. iPhone and iPad Safari cannot; try Chrome on a computer or the Web MIDI Browser app.'));
    return navigator.requestMIDIAccess({ sysex: false }).then(function (acc) {
      M.access = acc; acc.onstatechange = refresh; refresh();
      return M.inputs.length;
    });
  };
  function refresh() {
    var before = M.inputs.length;
    M.inputs = []; M.outputs = [];
    if (M.access) {
      M.access.inputs.forEach(function (inp) { M.inputs.push(inp); inp.onmidimessage = onMsg; });
      M.access.outputs.forEach(function (o) { M.outputs.push(o); });
      if (!M.outPort && M.outputs.length) M.outPort = M.outputs[0];
    }
    if (M.inputs.length !== before) { M.keys.reset(); M.pedalDown = false; M.held = []; M.last = null; }   // a note-off from a device that went away never comes: forget its notes and pedal
    M.name = M.inputs.length ? M.inputs[0].name : (M.status === 'virtual' ? 'test device' : '');
    if (M.inputs.length) M.status = 'connected';
    else if (M.status !== 'virtual') M.status = 'none';
    if (M.onchange) M.onchange();
  }
  // several devices: only the chosen one counts (all of them, when none is chosen)
  M.chosen = null;
  M.chooseInput = function (id) { M.chosen = id || null; };
  M.onNoteOn = null;
  function onMsg(ev) { if (M.chosen && ev.target && ev.target.id !== M.chosen) return; M._feed(ev.data); }

  // ---- the one input path: a MIDI message [status, note, velocity]
  M._feed = function (d) {
    var cmd = d[0] & 0xf0, note = d[1], vel = d[2];
    var isOn = cmd === 0x90 && vel > 0, isOff = cmd === 0x80 || (cmd === 0x90 && vel === 0);
    var isPedal = cmd === 0xB0 && note === window.Sustain.PEDAL;
    if (!isOn && !isOff && !isPedal) return;
    var wasDown = M.pedalDown;
    M.keys.feed(d);                                   // a note-off under the pedal leaves the note held
    M.pedalDown = M.keys.pedalDown;
    M.held = M.keys.notes();
    if (isOn) { M.last = note; if (M.onNoteOn) M.onNoteOn(note); }
    else if (M.last != null && M.held.indexOf(M.last) < 0) M.last = M.held.length ? M.held[M.held.length - 1] : null;
    M.soundRelease();                                 // tones of notes that are no longer held stop
    if (M.pedalDown !== wasDown && M.onpedal) M.onpedal();
  };
  // every key held now, as MIDI numbers (a chord is several)
  M.notes = function () { return M.held.slice(); };
  // the velocity (1 to 127) of a held note, or 0
  M.velocity = function (note) { return M.keys.velocity(note); };
  // the note being played now, as a pitch: { hz, clarity } or null
  M.pitch = function () { return M.last == null ? null : { hz: 440 * Math.pow(2, (M.last - 69) / 12), clarity: 1 }; };

  // ---- the virtual test device: on-screen keys, and MIDI files
  M.virtualDown = function (note) { M.status = M.status === 'connected' ? 'connected' : 'virtual'; M.name = M.name || 'test device'; M._feed([0x90, note, 100]); M.sendOut([0x90, note, 100]); M.soundDown(note, 100); };
  M.virtualUp = function (note) { M._feed([0x80, note, 0]); M.sendOut([0x80, note, 0]); };
  // the test pedal: a toggle; sends CC64 down (127) or up (0)
  M.virtualPedal = function (down) {
    M.status = M.status === 'connected' ? 'connected' : 'virtual'; M.name = M.name || 'test device';
    var m = [0xB0, window.Sustain.PEDAL, down ? 127 : 0];
    M._feed(m); M.sendOut(m);
  };

  M.parseSMF = function (buf) { return Smf.parse(buf); };
  // play a MIDI file as a keyboard would: every note goes through the same input path (and the output chosen)
  M.playFile = function (buf) {
    M.stopFile();
    var ev = M.parseSMF(buf);
    M.status = M.status === 'connected' ? 'connected' : 'virtual'; M.name = M.name || 'test device';
    M.fileTimers = ev.map(function (e) {
      return setTimeout(function () {
        M._feed([e.on ? 0x90 : 0x80, e.note, e.on ? e.vel : 0]);
        M.sendOut([e.on ? 0x90 : 0x80, e.note, e.on ? e.vel : 0]);
        if (e.on) M.soundDown(e.note, e.vel);
      }, e.t * 1000);
    });
    return ev.length ? ev[ev.length - 1].t : 0;
  };
  M.stopFile = function () {
    M.fileTimers.forEach(clearTimeout); M.fileTimers = [];
    Object.keys(M.soundOn).forEach(function (n) { M.soundUp(+n); });
    M.keys.reset(); M.pedalDown = false; M.held = []; M.last = null;
  };

  // ---- output: MIDI out (a synth), or sound from this device through the chosen audio output
  M.sendOut = function (bytes) { if (M.outOn && M.outPort) { try { M.outPort.send(bytes); } catch (e) { /* the synth is gone */ } } };
  // loudness follows the velocity: 100 is the level it was before velocity (0.25); 127 is louder, 40 softer
  M.soundDown = function (note, vel) {
    if (M.outOn || !M.soundEnabled || !window.PlayVoice || !PlayVoice.ctx) return;
    if (M.soundOn[note]) return;
    var c = PlayVoice.ctx, o = c.createOscillator(), g = c.createGain();
    var amp = 0.25 * Math.max(0.05, Math.min(127, vel || 100) / 100);
    o.type = 'triangle'; o.frequency.value = 440 * Math.pow(2, (note - 69) / 12);
    g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(amp, c.currentTime + 0.02);
    o.connect(g); g.connect(M.outGain || c.destination); o.start();
    M.soundOn[note] = { o: o, g: g };
  };
  M.soundUp = function (note) {
    var s = M.soundOn[note]; if (!s) return; delete M.soundOn[note];
    var c = PlayVoice.ctx; s.g.gain.setTargetAtTime(0.0001, c.currentTime, 0.03); s.o.stop(c.currentTime + 0.2);
  };
  // stop the tone of every note that is no longer held (a note under the pedal keeps sounding)
  M.soundRelease = function () {
    Object.keys(M.soundOn).forEach(function (n) { if (M.held.indexOf(+n) < 0) M.soundUp(+n); });
  };
  // audio output choice: the device list (where the browser can choose one), and the chosen one
  M.audioOutputs = function () {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return Promise.resolve([]);
    return navigator.mediaDevices.enumerateDevices().then(function (list) { return list.filter(function (x) { return x.kind === 'audiooutput'; }); });
  };
  M.canChooseAudioOutput = function () { return !!(window.AudioContext && AudioContext.prototype.setSinkId); };
  M.chooseAudioOutput = function (id) {
    if (!window.PlayVoice || !PlayVoice.ensure) return Promise.resolve();
    var c = PlayVoice.ensure();
    if (!c.setSinkId) return Promise.reject(new Error('This browser cannot choose the audio output.'));
    return c.setSinkId(id || '');
  };
  M.soundEnabled = true;
})();
