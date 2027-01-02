// A MIDI keyboard as the ear, in place of the microphone (Web MIDI: Chrome and Edge on a computer or Android).
// The keys pressed are turned into sound inside the page and fed to Listen exactly as microphone sound is, so
// takes, pauses, stop notes and the library work the same. Nothing plays through the speakers: the piano does that.
(function () {
  'use strict';
  var h = PC.h, BLOCK = 2048, PEDAL = 64;
  var M = window.MidiIn = { supported: !!navigator.requestMIDIAccess, names: [], last: '', status: '' };
  var access = null, timer = null, sr = 44100, t0 = 0, done = 0, voices = [], held = {}, rung = {}, pedal = false, running = false;
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  function say(text) { M.status = text; PC.emit('midi', M); }
  function describe() {
    if (!M.names.length) return say('No MIDI keyboard found. Plug it in and switch it on.');
    say('Connected: ' + M.names.join(', ') + (M.last ? '\nLast note heard: ' + M.last : '\nPress a key to test it.'));
  }

  // the notes sounding now: keys held down, and keys let go while the pedal holds them
  function tell(struck) {
    var on = {}; Object.keys(held).concat(Object.keys(rung)).forEach(function (n) { on[n] = true; });
    PC.emit('midiheld', Object.keys(on).map(Number), struck);
  }
  // where a take can be played back to (the piano, if it takes MIDI in)
  M.outputs = function () {
    var list = [];
    if (access) access.outputs.forEach(function (o) { if (o.state !== 'disconnected') list.push(o); });
    return list;
  };

  function bind() {
    M.names = [];
    access.inputs.forEach(function (inp) {
      if (inp.state === 'disconnected') return;
      M.names.push(inp.name || 'MIDI keyboard'); inp.onmidimessage = onMessage;
    });
    if (!M.names.length) release(true);                      // unplugged: its note-offs will never arrive
    describe();
  }
  // Ask the browser for the keyboard. Rejects with words that can be shown to the player.
  M.connect = function () {
    if (!M.supported) { say('This browser cannot read MIDI. Use Chrome or Edge on the laptop.'); return Promise.reject(new Error(M.status)); }
    if (access) { bind(); return Promise.resolve(M.names.length); }
    return navigator.requestMIDIAccess({ sysex: false }).then(function (a) {
      access = a; a.onstatechange = bind; bind(); return M.names.length;
    }, function (e) {
      say('The browser did not allow MIDI. Allow it in the site settings (the icon left of the address), then reload.');
      var err = new Error(M.status); err.name = e && e.name; throw err;
    });
  };

  // ---- the sound: a few harmonics that fade like a piano string
  function release(all) {
    if (all) { held = {}; rung = {}; pedal = false; tell(); }
    voices.forEach(function (v) { if (all || (!held[v.midi] && !pedal)) v.off = true; });
  }
  function render(n) {
    var out = new Float32Array(n);
    voices = voices.filter(function (v) {
      var step = 2 * Math.PI * 440 * Math.pow(2, (v.midi - 69) / 12) / sr, fade = Math.exp(-1 / (1.5 * sr)), damp = Math.exp(-1 / (0.08 * sr));
      for (var i = 0; i < n; i++) {
        var attack = Math.min(1, v.age++ / (0.005 * sr));
        v.amp *= v.off ? damp : fade;
        out[i] += v.amp * attack * (Math.sin(v.phase) + 0.35 * Math.sin(2 * v.phase) + 0.12 * Math.sin(3 * v.phase));
        v.phase += step;
      }
      return v.amp > 0.0005;
    });
    return out;
  }
  // make the sound up to "now" on the audio clock; called on a timer and before every key event
  function pump() {
    if (!running) return;
    var want = Math.floor((PC.ctx().currentTime - t0) * sr);
    while (want - done >= BLOCK) { done += BLOCK; window.Listen.feed(render(BLOCK)); }
    if (want > done) { var n = want - done; done = want; window.Listen.feed(render(n)); }
  }

  function onMessage(ev) {
    var d = ev.data, cmd = d[0] & 0xf0, note = d[1], vel = d[2];
    var on = cmd === 0x90 && vel > 0, off = cmd === 0x80 || (cmd === 0x90 && vel === 0), ped = cmd === 0xb0 && note === PEDAL;
    if (!on && !off && !ped) return;                         // clock, active sensing and the like
    pump();
    if (ped) { pedal = vel >= 64; if (!pedal) rung = {}; release(); tell(); return; }
    if (off) { delete held[note]; if (pedal) rung[note] = true; release(); tell(); return; }
    held[note] = true; delete rung[note];
    voices.forEach(function (v) { if (v.midi === note) v.off = true; });
    voices.push({ midi: note, amp: 0.05 + 0.2 * vel / 127, age: 0, phase: 0, off: false });
    M.last = NAMES[note % 12] + (Math.floor(note / 12) - 1); describe();
    if (running) window.Listen.note(note);
    tell(note);
  }

  M.start = function () {
    return M.connect().then(function (count) {
      if (!count) throw new Error(M.status);
      var c = PC.ctx(); sr = c.sampleRate; window.Listen.sr = sr; t0 = c.currentTime; done = 0;
      release(true); voices = []; running = true;
      clearInterval(timer); timer = setInterval(pump, 25);
    });
  };
  M.stop = function () { running = false; clearInterval(timer); release(true); voices = []; };

  // ---- the ⚙️ control: microphone or MIDI keyboard, with a live line that shows the keyboard is heard
  M.control = function (onChange) {
    var line = h('div', { 'class': 'hint midiStatus', 'aria-live': 'polite' });
    line.style.whiteSpace = 'pre-line';
    function paint() {
      var midi = PC.settings.input === 'midi';
      line.hidden = !midi; line.textContent = M.status || 'Looking for the keyboard…';
    }
    var pick = Chrome.seg('input', [{ v: 'mic', label: '🎤 Microphone' }, { v: 'midi', label: '🎹 MIDI keyboard' }], '', function (v) {
      if (v === 'midi') M.connect().catch(function (e) { PC.err('MIDI', e); });
      paint(); if (onChange) onChange(v);
    });
    PC.on('midi', paint); paint();
    if (PC.settings.input === 'midi') M.connect().catch(function (e) { PC.err('MIDI', e); });
    return [h('div', { 'class': 'row' }, [h('span', {}, ['Listen with', h('small', { text: 'A digital piano plugged into the computer can be heard over MIDI. Takes then use a piano sound made by the page.' })])]), pick, line];
  };
})();
