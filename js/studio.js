// Athena's studio: record a take from a MIDI keyboard, reshape it on a piano roll, play it back, and download it as a MIDI
// file. Notes are { midi, start, dur } in seconds (the same as the play along files). Kept on this device only (localStorage).
// The same take can be seen as a waterfall, a note grid and a score; one bar can be played again and compared (A/B).
// It lives on the Play along page (play.html); keys come from MidiIn (midiin.js), and playback can go back to the piano.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById('st-' + id); };
  var root = document.getElementById('studio'), prevHeld = [], timers = [], sounding = {}, outName = '';
  var KEY = 'athena_studio_take', PXS = 90, ROW = 14, KEEP = 'athena_studio_undo', LIB = 'athena_studio_library';
  var BLUE = '#1f5fd6';
  var COL = { note: '#ffd0b5', sel: '#ff9e8a', edge: '#2f2d3d', line: '#e7dfd0', c: '#b9ad98' };
  var st = { notes: [], bpm: 100, grid: 0.25, sel: -1, drag: null, rec: null, ctx: null, master: null, raf: 0, playing: false, t0: 0, endAt: 0, id: null, undos: [], redos: [],
    bar: -1, name: '', loop: false, barEnd: 0, restSel: false, restHits: [], again: false, check: false, marks: {}, sheet: null, spot: null, punch: null, alt: null, ghost: null, view: { wf: false, roll: true, score: true } };
  var cv = $('roll'), g = cv.getContext('2d');

  function say(t) { $('msg').textContent = t || ''; }
  function beat() { return 60 / st.bpm; }
  function gridSec() { return st.grid > 0 ? st.grid * beat() : 0; }
  function snap(t) { var q = gridSec(); return Math.max(0, q ? Math.round(t / q) * q : t); }
  function lengthOf(notes) { var e = 0; notes.forEach(function (n) { e = Math.max(e, n.start + n.dur); }); return e; }
  // bars are four beats at the tempo shown; a note a hair early (an eighth of a beat) still belongs to the bar it leads
  function barSec() { return 4 * beat(); }
  function barOf(n) { return Math.floor((n.start + beat() / 8) / barSec()); }

  // the chosen bars run from st.bar to st.barEnd
  function inSel(i) { return st.bar >= 0 && i >= st.bar && i <= st.barEnd; }
  function selLen() { return (st.barEnd - st.bar + 1) * barSec(); }
  function barsText(a, b) { return a === b ? 'bar ' + (a + 1) : 'bars ' + (a + 1) + ' to ' + (b + 1); }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  // ---- autosave: every change is kept on this device at once, with steps to go back and forward
  function read(key, other) { try { return JSON.parse(localStorage.getItem(key)) || other; } catch (e) { return other; } }
  function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } }
  function lib() { return read(LIB, []); }
  function content() { return { name: st.name, notes: st.notes, bpm: st.bpm, grid: st.grid }; }
  function clock(t) { var d = new Date(t); return d.getDate() + '/' + (d.getMonth() + 1) + ' ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function save() {
    var now = Date.now(), ok = write(KEY, Object.assign({ id: st.id }, content()));
    if (st.id) {   // a take saved under a name follows along
      var list = lib(), entry = list.filter(function (e) { return e.id === st.id; })[0];
      if (entry) { Object.assign(entry, content(), { savedAt: now }); ok = write(LIB, list) && ok; }
    }
    $('saved').textContent = ok ? '✓ Saved automatically ' + clock(now) : '⚠ Not saved: this browser’s storage is full or off. Download the MIDI.';
  }
  function fill(o) {
    st.notes = o.notes || []; st.name = o.name || ''; st.bpm = o.bpm || 100; st.grid = o.grid != null ? o.grid : 0.25;
    $('name').value = st.name; $('bpm').value = st.bpm; $('grid').value = String(st.grid);
  }
  function load() {
    var o = read(KEY, null), h = read(KEEP, null);
    if (o && Array.isArray(o.notes)) { st.id = o.id || null; fill(o); } else fill({});
    if (h && h.id === st.id) { st.undos = h.undo || []; st.redos = h.redo || []; }
    var month = Date.now() - 30 * 864e5, list = lib();   // deleted takes are kept 30 days
    write(LIB, list.filter(function (e) { return !e.deletedAt || e.deletedAt > month; }));
    history();
  }
  function history() {
    $('undo').disabled = !st.undos.length; $('redo').disabled = !st.redos.length;
    if (!write(KEEP, { id: st.id, undo: st.undos, redo: st.redos })) write(KEEP, { id: st.id, undo: st.undos.slice(-5), redo: [] });
  }
  // call with the notes as they were before a change
  function remember(before) {
    if (st.undos[st.undos.length - 1] !== before) st.undos.push(before);
    if (st.undos.length > 60) st.undos.shift();
    st.redos = []; st.alt = null; history();
  }
  function checkpoint() { remember(JSON.stringify(st.notes)); }
  function step(from, to, word) {
    if (st.rec || st.punch) return;
    var now = JSON.stringify(st.notes), was = from.pop();
    while (was === now && from.length) was = from.pop();
    if (was === undefined || was === now) { history(); return; }
    stopPlay(); to.push(now); st.notes = JSON.parse(was); st.sel = -1; st.alt = null; history(); save(); draw(); say(word);
  }
  function undo() { step(st.undos, st.redos, 'Went back one step.'); }
  function redo() { step(st.redos, st.undos, 'Went forward one step.'); }
  $('undo').onclick = undo;
  $('redo').onclick = redo;

  // ---- takes saved under their own names
  function newId() { return 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function add(name) {
    var list = lib(), id = newId();
    list.unshift(Object.assign({ id: id }, content(), { name: name, savedAt: Date.now() }));
    return write(LIB, list) ? id : null;
  }
  // before another take takes its place, one that was never saved is put on the list
  function keep() { if (!st.id && st.notes.length) add(st.name || 'Untitled ' + clock(Date.now())); }
  function switchTo(id, o, note) {
    stopPunch(true); stopPlay(); st.id = id; st.undos = []; st.redos = []; st.sel = -1; st.bar = -1; st.loop = false; st.alt = null;
    fill(o); history(); save(); listTakes(); draw(); say(note);
  }
  function saveAs() {
    if (st.rec) return;
    if (!st.notes.length) return say('Nothing to save yet.');
    var name = window.prompt('Save a copy as:', st.name || 'My song');
    if (name === null || !name.trim()) return;
    var was = st.name; st.name = name.trim().slice(0, 60);
    var id = add(st.name);
    if (!id) { st.name = was; return say('This browser’s storage is full, so it was not saved. Download the MIDI instead.'); }
    st.id = id; $('name').value = st.name; history(); save(); listTakes(); say('Saved as “' + st.name + '”. Changes now go to this one.');
  }
  $('saveAs').onclick = saveAs;
  $('new').onclick = function () {
    if (st.rec) return;
    keep(); switchTo(null, { bpm: st.bpm, grid: st.grid }, 'A new, empty take. The one before is in Saved takes.');
  };
  function listTakes() {
    var box = $('takes'); box.textContent = '';
    function button(row, text, act) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = text; b.onclick = act; row.appendChild(b); }
    function mark(id, when) { var list = lib(); list.forEach(function (e) { if (e.id === id) e.deletedAt = when; }); write(LIB, list); }
    lib().forEach(function (e) {
      var row = document.createElement('div'), label = document.createElement('span');
      row.className = 'takeRow'; label.textContent = (e.id === st.id ? '● ' : '') + e.name + ' · ' + (e.deletedAt ? 'deleted' : clock(e.savedAt)); row.appendChild(label);
      if (e.deletedAt) button(row, 'Bring back', function () { mark(e.id, 0); listTakes(); });
      else {
        if (e.id !== st.id) button(row, 'Open', function () { keep(); switchTo(e.id, e, 'Opened “' + e.name + '”.'); });
        button(row, '🗑', function () {
          mark(e.id, Date.now()); if (e.id === st.id) { st.id = null; save(); history(); } listTakes();
          say('“' + e.name + '” deleted. It can be brought back for 30 days.');
        });
      }
      box.appendChild(row);
    });
  }

  // ---- the keyboard: MidiIn says which notes are sounding after every key and pedal message
  PC.on('midiheld', function (after, struck) {
    var before = prevHeld; prevHeld = after;
    if (st.punch) return punchInput(before, after, struck);
    if (!st.rec) return;
    var fresh = after.filter(function (n) { return before.indexOf(n) < 0 || n === struck; });
    if (st.rec.t0 === null) { if (!fresh.length) return; st.rec.t0 = performance.now(); }
    var now = recNow();
    fresh.forEach(function (n) { if (st.rec.open[n] !== undefined) closeNote(n, now); st.rec.open[n] = now; });
    before.forEach(function (n) { if (after.indexOf(n) < 0 && st.rec.open[n] !== undefined) closeNote(n, now); });
  });
  // a take starts after the notes already there, so a second recording never lands on the first
  function closeNote(n, end) {
    var s = st.rec.open[n]; delete st.rec.open[n];
    if (end - s > 0.02) st.rec.notes.push({ midi: n, start: st.rec.offset + s, dur: end - s });
  }
  function recNow() { return st.rec.t0 === null ? 0 : (performance.now() - st.rec.t0) / 1000; }
  // the notes to draw: the take so far, plus what is recorded and still held (so they show as they are played)
  function viewNotes() {
    if (!st.rec) return st.notes;
    var now = recNow(), live = st.rec.notes.slice();
    Object.keys(st.rec.open).forEach(function (k) { live.push({ midi: +k, start: st.rec.offset + st.rec.open[k], dur: Math.max(0.05, now - st.rec.open[k]) }); });
    return st.notes.concat(live);
  }
  function recTick() {
    if (!st.rec) return;
    draw(st.rec.offset + recNow());
    $('count').textContent = st.rec.t0 === null ? 'Waiting for your first note…' : 'Recording ' + Math.round(recNow()) + ' s';
    st.rec.raf = requestAnimationFrame(recTick);
  }
  function connect() {
    return MidiIn.connect().catch(function (e) { PC.err('MIDI', e); });
  }
  $('connect').onclick = connect;

  // ---- where playback sounds: this computer, or a MIDI output (the piano)
  function outputs() {
    var sel = $('out'), list = MidiIn.outputs(), key = list.map(function (o) { return o.name; }).join('|');
    if (sel.dataset.key === key && sel.options.length) return;   // every key press says so: leave an open list alone
    sel.dataset.key = key; sel.textContent = '';
    [{ name: '', label: '🔈 This computer' }].concat(list.map(function (o) { return { name: o.name, label: '🎹 ' + o.name }; })).forEach(function (o) {
      var op = document.createElement('option'); op.value = o.name; op.textContent = o.label; sel.appendChild(op);
    });
    sel.value = list.some(function (o) { return o.name === outName; }) ? outName : '';
    $('outHint').textContent = list.length ? '' : 'Connect the keyboard to see whether it can play notes back.';
  }
  function midiOut() { return outName ? MidiIn.outputs().filter(function (o) { return o.name === outName; })[0] : null; }
  $('out').onchange = function (e) {
    stopPlay(); outName = e.target.value;
    try { localStorage.setItem('athena_studio_out', outName); } catch (err) { /* not kept */ }
  };
  try { outName = localStorage.getItem('athena_studio_out') || ''; } catch (e) { /* default */ }
  PC.on('midi', function (m) { $('dev').textContent = m.status; outputs(); });

  $('rec').onclick = function () {
    if (st.rec) return stopRec();
    stopPunch(true); stopPlay(); connect();
    checkpoint(); st.sel = -1;
    st.rec = { t0: null, open: {}, notes: [], offset: lengthOf(st.notes) };
    $('rec').textContent = '⏹ Stop recording'; say('Recording starts with your first note. Press Stop when you are done.');
    recTick();
  };
  function stopRec() {
    var r = st.rec, now = recNow();
    Object.keys(r.open).forEach(function (n) { closeNote(+n, now); });
    if (r.raf) cancelAnimationFrame(r.raf);
    st.rec = null;
    $('rec').textContent = '⏺ Record'; $('count').textContent = '';
    if (!r.notes.length) { say('Nothing was played. Undo brings back the old take.'); return; }
    st.notes = st.notes.concat(r.notes);
    st.notes.forEach(function (n) { n.start = Math.round(n.start * 1000) / 1000; });
    save(); draw(); sc.parentNode.scrollTop = 0; listTakes();
    say(r.notes.length + (r.notes.length === 1 ? ' note' : ' notes') + ' recorded. Name the take, then reshape it here.');
  }

  // ---- playback (the page's own tones)
  function ensure() {
    if (!st.ctx) { var C = window.AudioContext || window.webkitAudioContext; st.ctx = new C(); st.master = st.ctx.createGain(); st.master.gain.value = 0.5; st.master.connect(st.ctx.destination); }
    if (st.ctx.state !== 'running') st.ctx.resume();
    return st.ctx;
  }
  function tone(t, hz, dur) {
    var o = st.ctx.createOscillator(), e = st.ctx.createGain();
    o.type = 'triangle'; o.frequency.value = hz;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    e.gain.setValueAtTime(0.35, t + Math.max(0.03, dur - 0.05)); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e); e.connect(st.master); o.start(t); o.stop(t + dur + 0.05);
  }
  function send(o, bytes) { try { o.send(bytes); } catch (e) { /* unplugged */ } }
  function sendNote(o, midi, from, to) {
    var c = st.ctx, wait = function (t) { return Math.max(0, (t - c.currentTime) * 1000); };
    timers.push(setTimeout(function () { send(o, [0x90, midi, 80]); sounding[midi] = o; }, wait(from)));
    timers.push(setTimeout(function () { send(o, [0x80, midi, 0]); delete sounding[midi]; }, wait(to) - 8));   // off just before a repeat
  }
  function hush() {
    timers.forEach(clearTimeout); timers = [];
    Object.keys(sounding).forEach(function (n) { send(sounding[n], [0x80, +n, 0]); }); sounding = {};
    if (st.ctx) { try { st.master.disconnect(); } catch (e) { /* gone */ } st.master = st.ctx.createGain(); st.master.gain.value = 0.5; st.master.connect(st.ctx.destination); }
  }
  function stopPlay() {
    st.playing = false; st.again = false; st.ghost = null; if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0;
    hush(); draw();
  }
  // play notes between two times (seconds into the take)
  function playSpan(notes, from, to, again) {
    var c = ensure(), o = midiOut();
    if (outName && !o) say('The MIDI output is not connected, so this plays on the computer.');
    st.t0 = c.currentTime + 0.1 - from;
    notes.forEach(function (n) {
      var a = Math.max(n.start, from), b = Math.min(n.start + n.dur, to);
      if (b - a <= 0.01) return;
      if (o) sendNote(o, n.midi, st.t0 + a, st.t0 + b); else tone(st.t0 + a, 440 * Math.pow(2, (n.midi - 69) / 12), b - a);
    });
    st.again = !!again; st.endAt = st.t0 + to + (again ? 0 : 0.3); st.playing = true;
    tick();
  }
  // Play back runs to the end of the take. With Loop on, it goes round the chosen bars until Stop.
  function play() {
    if (st.rec) stopRec();
    stopPunch(true);
    if (!st.notes.length) return say('Nothing to play yet. Record, or open a MIDI file.');
    stopPlay();
    if (st.loop && st.bar >= 0) playLoop(); else playSpan(st.notes, 0, lengthOf(st.notes));
  }
  function playLoop() {
    var from = st.bar * barSec();
    playSpan(st.notes, from, from + selLen(), true);
  }
  function playFrom() {
    if (st.bar < 0 || st.rec) return;
    stopPunch(true); stopPlay();
    if (st.loop) playLoop(); else playSpan(st.notes, st.bar * barSec(), lengthOf(st.notes));
  }
  function tick() {
    if (!st.playing) return;
    var now = st.ctx.currentTime;
    if (now > st.endAt) {
      if (st.again && st.loop && st.bar >= 0) playLoop(); else stopPlay();
      return;
    }
    draw(Math.max(0, now - st.t0));
    st.raf = requestAnimationFrame(tick);
  }
  $('play').onclick = play;
  $('stop').onclick = function () { if (st.rec) stopRec(); stopPunch(true); stopPlay(); };

  // ---- one bar: hear it, play it again, compare A (now) with B (the new take), keep one
  function click(t, high) {
    var o = st.ctx.createOscillator(), e = st.ctx.createGain();
    o.frequency.value = high ? 1500 : 1000;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.3, t + 0.005); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(e); e.connect(st.master); o.start(t); o.stop(t + 0.1);
  }
  // extend: take the chosen run of bars out to this one (Shift + tap; the "to" list does the same by touch)
  function selectBar(i, extend) {
    if (st.rec) return;
    stopPunch(true); if (st.ghost) stopPlay();   // choosing a bar never stops the take playing
    if (extend && st.bar >= 0) { if (i < st.bar) st.bar = i; else st.barEnd = i; }
    else { st.bar = i; st.barEnd = i; }
    if (st.alt && (st.alt.bar !== st.bar || st.alt.end !== st.barEnd)) st.alt = null;
    draw();
  }
  function playBars(which) {
    if (st.bar < 0 || st.rec) return;
    stopPunch(true); stopPlay();
    var from = st.bar * barSec(), notes = st.notes;
    if (which === 'b') { if (!st.alt) return; notes = st.alt.notes; st.ghost = st.alt.notes; }
    playSpan(notes, from, from + selLen());
  }
  function startPunch() {
    if (st.bar < 0 || st.rec) return;
    stopPlay(); stopPunch(true); connect();
    var c = ensure(), b = beat(), lead = 4 * b, i;
    st.alt = null; st.sel = -1;
    st.punch = { bar: st.bar, end: st.barEnd, len: selLen(), t0: performance.now() + (lead + 0.1) * 1000, open: {}, notes: [], raf: 0 };
    for (i = 0; i < 8; i++) click(c.currentTime + 0.1 + i * b, i % 4 === 0);
    say('Listen to four clicks, then play ' + barsText(st.bar, st.barEnd) + ' again.');
    punchTick();
  }
  function punchNow() { return (performance.now() - st.punch.t0) / 1000; }
  function punchInput(before, after, struck) {
    var p = st.punch, now = punchNow();
    after.forEach(function (n) {
      if ((before.indexOf(n) < 0 || n === struck) && now > -beat() / 2 && now < p.len - 0.05) { if (p.open[n] !== undefined) closePunch(n, now); p.open[n] = Math.max(0, now); }
    });
    before.forEach(function (n) { if (after.indexOf(n) < 0 && p.open[n] !== undefined) closePunch(n, now); });
  }
  function closePunch(n, end) {
    var p = st.punch, s = p.open[n]; delete p.open[n];
    var e = Math.min(p.len, end);
    if (e - s > 0.02) p.notes.push({ midi: n, start: p.bar * barSec() + s, dur: e - s });
  }
  function punchTick() {
    if (!st.punch) return;
    var now = punchNow();
    if (now >= st.punch.len) return stopPunch(false);
    $('count').textContent = now < 0 ? 'Count in: ' + Math.min(4, Math.ceil(-now / beat())) : 'Play now';
    st.ghost = st.punch.notes.concat(Object.keys(st.punch.open).map(function (k) {
      return { midi: +k, start: st.punch.bar * barSec() + st.punch.open[k], dur: Math.max(0.05, now - st.punch.open[k]) };
    }));
    draw(st.punch.bar * barSec() + Math.max(0, now));
    st.punch.raf = requestAnimationFrame(punchTick);
  }
  function stopPunch(cancel) {
    var p = st.punch; if (!p) return;
    if (!cancel) Object.keys(p.open).forEach(function (n) { closePunch(+n, p.len); });
    cancelAnimationFrame(p.raf); st.punch = null; st.ghost = null; $('count').textContent = '';
    if (cancel) hush();
    else if (p.notes.length) { st.alt = { bar: p.bar, end: p.end, notes: p.notes }; say('New take of ' + barsText(p.bar, p.end) + ' ready. Compare A and B, then choose.'); }
    else say('Nothing was played, so nothing changed.');
    draw();
  }
  function useB() {
    if (!st.alt) return;
    var alt = st.alt; stopPlay(); checkpoint();
    st.notes = st.notes.filter(function (n) { var i = barOf(n); return i < alt.bar || i > alt.end; }).concat(alt.notes);
    st.sel = -1; save(); draw(); say(cap(barsText(alt.bar, alt.end)) + ': the new take is in. Undo goes back.');
  }
    $('loop').onclick = function () {
    st.loop = !st.loop; draw();
    if (st.loop) { stopPlay(); playLoop(); } else st.again = false;
  };
  $('barTo').onchange = function (e) { e.target.blur(); st.barEnd = +e.target.value; st.alt = null; draw(); };
  $('barPlay').onclick = function () { playBars('a'); };
  $('barFrom').onclick = playFrom;
  // deleted bars go, and what came after them moves back to close the gap
  function delBars() {
    if (st.bar < 0 || st.rec) return;
    stopPunch(true); stopPlay(); checkpoint();
    var a = st.bar, b = st.barEnd, len = selLen(), from = a * barSec();
    st.notes = st.notes.filter(function (n) { return !inSel(barOf(n)); });
    st.notes.forEach(function (n) {
      if (barOf(n) > b) n.start = Math.max(0, Math.round((n.start - len) * 1000) / 1000);
      else if (n.start + n.dur > from) n.dur = Math.max(0.05, from - n.start);
    });
    st.sel = -1; st.bar = -1; st.loop = false; save(); draw(); say(cap(barsText(a, b)) + ' deleted. Undo brings ' + (a === b ? 'it' : 'them') + ' back.');
  }
  $('barDel').onclick = delBars;
  // edits to every note in the chosen bars
  function editBars(change, done) {
    if (st.bar < 0 || st.rec || st.punch) return;
    var notes = st.notes.filter(function (n) { return inSel(barOf(n)); });
    if (!notes.length) return say('There are no notes in ' + barsText(st.bar, st.barEnd) + '.');
    stopPlay(); var before = JSON.stringify(st.notes);
    change(notes);
    if (before === JSON.stringify(st.notes)) return say('Nothing to change there.');
    remember(before); st.sel = -1; save(); draw(); say(cap(barsText(st.bar, st.barEnd)) + ': ' + done + '. Undo goes back.');
  }
  function barsPitch(d) {
    editBars(function (notes) { notes.forEach(function (n) { n.midi = Math.max(0, Math.min(127, n.midi + d)); }); }, d > 0 ? 'one step higher' : 'one step lower');
  }
  $('barUp').onclick = function () { barsPitch(1); };
  $('barDown').onclick = function () { barsPitch(-1); };
  $('barEmpty').onclick = function () {
    editBars(function (notes) { st.notes = st.notes.filter(function (n) { return notes.indexOf(n) < 0; }); }, 'notes removed');
  };
  $('barRests').onclick = function () {
    editBars(function (notes) {
      notes.sort(function (a, b) { return a.start - b.start; }).forEach(function (n) { var g = gapBefore(n); if (g > 0.001) shiftFrom(n, -g); });
    }, 'rests deleted');
  };
  $('barRedo').onclick = startPunch;
  $('barA').onclick = function () { playBars('a'); };
  $('barB').onclick = function () { playBars('b'); };
  $('barUse').onclick = useB;
  $('barKeep').onclick = function () { stopPlay(); st.alt = null; draw(); say('Kept the original.'); };

  // the tools for the chosen bars and note (bars are chosen by clicking the sheet)
  function barCount() { return Math.max(st.notes.length || st.rec ? 1 : 0, Math.ceil(lengthOf(viewNotes()) / barSec() - 0.02)); }
  function panels() {
    var n = barCount();
    if (st.bar >= n) st.bar = -1;
    st.barEnd = Math.max(st.bar, Math.min(st.barEnd, n - 1));
    $('barHint').textContent = st.bar >= 0 ? '' : st.view.score ? 'Click a bar on the sheet to choose it. Shift + click another for a run of bars.' : 'Turn the Score sheet on (key 3) to choose bars.';
    $('barTools').hidden = st.bar < 0;
    $('loop').setAttribute('aria-pressed', String(st.loop));
    var to = $('barTo');
    if (st.bar >= 0) {
      var key = st.bar + ':' + n;
      if (to.dataset.key !== key) {
        to.dataset.key = key; to.textContent = '';
        for (var j = st.bar; j < n; j++) { var op = document.createElement('option'); op.value = j; op.textContent = 'Bar ' + (j + 1); to.appendChild(op); }
      }
      to.value = String(st.barEnd);
    }
    st.marks = st.check && !st.rec ? problems() : {};
    $('barName').textContent = st.bar < 0 ? '' : cap(barsText(st.bar, st.barEnd)) + ':';
    $('abTools').hidden = !(st.alt && st.alt.bar === st.bar && st.alt.end === st.barEnd);
    var note = st.rec ? null : st.notes[st.sel];
    // the note buttons are always there (only greyed), so choosing a note never moves the picture under a finger
    ['up', 'down', 'shorter', 'longer', 'restAdd', 'restLess', 'restMore', 'del'].forEach(function (id) { $(id).disabled = !note; });
    $('restDel').disabled = !note || gapBefore(note) < 0.001;
    var p = note ? st.marks[st.sel] : null;
    $('fix').disabled = !(p && p.fix); $('fix').textContent = '🔧 Fix' + (p && p.fix ? ': ' + NoteCheck.fixText(p.fix) : '');
    $('ignore').disabled = !(note && (p || note.ignore)); $('ignore').textContent = note && note.ignore ? '↩ Check this note again' : '👍 Ignore this one';
    listMarks();
    $('noteInfo').textContent = note ? nameOf(note.midi) + ' · ' + beatsText(note.dur) + ' long · rest before: ' + beatsText(gapBefore(note)) + (p ? ' · 🔵 ' + p.why : note.ignore ? ' · ignored' : '') : 'No note chosen.';
  }
  function nameOf(m) { return NoteCheck.name(m); }
  function beatsText(sec) { var b = Math.round(beatsOf(sec) * 100) / 100; return b + (b === 1 ? ' beat' : ' beats'); }

  // ---- what to show while recording and editing
  function showViews() {
    ['wf', 'roll', 'score'].forEach(function (k) {
      $('view-' + k).hidden = !st.view[k]; $('show-' + k).setAttribute('aria-pressed', String(!!st.view[k]));
    });
  }
  ['wf', 'roll', 'score'].forEach(function (k) {
    $('show-' + k).onclick = function () {
      st.view[k] = !st.view[k];
      if (!st.view.wf && !st.view.roll && !st.view.score) { st.view[k] = true; return say('At least one view stays on.'); }
      try { localStorage.setItem('athena_studio_view', JSON.stringify(st.view)); } catch (e) { /* not kept */ }
      showViews(); if (!st.rec && !st.punch) draw();
      this.blur && this.blur();
    };
  });
  try { var v = JSON.parse(localStorage.getItem('athena_studio_view') || 'null'); if (v && (v.wf || v.roll || v.score)) st.view = { wf: !!v.wf, roll: !!v.roll, score: !!v.score }; } catch (e) { /* default */ }

  // where the editing panels go on a wide screen: beside the sheet (right or left) or under it
  var layoutChoice = 'right';
  function place(where) {
    layoutChoice = where;
    root.classList.toggle('sideRight', where === 'right'); root.classList.toggle('sideLeft', where === 'left');
    ['right', 'left', 'below'].forEach(function (k) { $('side-' + k).setAttribute('aria-pressed', String(k === where)); });
  }
  ['right', 'left', 'below'].forEach(function (k) {
    $('side-' + k).onclick = function () {
      place(k); try { localStorage.setItem('athena_studio_layout', k); } catch (e) { /* not kept */ }
      draw(); this.blur();
    };
  });
  try { var side = localStorage.getItem('athena_studio_layout'); if (side === 'left' || side === 'below') layoutChoice = side; } catch (e) { /* default */ }
  place(layoutChoice);

  // ---- the waterfall: recorded notes fall from the top as you play; on playback they fall onto the keys
  var wf = $('wf'), wg = wf.getContext('2d'), WF = { H: 300, keys: 44, pps: 110 };
  function drawWaterfall(now) {
    var W = wf.parentNode.clientWidth, dpr = window.devicePixelRatio || 1, top = WF.H - WF.keys, lo = 48, hi = 83;
    var notes = viewNotes().concat(st.ghost || []);
    notes.forEach(function (n) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); });
    if (wf.width !== Math.round(W * dpr) || wf.height !== Math.round(WF.H * dpr)) { wf.width = Math.round(W * dpr); wf.height = Math.round(WF.H * dpr); }
    wg.setTransform(dpr, 0, 0, dpr, 0, 0); wg.fillStyle = '#2f2d3d'; wg.fillRect(0, 0, W, WF.H);
    var cw = W / (hi - lo + 1), live = !!st.rec, at = now !== undefined ? now : st.bar >= 0 ? st.bar * barSec() : 0, lit = {};
    if (live) at = st.rec.offset + recNow();
    notes.forEach(function (n) {
      var y0, y1;
      if (live) { y1 = (at - n.start) * WF.pps; y0 = (at - n.start - n.dur) * WF.pps; }
      else { y1 = top - (n.start - at) * WF.pps; y0 = top - (n.start + n.dur - at) * WF.pps; }
      if (n.start <= at + 0.02 && n.start + n.dur > at) lit[n.midi] = true;
      y0 = Math.max(0, y0); y1 = Math.min(top, y1); if (y1 <= y0) return;
      var fresh = !!st.ghost && st.ghost.indexOf(n) >= 0;
      wg.globalAlpha = !fresh && faded(barOf(n)) ? 0.3 : 1;
      wg.fillStyle = fresh ? '#7fd6a6' : '#ff9e8a';
      wg.fillRect((n.midi - lo) * cw + 1, y0, Math.max(2, cw - 2), y1 - y0);
      wg.globalAlpha = 1;
    });
    for (var m = lo; m <= hi; m++) {
      var black = [1, 3, 6, 8, 10].indexOf(m % 12) >= 0, x = (m - lo) * cw;
      wg.fillStyle = lit[m] ? '#ffe08a' : black ? '#55516b' : '#fffdf7'; wg.fillRect(x, top, cw - 1, WF.keys);
      if (m % 12 === 0) { wg.fillStyle = '#2f2d3d'; wg.font = '11px system-ui, sans-serif'; wg.fillText(nameOf(m), x + 2, WF.H - 6); }
    }
  }

  // ---- the piano roll
  function range() {
    var lo = 60, hi = 72;
    viewNotes().concat(st.ghost || []).forEach(function (n) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); });
    return { lo: Math.max(0, lo - 2), hi: Math.min(127, hi + 2) };
  }
  function layout() {
    var r = range(), end = Math.max(8, lengthOf(viewNotes()) + 2, barCount() * barSec(), st.rec ? st.rec.offset + recNow() + 2 : 0), W = Math.max(cv.parentNode.clientWidth, end * PXS);
    var H = (r.hi - r.lo + 1) * ROW;
    var dpr = sharp(W);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    return { r: r, W: W, H: H, dpr: dpr };
  }
  // a browser will not draw a canvas much over 32000 pixels wide, so a very long take is drawn a little less sharply
  function sharp(W) { return Math.min(window.devicePixelRatio || 1, 32000 / W); }
  // while recording or playing, turn the page along: keep the moving line in view
  function follow(canvas, x) {
    var box = canvas.parentNode;
    if (x > box.scrollLeft + box.clientWidth * 0.75 || x < box.scrollLeft) box.scrollLeft = x - box.clientWidth * 0.25;
  }
  function xOf(t) { return t * PXS; }
  function rowOf(m, L) { return (L.r.hi - m) * ROW; }
  function draw(now) {
    if (root.hidden) return;
    panels();
    if (st.view.wf) drawWaterfall(now);
    if (st.view.roll) drawRoll(now);
    if (st.view.score) drawScore(now);
    if (now !== undefined && now >= 0) {
      if (st.view.roll) follow(cv, xOf(now));
      if (st.view.score) followScore(beatsOf(now));
    }
  }
  function shade(ctx, xFrom, xTo, y, h, i) {
    ctx.fillStyle = inSel(i) ? 'rgba(120,150,255,.22)' : 'rgba(120,150,255,.12)'; ctx.fillRect(xFrom, y, xTo - xFrom, h);
  }
  // the bar whose original notes are faded while a new take of it is on screen
  function faded(i) { var r = st.punch || (st.ghost && st.alt); return !!r && i >= r.bar && i <= r.end; }
  function marked() {
    var out = [], i;
    if (st.bar >= 0) for (i = st.bar; i <= st.barEnd; i++) out.push(i);
    return out;
  }
  function drawRoll(now) {
    var L = layout(); g.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); g.clearRect(0, 0, L.W, L.H);
    for (var m = L.r.lo; m <= L.r.hi; m++) {
      var y = rowOf(m, L);
      g.fillStyle = (m % 12 === 0) ? COL.c : (m % 12 === 2 || m % 12 === 4 || m % 12 === 5 || m % 12 === 7 || m % 12 === 9 || m % 12 === 11) ? '#fffdf7' : '#f4eee2';
      g.fillRect(0, y, L.W, ROW);
    }
    var q = gridSec();
    if (q > 0) { g.fillStyle = COL.line; for (var t = 0; xOf(t) < L.W; t += q) g.fillRect(xOf(t), 0, 1, L.H); }
    g.fillStyle = COL.c; for (var bx = 0; xOf(bx) < L.W; bx += barSec()) g.fillRect(xOf(bx), 0, 2, L.H);
    marked().forEach(function (i) { shade(g, xOf(i * barSec()), xOf((i + 1) * barSec()), 0, L.H, i); });
    var chosen = st.rec ? null : st.notes[st.sel], gap = chosen ? gapBefore(chosen) : 0;
    if (gap > 0.02) {
      var gy = rowOf(chosen.midi, L) + 1;
      g.fillStyle = 'rgba(47,45,61,.18)'; g.fillRect(xOf(chosen.start - gap), gy, xOf(gap) - 1, ROW - 2);
    }
    viewNotes().forEach(function (n, i) {
      var x = xOf(n.start), w = Math.max(4, xOf(n.dur) - 2), y = rowOf(n.midi, L) + 1;
      g.globalAlpha = faded(barOf(n)) ? 0.3 : 1;
      g.fillStyle = i === st.sel ? COL.sel : COL.note; g.fillRect(x, y, w, ROW - 2);
      g.strokeStyle = COL.edge; g.lineWidth = 1.5; g.strokeRect(x, y, w, ROW - 2);
      if (st.marks[i]) { g.fillStyle = BLUE; g.fillRect(x, y + ROW - 4, Math.max(12, w), 4); }
    });
    g.globalAlpha = 1;
    (st.ghost || []).forEach(function (n) {
      g.fillStyle = '#7fd6a6'; g.fillRect(xOf(n.start), rowOf(n.midi, L) + 1, Math.max(4, xOf(n.dur) - 2), ROW - 2);
    });
    if (st.spot && !st.drag && !st.rec) {
      g.setLineDash([4, 3]); g.strokeStyle = BLUE; g.lineWidth = 2; g.strokeRect(xOf(st.spot.start), rowOf(st.spot.midi, L) + 1, xOf(beat()) - 2, ROW - 2); g.setLineDash([]);
      g.fillStyle = BLUE; g.font = '11px system-ui, sans-serif'; g.fillText(nameOf(st.spot.midi), xOf(st.spot.start) + 4, rowOf(st.spot.midi, L) + ROW - 3);
    }
    if (now !== undefined && now >= 0) { g.fillStyle = COL.edge; g.fillRect(xOf(now), 0, 2, L.H); }
    if (st.rec) { g.fillStyle = 'rgba(255,158,138,.25)'; g.fillRect(0, 0, L.W, L.H); }
  }

  // ---- the score sheet: the same notes on a treble and a bass staff (tap a note or a bar to choose it). Sharps are used for black keys.
  var SC = { gap: 9, top: 40, beatPx: 56, lead: 44 };
  var sc = $('score'), sg = sc.getContext('2d');
  var LET = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], SHARP = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
  function dpos(m) { return Math.floor(m / 12) * 7 + LET[m % 12]; }   // staff step: C0 = 0, each letter one step
  var BASS = dpos(43);                                                 // G2, the bottom line of the bass staff
  var E4 = dpos(64);                                                   // the bottom line of the treble staff
  function yOfD(dp) { return SC.top + 4 * SC.gap - (dp - E4) * SC.gap / 2; }   // a staff step to a height
  function yOf(m) { return yOfD(dpos(m)); }                                  // a MIDI pitch to a height
  function beatsOf(sec) { return sec * st.bpm / 60; }
  function shape(beats) {                                              // note value from its length in beats
    if (beats >= 3) return { fill: false, stem: false, flags: 0 };
    if (beats >= 1.5) return { fill: false, stem: true, flags: 0 };
    if (beats >= 0.75) return { fill: true, stem: true, flags: 0 };
    if (beats >= 0.375) return { fill: true, stem: true, flags: 1 };
    return { fill: true, stem: true, flags: 2 };
  }
  // The sheet is drawn large: lines of bars under each other, scrolling down. While recording it is one long line that turns along.
  function sheetLayout(notes, now) {
    var box = sc.parentNode, W = box.clientWidth, hi = E4 + 8, lo = E4, s = W < 600 ? 1.5 : 2, lw = W / s;
    notes.forEach(function (n) { var d = dpos(n.midi); hi = Math.max(hi, d); lo = Math.min(lo, d); });
    SC.top = Math.max(64, (hi - E4 - 8) * SC.gap / 2 + 44);                // room well above the treble clef
    var H = Math.max(yOfD(BASS), yOfD(lo)) + 40;
    if (st.rec) {
      var endB = beatsOf(Math.max(lengthOf(notes), now > 0 ? now : 0)) + 4;
      return { line: true, s: s, H: H, W: Math.max(lw, SC.lead + endB * 48 + 20), beatPx: 48, per: 1e6, rows: 1 };
    }
    var bars = Math.max(1, barCount()), per = Math.max(1, Math.floor((lw - SC.lead - 16) / 170));
    return { line: false, s: s, H: H, W: lw, beatPx: (lw - SC.lead - 16) / (per * 4), per: per * 4, rows: Math.ceil(bars / per) };
  }
  // where a beat is on the sheet: along its line, and how far down that line starts
  function at(beat) {
    var L = st.sheet, row = L.line ? 0 : Math.max(0, Math.min(L.rows - 1, Math.floor((beat + 0.125) / L.per)));
    return { x: SC.lead + (beat - (L.line ? 0 : row * L.per)) * L.beatPx, y: row * L.H };
  }
  function drawScore(now) {
    var notes = viewNotes(), L = st.sheet = sheetLayout(notes, now), W = L.W * L.s, H = L.rows * L.H * L.s, dpr = Math.min(sharp(W), 32000 / H);
    if (sc.width !== Math.round(W * dpr) || sc.height !== Math.round(H * dpr)) { sc.width = Math.round(W * dpr); sc.height = Math.round(H * dpr); }
    sc.style.width = W + 'px'; sc.style.height = H + 'px';
    sg.setTransform(dpr * L.s, 0, 0, dpr * L.s, 0, 0); sg.fillStyle = '#fffdf7'; sg.fillRect(0, 0, L.W, L.rows * L.H);
    // on each line: five lines, a clef sign, and a bar line every four beats
    var last = L.line ? Math.ceil((L.W - SC.lead) / L.beatPx / 4) * 4 : L.per;
    for (var row = 0; row < L.rows; row++) {
      var y0 = row * L.H;
      sg.strokeStyle = COL.edge; sg.lineWidth = 1;
      var tall = yOfD(BASS) - SC.top;                                    // from the top treble line to the bottom bass line
      for (var i = 0; i < 10; i++) {
        var y = y0 + (i < 5 ? SC.top + i * SC.gap : yOfD(BASS) - (i - 5) * SC.gap);
        sg.beginPath(); sg.moveTo(8, y); sg.lineTo(L.W - 8, y); sg.stroke();
      }
      sg.fillRect(8, y0 + SC.top, 1.5, tall);
      sg.fillStyle = COL.edge; sg.font = (SC.gap * 4.4) + 'px serif'; sg.fillText('𝄞', 12, y0 + SC.top + 3.4 * SC.gap);
      sg.font = (SC.gap * 3.8) + 'px serif'; sg.fillText('𝄢', 12, y0 + yOfD(BASS) - 1.1 * SC.gap);
      for (var b = L.line ? 0 : 4; b < last + (L.line ? 1 : 0); b += 4) sg.fillRect(SC.lead + b * L.beatPx - 13, y0 + SC.top, 1.5, tall);
      if (!L.line) { sg.fillRect(SC.lead + last * L.beatPx - 13, y0 + SC.top, 1.5, tall); sg.font = '12px system-ui, sans-serif'; sg.fillText(String(row * L.per / 4 + 1), SC.lead - 4, y0 + SC.top - 8); }
    }
    sc.dataset.sheet = JSON.stringify({ s: L.s, H: L.H, per: L.per, beatPx: L.beatPx, top: SC.top, bars: barCount() });
    marked().forEach(function (i) { var p = at(i * 4); shade(sg, p.x, p.x + 4 * L.beatPx, p.y, L.H, i); });
    drawRests(notes);
    notes.concat(st.ghost || []).forEach(function (n, idx) {
      var ink = st.ghost && st.ghost.indexOf(n) >= 0 ? '#2e9e68' : n === st.notes[st.sel] && !st.rec ? '#e0543c' : COL.edge;
      var p = at(beatsOf(n.start)), k = shape(beatsOf(n.dur)), x = p.x, y = yOf(n.midi), dp = dpos(n.midi), a, d;
      sg.save(); sg.translate(0, p.y);
      sg.globalAlpha = (!st.ghost || st.ghost.indexOf(n) < 0) && faded(barOf(n)) ? 0.3 : 1;
      sg.strokeStyle = ink; sg.lineWidth = 1.2;
      if (dp === E4 - 2) { sg.beginPath(); sg.moveTo(x - 9, yOfD(dp)); sg.lineTo(x + 9, yOfD(dp)); sg.stroke(); }   // middle C
      for (d = BASS - 2; d >= dp; d -= 2) { sg.beginPath(); sg.moveTo(x - 9, yOfD(d)); sg.lineTo(x + 9, yOfD(d)); sg.stroke(); }
      for (a = E4 + 10; a <= dp; a += 2) { sg.beginPath(); sg.moveTo(x - 9, yOfD(a)); sg.lineTo(x + 9, yOfD(a)); sg.stroke(); }
      if (SHARP[n.midi % 12]) { sg.fillStyle = ink; sg.font = '15px serif'; sg.fillText('♯', x - 16, y + 5); }
      sg.beginPath(); sg.ellipse(x, y, 5.5, 4, -0.3, 0, 6.283);
      if (k.fill) { sg.fillStyle = ink; sg.fill(); }
      else { sg.fillStyle = '#fffdf7'; sg.fill(); sg.strokeStyle = ink; sg.stroke(); }     // half and whole: hollow heads
      if (k.stem) {
        var up = dp >= E4 - 2 ? dp < E4 + 4 : dp < BASS + 4;        // below its staff's middle line                                              // below the middle line: stem up
        var sx = up ? x + 5 : x - 5, ey = up ? y - 32 : y + 32;
        sg.beginPath(); sg.moveTo(sx, y); sg.lineTo(sx, ey); sg.stroke();
        for (var f = 0; f < k.flags; f++) {                            // flags, one per halving of the note
          sg.beginPath(); sg.moveTo(sx, ey + (up ? f * 7 : -f * 7));
          sg.quadraticCurveTo(sx + 12, ey + (up ? 8 : -8) + (up ? f * 7 : -f * 7), sx + 6, ey + (up ? 18 : -18) + (up ? f * 7 : -f * 7));
          sg.stroke();
        }
      }
      if (st.marks[idx]) { sg.fillStyle = BLUE; sg.fillRect(x - 8, y + 7, 16, 3.5); }
      sg.restore();
    });
    if (now !== undefined && now >= 0) { var c = at(beatsOf(now)); sg.fillStyle = COL.edge; sg.fillRect(c.x, c.y + SC.top - 10, 2, yOfD(BASS) - SC.top + 20); }
  }
  // keep a place on the score in view, inside its own box
  function followScore(beat) {
    var L = st.sheet, p = at(beat), box = sc.parentNode;
    if (L.line) return follow(sc, p.x * L.s);
    var top = p.y * L.s, h = L.H * L.s;
    if (top < box.scrollTop || top + h > box.scrollTop + box.clientHeight) box.scrollTop = top;
  }
  // silences of a third of a beat or more get rest signs, bar by bar
  function drawRests(notes) {
    st.restHits = [];
    var spans = notes.map(function (n) { return [beatsOf(n.start), beatsOf(n.start + n.dur)]; }).sort(function (a, b) { return a[0] - b[0]; });
    var end = 0;
    spans.forEach(function (sp) { if (sp[0] - end >= 0.375) rests(end, sp[0]); end = Math.max(end, sp[1]); });
  }
  function rests(from, to) {
    var b = from, mid = SC.top + 2 * SC.gap;
    while (to - b >= 0.375) {
      var room = Math.min(to - b, (Math.floor(b / 4 + 1e-6) + 1) * 4 - b);
      var len = room >= 3.9 ? 4 : room >= 1.9 ? 2 : room >= 0.9 ? 1 : room >= 0.375 ? 0.5 : room;
      var p = at(b), x = p.x + len / 2 * st.sheet.beatPx - 4;
      st.restHits.push({ x: x + 5, y: p.y + mid, beat: b });
      sg.save(); sg.translate(0, p.y);
      sg.strokeStyle = sg.fillStyle = '#6b6880'; sg.lineWidth = 2;
      if (len === 4) sg.fillRect(x, SC.top + SC.gap, 11, SC.gap / 2);
      else if (len === 2) sg.fillRect(x, mid - SC.gap / 2, 11, SC.gap / 2);
      else if (len === 1) { sg.beginPath(); sg.moveTo(x, mid - 13); sg.lineTo(x + 7, mid - 5); sg.lineTo(x + 1, mid + 2); sg.lineTo(x + 7, mid + 9); sg.quadraticCurveTo(x - 2, mid + 6, x + 3, mid + 14); sg.stroke(); }
      else if (len === 0.5) { sg.beginPath(); sg.arc(x, mid - 4, 2.6, 0, 6.283); sg.fill(); sg.beginPath(); sg.moveTo(x, mid - 2); sg.quadraticCurveTo(x + 5, mid, x + 9, mid - 6); sg.lineTo(x + 3, mid + 12); sg.stroke(); }
      sg.restore(); b += len;
    }
  }
  sc.addEventListener('click', function (e) {
    if (st.rec || st.punch) return;
    var L = st.sheet, r = sc.getBoundingClientRect(), x = (e.clientX - r.left) / L.s, y = (e.clientY - r.top) / L.s, found = -1;
    var row = Math.floor(y / L.H);
    st.notes.forEach(function (n, i) { var p = at(beatsOf(n.start)); if (p.y === row * L.H && Math.abs(x - p.x) < 10 && Math.abs(y - p.y - yOf(n.midi)) < 9) found = i; });
    if (found >= 0) { st.sel = found; st.restSel = false; draw(); return; }
    var rest = st.restHits.filter(function (h) { return Math.abs(x - h.x) < 12 && Math.abs(y - h.y) < 22; })[0];
    if (rest) {   // a rest belongs to the note that ends it
      var after = order().filter(function (i) { return beatsOf(st.notes[i].start) > rest.beat + 0.01; })[0];
      if (after !== undefined) { st.sel = after; st.restSel = true; draw(); return say('Rest chosen. Press Delete rest.'); }
    }
    var bar = Math.floor(((x - SC.lead) / L.beatPx + row * (L.line ? 0 : L.per)) / 4);
    if (x >= SC.lead && bar >= 0 && bar < barCount()) { st.sel = -1; st.restSel = false; selectBar(bar, e.shiftKey); }
  });

  function hit(x, y) {
    var L = layout(), t = x / PXS, m = L.r.hi - Math.floor(y / ROW);
    for (var i = st.notes.length - 1; i >= 0; i--) {
      var n = st.notes[i];
      if (n.midi === m && t >= n.start && t <= n.start + n.dur) return { i: i, edge: (n.start + n.dur) * PXS - x < 10 };
    }
    return { i: -1, midi: m, t: t };
  }
  function pt(e) { var b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top, cx: e.clientX, cy: e.clientY }; }
  cv.addEventListener('pointerdown', function (e) {
    if (st.rec || st.punch) return;
    var p = pt(e), h = hit(p.x, p.y), before = JSON.stringify(st.notes);
    st.restSel = false;
    if (h.i >= 0) {
      st.sel = h.i; var n = st.notes[h.i];
      st.drag = { kind: h.edge ? 'len' : e.shiftKey ? 'free' : 'pick', i: h.i, x: p.cx, y: p.cy, dt: p.x / PXS - n.start, midi: n.midi, dur: n.dur, before: before };
    } else {
      if (h.midi < 0 || h.midi > 127) return;
      st.spot = null;
      st.notes.push({ midi: h.midi, start: snap(h.t), dur: beat() });   // one beat long; drag or Shift + arrows change it
      st.sel = st.notes.length - 1;
      st.drag = { kind: 'free', i: st.sel, dt: 0, before: before };
      say(nameOf(h.midi) + ' added. Undo takes it out.');
    }
    cv.setPointerCapture(e.pointerId); draw();
  });
  cv.addEventListener('pointerleave', function () { if (st.spot) { st.spot = null; draw(); } });
  cv.addEventListener('pointermove', function (e) {
    if (!st.drag) {   // over empty grid: show where a click would put a note
      if (st.rec || st.punch || st.playing || e.pointerType === 'touch') return;
      var q0 = pt(e), h = hit(q0.x, q0.y), spot = h.i < 0 ? { midi: h.midi, start: snap(h.t) } : null;
      if (JSON.stringify(spot) !== JSON.stringify(st.spot)) { st.spot = spot; draw(); }
      return;
    }
    var p = pt(e), d = st.drag, n = st.notes[d.i], L = layout();
    if (d.kind === 'pick') {                          // the first clear movement decides: up and down, or sideways
      var dx = Math.abs(p.cx - d.x), dy = Math.abs(p.cy - d.y);
      if (Math.max(dx, dy) < 6) return;
      d.kind = dy >= dx ? 'pitch' : 'stretch';
    }
    if (d.kind === 'pitch') n.midi = Math.max(0, Math.min(127, d.midi - Math.round((p.cy - d.y) / ROW)));
    else if (d.kind === 'stretch') { var q = gridSec(), len = d.dur + (p.cx - d.x) / PXS; n.dur = Math.max(q || 0.05, q ? Math.round(len / q) * q : len); }
    else if (d.kind === 'len') { var end = snap(p.x / PXS); n.dur = Math.max(gridSec() || 0.05, end - n.start); }
    else { n.start = snap(p.x / PXS - d.dt); n.midi = Math.max(0, Math.min(127, L.r.hi - Math.floor(p.y / ROW))); }
    draw();
  });
  function endDrag() {
    if (!st.drag) return;
    var before = st.drag.before; st.drag = null;
    if (before !== JSON.stringify(st.notes)) { remember(before); save(); }
    draw();
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  // ---- editing buttons and arrow keys
  function selected() { return st.rec || st.punch ? null : st.notes[st.sel]; }
  function stepSec() { return gridSec() || beat() / 4; }
  function gapBefore(note) {
    var end = 0;
    st.notes.forEach(function (n) { if (n.start < note.start - 0.001) end = Math.max(end, n.start + n.dur); });
    return Math.max(0, note.start - end);
  }
  function edit(change) {
    var n = selected(); if (!n) return;
    var before = JSON.stringify(st.notes);
    change(n);
    if (before !== JSON.stringify(st.notes)) { remember(before); save(); }
    draw();
  }
  function pitch(d) { edit(function (n) { n.midi = Math.max(0, Math.min(127, n.midi + d)); }); }
  function stretch(d) { edit(function (n) { n.dur = Math.max(stepSec(), n.dur + d * stepSec()); }); }
  // a rest in front of a note pushes it, and everything after it, later; taking rest away pulls them back
  function shiftFrom(n, by) {
    var from = n.start - 0.001;
    st.notes.forEach(function (m) { if (m.start >= from) m.start = Math.round((m.start + by) * 1000) / 1000; });
  }
  $('up').onclick = function () { pitch(1); };
  $('down').onclick = function () { pitch(-1); };
  $('shorter').onclick = function () { stretch(-1); };
  $('longer').onclick = function () { stretch(1); };
  $('restAdd').onclick = function () { edit(function (n) { shiftFrom(n, beat()); }); };
  $('restMore').onclick = function () { edit(function (n) { shiftFrom(n, stepSec()); }); };
  $('restLess').onclick = function () {
    var n = selected(); if (!n) return;
    var d = Math.min(stepSec(), gapBefore(n));
    if (d < 0.001) return say('There is no rest in front of this note to take away.');
    edit(function (m) { shiftFrom(m, -d); });
  };
  // notes are put in on the note grid: show it at the chosen place, and the next click there drops the note
  function insertNote() {
    if (st.rec || st.punch) return;
    if (!st.view.roll) $('show-roll').click();
    var n = st.notes[st.sel], at = n ? n.start + n.dur : st.bar >= 0 ? st.bar * barSec() : 0;
    $('view-roll').scrollIntoView({ block: 'center' });
    var box = cv.parentNode; box.scrollLeft = Math.max(0, xOf(at) - box.clientWidth * 0.25);
    say('Click on the note grid where the note goes. The dashed box shows where it will land.');
  }
  $('ins').onclick = insertNote;

  // left and right walk through the notes in the order they are played
  function order() { return NoteCheck.order(st.notes); }
  function choose(i) {
    st.sel = i; st.restSel = false; draw();
    var n = st.notes[i]; if (!n) return;
    if (st.view.roll) follow(cv, xOf(n.start));
    if (st.view.score) followScore(beatsOf(n.start));
  }
  function move(d, only) {
    if (st.rec || st.punch) return;
    var o = order().filter(function (i) { return !only || only[i]; }); if (!o.length) return;
    var all = order(), here = all.indexOf(st.sel), k;
    if (here < 0) {
      var inBar = st.bar < 0 ? [] : o.filter(function (i) { return barOf(st.notes[i]) === st.bar; });
      return choose(inBar.length ? inBar[0] : o[d > 0 ? 0 : o.length - 1]);
    }
    for (k = here + d; k >= 0 && k < all.length; k += d) if (o.indexOf(all[k]) >= 0) return choose(all[k]);
    if (only) choose(o[d > 0 ? 0 : o.length - 1]);
  }
  $('prev').onclick = function () { move(-1); };
  $('next').onclick = function () { move(1); };

  // ---- notes worth a second look (underlined in blue). These are hints from simple rules, not a judgement of the music.
  function problems() { return NoteCheck.problems(st.notes); }
  // hear a note with what comes just before and after it
  function sound(i) {
    var n = st.notes[i]; if (!n) return;
    stopPlay(); playSpan(st.notes, Math.max(0, n.start - 2 * beat()), n.start + n.dur + 2 * beat());
  }
  function fix(i) {
    var p = st.marks[i]; if (!p || !p.fix || st.rec || st.punch) return;
    stopPlay(); checkpoint();
    var n = st.notes[i], was = nameOf(n.midi);
    if (p.fix.remove) { st.notes.splice(i, 1); st.sel = -1; } else n.midi = p.fix.midi;
    save(); draw(); say(was + (p.fix.remove ? ' removed.' : ' changed to ' + nameOf(p.fix.midi) + '.') + ' Undo goes back.');
  }
  function ignore(i) {
    var n = st.notes[i]; if (!n || st.rec || st.punch) return;
    checkpoint(); if (n.ignore) delete n.ignore; else n.ignore = true;
    save(); draw(); say(n.ignore ? nameOf(n.midi) + ' will not be marked again.' : nameOf(n.midi) + ' is checked again.');
  }
  $('fix').onclick = function () { fix(st.sel); };
  $('ignore').onclick = function () { ignore(st.sel); };
  var listed = '';
  function listMarks() {
    var box = $('marks'); $('checkPanel').hidden = !st.check;
    if (!st.check) { listed = ''; return; }
    var rows = order().filter(function (i) { return st.marks[i]; }).map(function (i) {
      return { i: i, text: 'Bar ' + (barOf(st.notes[i]) + 1) + ' · ' + nameOf(st.notes[i].midi) + ': ' + st.marks[i].why, fix: st.marks[i].fix };
    });
    var ignored = st.notes.filter(function (n) { return n.ignore; }).length, key = JSON.stringify([rows, ignored]);
    if (key === listed) return;
    listed = key; box.textContent = '';
    function button(parent, text, act, cls) { var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = act; parent.appendChild(b); }
    rows.forEach(function (r) {
      var row = document.createElement('div'); row.className = 'markRow';
      button(row, '🔊 ' + r.text, function () { choose(r.i); sound(r.i); }, 'markText');
      if (r.fix) button(row, '🔧 ' + NoteCheck.fixText(r.fix), function () { fix(r.i); }, 'btn small');
      button(row, '👍 Ignore', function () { ignore(r.i); }, 'btn small');
      box.appendChild(row);
    });
    if (!rows.length) box.textContent = 'Nothing stands out.';
    if (ignored) button(box, 'Check ' + ignored + ' ignored again', function () {
      checkpoint(); st.notes.forEach(function (n) { delete n.ignore; }); save(); draw();
    }, 'btn small');
  }
  $('check').onclick = function () {
    st.check = !st.check; $('check').setAttribute('aria-pressed', String(st.check)); $('nextMark').hidden = !st.check; draw();
    var c = Object.keys(st.marks).length;
    say(!st.check ? '' : c ? c + (c === 1 ? ' note is' : ' notes are') + ' underlined in blue. They are listed with the edit tools.' : 'Nothing stands out.');
  };
  $('nextMark').onclick = function () { move(1, st.marks); };
  $('name').oninput = function (e) { st.name = e.target.value; save(); };

  function delRest() {
    var n = selected(); if (!n) return;
    var g = gapBefore(n); if (g < 0.001) return say('There is no rest in front of this note.');
    edit(function (m) { shiftFrom(m, -g); }); st.restSel = false; say('Rest deleted. Undo brings it back.');
  }
  $('restDel').onclick = delRest;
  function delSel() {
    if (st.restSel && selected()) return delRest();
    if (!selected()) return delBars();
    checkpoint(); st.notes.splice(st.sel, 1); st.sel = -1; save(); draw(); say('Note deleted.');
  }
  $('del').onclick = delSel;
  // ---- keyboard shortcuts: each key presses the button that does the same thing
  var SHORT = { r: 'rec', t: 'barRedo', p: 'barFrom', e: 'barPlay', l: 'loop', a: 'barA', b: 'barB', u: 'barUse', k: 'barKeep',
    c: 'check', m: 'nextMark', f: 'fix', i: 'ignore', x: 'restDel', n: 'restAdd', q: 'ins', ',': 'restLess', '.': 'restMore', s: 'saveAs',
    '1': 'show-wf', '2': 'show-roll', '3': 'show-score' };
  Object.keys(SHORT).forEach(function (k) { $(SHORT[k]).title = 'Key: ' + k.toUpperCase(); });
  $('play').title = 'Key: space'; $('undo').title = 'Key: Z'; $('redo').title = 'Key: Shift + Z';
  document.addEventListener('keydown', function (e) {
    if (root.hidden || e.altKey || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (k === 'y') { e.preventDefault(); redo(); }
      else if (k === 's') { e.preventDefault(); saveAs(); }
      return;
    }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); delSel(); return; }
    var side = { ArrowLeft: -1, ArrowRight: 1 }[k];
    if (side) { e.preventDefault(); if (e.shiftKey) stretch(side); else move(side); return; }
    var act = { ArrowUp: 1, ArrowDown: -1 }[k];
    if (act) {
      if (selected()) { e.preventDefault(); pitch(act); } else if (st.bar >= 0) { e.preventDefault(); barsPitch(act); }
      return;
    }
    if (e.repeat) return;
    if (k === ' ') {
      e.preventDefault(); if (document.activeElement.blur) document.activeElement.blur();
      if (st.playing || st.rec || st.punch) $('stop').click(); else play();
    } else if (k === 'z') { if (e.shiftKey) redo(); else undo(); }
    else if (k === 'Escape') { $('stop').click(); st.sel = -1; st.bar = -1; st.loop = false; draw(); }
    else if (SHORT[k]) {
      var id = SHORT[k]; if (id === 'restDel' && !selected()) id = 'barRests';
      var btn = $(id);
      if (id.indexOf('show-') !== 0 && (btn.disabled || btn.closest('[hidden]'))) return;
      e.preventDefault(); btn.click();
    }
  });
  // Bake: every note onto the grid, short bits dropped, in time order. The baked take is what plays back and downloads.
  $('bake').onclick = function () {
    if (st.rec) return say('Stop recording first.');
    if (!st.notes.length) return say('Nothing to bake yet.');
    checkpoint();
    var q = gridSec() || 0.05;
    st.notes.forEach(function (n) { var end = snap(n.start + n.dur); n.start = snap(n.start); n.dur = Math.max(q, end - n.start); });
    st.notes = st.notes.filter(function (n) { return n.dur > 0.01; }).sort(function (a, b) { return a.start - b.start; });
    st.sel = -1; save(); draw();
    say('Baked: ' + st.notes.length + ' notes on the grid. Play back hears this take. Undo goes back.');
  };
  function octave(d) {
    if (!st.notes.length) return;
    checkpoint();
    st.notes.forEach(function (n) { n.midi = Math.max(0, Math.min(127, n.midi + d)); });
    save(); draw();
  }
  $('oUp').onclick = function () { octave(12); };
  $('oDown').onclick = function () { octave(-12); };
  $('clear').onclick = function () {
    if (!st.notes.length) return;
    checkpoint(); st.notes = []; st.sel = -1; save(); draw(); say('The take is cleared. Undo brings it back.');
  };
  $('bpm').onchange = function (e) { stopPunch(true); st.alt = null; st.bpm = Math.max(30, Math.min(300, +e.target.value || 100)); e.target.value = st.bpm; save(); draw(); };
  $('grid').onchange = function (e) { st.grid = +e.target.value; save(); draw(); };

  // ---- MIDI file in and out
  function toSmf() { return st.notes.map(function (n) { return [n.midi, n.start, n.dur]; }); }
  $('save').onclick = function () {
    if (!st.notes.length) return say('Nothing to save yet.');
    var bytes = window.SmfWrite.write(toSmf(), st.bpm);
    var a = document.createElement('a'), d = new Date();
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }));
    var slug = st.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    a.download = 'athena-' + (slug || 'take') + '-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.mid';
    document.body.appendChild(a); a.click(); a.remove();
    say('Downloaded.');
  };
  $('load').onclick = function () { $('file').click(); };
  $('file').onchange = function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var ev = window.Smf.parse(r.result), open = {}, notes = [], last = 0;
        ev.forEach(function (x) {
          last = Math.max(last, x.t);
          if (x.on) { if (open[x.note] !== undefined) notes.push({ midi: x.note, start: open[x.note], dur: x.t - open[x.note] }); open[x.note] = x.t; }
          else if (open[x.note] !== undefined) { notes.push({ midi: x.note, start: open[x.note], dur: x.t - open[x.note] }); delete open[x.note]; }
        });
        Object.keys(open).forEach(function (k) { notes.push({ midi: +k, start: open[k], dur: last + 0.5 - open[k] }); });
        notes = notes.filter(function (n) { return n.dur > 0.01; });
        if (!notes.length) throw new Error('No notes were found in it.');
        keep(); st.id = null; st.undos = []; st.redos = []; st.bar = -1; st.loop = false; history(); st.notes = notes; st.sel = -1;
        st.name = f.name.replace(/\.midi?$/i, '').replace(/^athena-|-\d{4}-\d\d-\d\d$/g, '').replace(/[-_]+/g, ' '); $('name').value = st.name;
        save(); listTakes(); draw();
        say(notes.length + ' notes opened from ' + f.name + '. What was open before is in Saved takes.');
      } catch (err) { say('This file could not be read. ' + (err.message || err)); }
      e.target.value = '';
    };
    r.readAsArrayBuffer(f);
  };

  window.addEventListener('resize', function () { draw(); });
  window.addEventListener('pagehide', function () { if (st.rec) stopRec(); hush(); });
  function halt() { if (st.rec) stopRec(); stopPunch(true); stopPlay(); }
  // Play along opens and closes the studio (js/keys.js)
  window.Studio = {
    show: function (on) {
      if (!on) halt();
      root.hidden = !on;
      if (on) { outputs(); draw(); if (MidiIn.supported) connect(); }
    }
  };
  load(); showViews(); outputs(); listTakes();
  if (!st.notes.length) say('Connect the keyboard and press Record, or open a MIDI file.');
})();
