// Sing Along: one big circle. Tap, a silent count-in, the guide plays the line, she sings, the answer comes back as sound and a kind sentence.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var Sing = window.Sing = { version: '0.1.14', build: '2026-12-15-6', errors: [] };
  Sing.settings = Object.assign({ transpose: 0, speak: true, vol: 70, showErr: false }, Store.get('settings', {}));
  var S = Sing.settings;
  function saveS() { Store.set('settings', S); }

  // ---- errors: always logged, shown only when asked (lessons P2, H3)
  Sing.err = function (where, e) {
    Sing.errors.push(new Date().toTimeString().slice(0, 8) + ' ' + where + ': ' + (e && e.message || e)); drawErr();
  };
  function drawErr() { var p = $('errpanel'); p.hidden = !S.showErr; p.textContent = Sing.errors.length ? Sing.errors.join('\n') : 'No errors.'; }
  window.addEventListener('error', function (ev) { Sing.err('page', ev.error || ev.message); });
  window.addEventListener('unhandledrejection', function (ev) { Sing.err('promise', ev.reason); });

  // ---- the one objective for the first build (hard-coded, lesson W12). Notes are E4 G4 A4 C5; the high one is held longest.
  var OBJ = { name: 'Reach up', notes: [{ midi: 64, start: 0, dur: 1.0 }, { midi: 67, start: 1.2, dur: 1.0 }, { midi: 69, start: 2.4, dur: 1.0 }, { midi: 72, start: 3.6, dur: 1.8 }] };
  var LIMIT = { tries: 10, minutes: 30 };
  // The line to match: the set line, or a line made from a fixed try (singing along with Athena: sing, fix, hear, then match).
  function baseObj() { return Store.get('myline', null) || OBJ; }
  function tobj() { return Analysis.transposed(baseObj(), S.transpose); }
  function E(n) { return n.midi + (n.cents || 0) / 100; }
  function lineNames() { return tobj().notes.map(function (n) { return Pitch.name(E(n)); }).join(' '); }

  // ---- the circle
  var LOOK = { idle: ['🎤', 'Tap to sing'], countin: ['✨', 'Get ready'], guide: ['👂', 'Listen'], ready: ['3', 'Get ready'], sing: ['🎶', 'Your turn'], think: ['💭', 'Hmm…'], feedback: ['🔊', 'Listen'], rest: ['🌙', 'Rest'], error: ['🎤', 'Tap to try again'] };
  var state = 'idle', token = 0, timers = [], last = null;
  function setState(s, hint) {
    state = s; document.body.dataset.state = s; $('icon').textContent = LOOK[s][0]; $('word').textContent = LOOK[s][1];
    if (s !== 'sing' && $('meter')) $('meter').hidden = true;
    if (hint !== undefined) $('hint').textContent = hint;
    $('dots').hidden = s !== 'countin';
    if (s !== 'countin') [].forEach.call($('dots').children, function (d) { d.classList.remove('on'); });
  }
  function later(fn, ms, my) { var id = setTimeout(function () { if (my === token) fn(); }, ms); timers.push(id); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function say(t) { $('say').textContent = t || ''; }
  function speak(t) {
    if (!S.speak || !window.speechSynthesis || !t) return;
    try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(t); u.volume = S.vol / 100; u.rate = 0.95; speechSynthesis.speak(u); } catch (e) { Sing.err('speech', e); }
  }

  // ---- rest after many tries
  function recent() { var cut = Date.now() - LIMIT.minutes * 60000; return Store.get('log', []).filter(function (r) { return r.at > cut; }).length; }

  // ---- one try
  var floor = 0.004, quietSince = 0, sawVoice = false, recStart = 0, loudAt = 0, singPeak = 0, singThr = 0.003;
  // The silence meter: her level, the quiet line, and how long it has been quiet (shown while she sings).
  function meterShow(r, thr) {
    var box = $('meter'); if (!box) return; box.hidden = false;
    var max = Math.max(0.05, singPeak * 1.2);
    $('meterBar').style.width = Math.min(100, (r / max) * 100) + '%';
    $('meterThr').style.left = Math.min(100, (thr / max) * 100) + '%';
    var q = (Date.now() - loudAt) / 1000;
    $('meterNote').textContent = sawVoice && q > 1 ? 'Quiet for ' + q.toFixed(1) + ' s (stops at 3 s after 5 s of singing)' : 'Listening';
  }
  async function begin() {
    var my = ++token; clearTimers(); say('');
    if (recent() >= LIMIT.tries) { setState('rest', 'Nice work! Let your voice rest a little, then come back.'); say('Nice work today! Let your voice rest for a bit.'); speak('Nice work today. Let your voice rest for a bit.'); return; }
    try { Audio2.ensure(); await Audio2.openMic(); }
    catch (e) {
      Sing.err('Microphone', e);
      setState('error', 'The microphone is blocked or busy. ' + (e && e.name === 'NotAllowedError' ? 'Allow it in the browser settings, then tap the circle.' : 'Another app or tab may be using it. Tap the circle to try again.')); return;
    }
    if (my !== token) return;
    Audio2.onLevel = function (r) {
      if (state === 'countin') floor = Math.max(0.001, Math.min(floor === 0.004 ? r : floor * 0.9 + r * 0.1, 0.05));
      if (state === 'sing') {
        // quiet is relative to her own loudest moment so far, so a soft held note is not mistaken for silence
        singPeak = Math.max(singPeak * 0.999, r);
        var thr = Math.max(0.003, floor * 2, singPeak * 0.2);
        singThr = thr;
        if (r > thr) { sawVoice = true; loudAt = Date.now(); }
        meterShow(r, thr);
      }
    };
    floor = 0.004; setState('countin', 'Stand about an arm’s length from the iPad');
    var dots = $('dots').children;
    [0, 1, 2].forEach(function (i) { later(function () { dots[i].classList.add('on'); }, 200 + i * 800, my); });
    later(function () { guide(my); }, 200 + 3 * 800, my);
  }
  function guide(my) {
    setState('guide', 'Listen to the line first'); var o = tobj(), t0 = Audio2.now() + 0.1, end = Audio2.playLine(o, t0, 0.3);
    later(function () { countdown(my, 3); }, (end - Audio2.now() + 0.5) * 1000, my);
  }
  // The visible countdown right before recording: 3, 2, 1 on the circle, then she sings. Silent, as she chose.
  function countdown(my, n) {
    if (my !== token) return;
    if (n === 3) setState('ready', 'Get ready: she starts on 1');
    $('icon').textContent = String(n); $('word').textContent = n > 1 ? 'Get ready' : 'Sing!';
    if (n > 1) later(function () { countdown(my, n - 1); }, 900, my);
    else later(function () { sing(my); }, 900, my);
  }
  // The match, as colour: green on the note, amber close, coral off. t is the time on the target's own timeline.
  function matchColour(o, t, m) {
    if (m == null) return null;
    var best = null;
    o.notes.forEach(function (n) { if (t >= n.start - 0.05 && t <= n.start + n.dur + 0.05) { var d = Math.abs(m - (n.midi + (n.cents || 0) / 100)) * 100; if (best === null || d < best) best = d; } });
    if (best === null) return '#3a3340';                                  // between notes: ink
    return best < 50 ? '#2e9e5b' : best < 150 ? '#e0a100' : '#c0392b';
  }
  // The live trail (Hum trail, from Rhythm Sticks): a pitch reading every poll, drawn while she sings.
  var live = [];
  function liveNote(el) {
    var ch = Audio2.chunks || [], need = 4096, buf = new Float32Array(need), k = need, i, c, j;
    for (i = ch.length - 1; i >= 0 && k > 0; i--) { c = ch[i]; for (j = c.length - 1; j >= 0 && k > 0; j--) buf[--k] = c[j]; }
    if (k > 0) return;
    var rms = 0; for (i = 0; i < need; i++) rms += buf[i] * buf[i];
    var r = null; if (Math.sqrt(rms / need) > 0.004) { try { r = Pitch.yin(buf, 0, Audio2.sr, { W: 1024 }); } catch (e) { r = null; } }
    live.push({ t: el, m: r && r.clarity > 0.85 ? Pitch.hzToMidi(r.f) : null });
    if (live.length > 600) live.shift();
    paintLive(el);
  }
  // Draws the target as dashed boxes, a sweep line where she is now, and her trail up to now.
  function paintLive(el) {
    var cv = $('mainGraph'), c = cv.getContext('2d'), W = cv.width, H = cv.height;
    var o = tobj(), end = Math.max(Analysis.length(o) + 0.6, el + 0.6), lo = Math.min.apply(null, o.notes.map(function (n) { return n.midi + (n.cents || 0) / 100; })) - 4;
    var hi = Math.max.apply(null, o.notes.map(function (n) { return n.midi + (n.cents || 0) / 100; })) + 4;
    function X(t) { return 12 + (t / end) * (W - 24); } function Y(m) { return H - 12 - ((m - lo) / (hi - lo)) * (H - 24); }
    c.clearRect(0, 0, W, H);
    c.strokeStyle = '#3a3340'; c.lineWidth = 2.5; c.setLineDash([10, 6]); c.fillStyle = 'rgba(207,238,221,0.6)';
    o.notes.forEach(function (n) { var m = n.midi + (n.cents || 0) / 100, x = X(n.start), w = X(n.start + n.dur) - x; c.fillRect(x, Y(m + 0.5), w, Y(m - 0.5) - Y(m + 0.5)); c.strokeRect(x, Y(m + 0.5), w, Y(m - 0.5) - Y(m + 0.5)); });
    c.setLineDash([]);
    live.forEach(function (p) { if (p.m == null || p.m < lo || p.m > hi) return; c.fillStyle = matchColour(o, p.t, p.m); c.beginPath(); c.arc(X(p.t), Y(p.m), 3.5, 0, 6.3); c.fill(); });
    c.strokeStyle = '#3a3340'; c.globalAlpha = 0.45; c.lineWidth = 3; c.setLineDash([6, 8]);
    c.beginPath(); c.moveTo(X(el), 0); c.lineTo(X(el), H); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
  }
  function sing(my) {
    sawVoice = false; loudAt = Date.now(); recStart = Date.now(); singPeak = 0; Audio2.begin(); live = []; setState('sing', 'Sing the line. Tap the circle if you are finished.');
    var total = Analysis.length(OBJ);
    (function poll() {
      if (my !== token || state !== 'sing') return;
      var el = (Date.now() - recStart) / 1000;
      var quiet = (Date.now() - loudAt) / 1000;
      liveNote(el);
      if (el >= Math.max(total + 4, 20)) return stop(my);                  // the longest take
      if (el >= 5 && sawVoice && quiet > 5) return stop(my);              // at least 5 s, then stop after 5 s of quiet (the take is cropped back after)
      if (el >= 12 && !sawVoice) return stop(my);                         // nothing heard for 12 s
      later(poll, 100, my);
    })();
  }
  // Mic check: a free sing with no target. Shows the level and the pitch as it happens, then plays back what was recorded.
  var micMode = false;
  function micCheck() {
    var my = ++token; clearTimers(); micMode = true;
    Audio2.ensure();
    Audio2.openMic().then(function () {
      if (my !== token) return;
      Audio2.begin(); recStart = Date.now(); live = []; singPeak = 0; sawVoice = false; loudAt = Date.now();
      setState('sing', 'Mic check: sing, hum or talk. Tap the circle when done.');
      (function micPoll() {
        if (my !== token || state !== 'sing') return;
        var el = (Date.now() - recStart) / 1000;
        liveNote(el);
        if (el >= 60) return stop(my);
        later(micPoll, 100, my);
      })();
    }, function (e) { Sing.err('Mic check', e); micMode = false; setState('error', 'The microphone is blocked or busy. Allow it, then tap the circle.'); });
  }
  function micFinish(x, sr, my) {
    micMode = false; setState('feedback', 'Listen back to what the microphone heard');
    var frames = Analysis.track(x, sr), peak = 0, voiced = 0;
    frames.forEach(function (f) { peak = Math.max(peak, f.rms); if (f.f) voiced++; });
    var dur = x.length / sr, pct = frames.length ? Math.round(100 * voiced / frames.length) : 0;
    $('meter').hidden = true;
    paintTrack(frames, dur);
    say('Mic check: ' + dur.toFixed(1) + ' seconds recorded. Loudest level ' + Math.round(peak * 100) + ' (out of 100). A pitch was found in ' + pct + '% of the frames. Listen back below.');
    Audio2.ensure(); var t0 = Audio2.now() + 0.2, end = Audio2.playTake(x, sr, t0, 0, dur);
    later(function () { setState('idle', 'Tap to sing or check again'); }, (end - Audio2.now() + 0.4) * 1000, my);
  }
  // The picture for a mic check: her level as a dot height, and her pitch where one was found.
  function paintTrack(frames, dur) {
    var cv = $('mainGraph'), c = cv.getContext('2d'), W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H); c.strokeStyle = '#3a3340'; c.lineWidth = 2; c.strokeRect(4, 4, W - 8, H - 8);
    frames.forEach(function (f) {
      var x = 12 + (f.t / Math.max(dur, 0.5)) * (W - 24);
      if (f.f) { var m = Pitch.hzToMidi(f.f), y = H - 12 - ((m - 48) / 36) * (H - 24); c.fillStyle = '#c0392b'; c.beginPath(); c.arc(x, Math.max(8, Math.min(H - 8, y)), 3.5, 0, 6.3); c.fill(); }
      var h = Math.min(H - 16, f.rms * 3 * (H - 16)); c.fillStyle = 'rgba(207,238,221,0.9)'; c.fillRect(x - 2, H - 8 - h, 4, h);
    });
  }
  function stop(my) {
    if (state !== 'sing') return;
    var x = Audio2.end(); finish(x, Audio2.sr, my === undefined ? token : my);
  }
  function finish(x, sr, my) {
    if (micMode) return micFinish(x, sr, my);
    setState('think', 'Hmm… let me listen back'); say('');
    setTimeout(function () {
      if (my !== token) return;
      // crop back: the recording ran on a little past her last sound; keep only up to half a second after it
      var lastV = 0; Analysis.track(x, sr).forEach(function (f) { if (f.f) lastV = Math.max(lastV, f.t); });
      if (lastV > 0) x = x.slice(0, Math.min(x.length, Math.floor((lastV + 0.5) * sr)));
      var res, o = tobj();
      try { res = Analysis.score(Analysis.track(x, sr), o); } catch (e) { Sing.err('Analysis', e); setState('idle', 'Something went wrong. Tap to try again.'); return; }
      var sentence = Analysis.sentence(res); say(sentence); speak(sentence);
      last = { data: x, sr: sr, res: res, obj: o, at: Date.now() }; if (Sing.fix.show) Sing.fix.show(!!res.heard);
      record(res, o, sentence); drawGraph(); weekText();
      if (!res.heard) { setState('idle', 'Tap to try again'); return; }
      setState('feedback', 'Your voice, then your voice with the line under it');
      playback(last, my, function () { setState('idle', 'Tap to sing again'); });
    }, 2000);
  }
  function tipOf(res) {
    if (!res.heard) return ''; var t = res.notes[res.top]; if (t.missed) return 'a stronger breath, same easy sound';
    if (Math.abs(t.err) >= 25) return t.err < 0 ? 'think up and keep the air steady' : 'a lighter, easier sound';
    return t.held < t.want * 0.9 ? 'a calm breath first, then keep the sound going' : 'the same again, then a step higher';
  }
  function record(res, o, sentence) {
    var log = Store.get('log', []), t = res.heard ? res.notes[res.top] : null;
    log.push({ at: Date.now(), heard: !!res.heard, obj: OBJ.name, tr: S.transpose, topErr: t && !t.missed ? Math.round(t.err) : null, topHeld: t && !t.missed ? Math.round(t.held * 10) / 10 : null, topWant: t ? t.want : null, bad: res.heard ? Math.round(res.badness) : null, tip: tipOf(res) });
    Store.set('log', log.slice(-300));
    if (!res.heard) return;
    var rec = { data: last.data, sr: last.sr, res: slim(res), obj: o, at: Date.now() };
    Store.getTake('first').then(function (f) { if (!f) return Store.putTake('first', rec); }).catch(function (e) { Sing.err('Store', e); });
    Store.getTake('best').then(function (b) { if (!b || res.badness < b.res.badness) return Store.putTake('best', rec); }).catch(function (e) { Sing.err('Store', e); });
  }
  function slim(res) { return { shift: res.shift, badness: res.badness, notes: res.notes, top: res.top, heard: true }; }

  // her take, then her take with the line softly under it
  function playback(rec, my, done) {
    Audio2.ensure(); var shift = rec.res.shift, from = Math.max(0, shift - 0.4);
    // play to the end of her singing (the last voiced frame), never shorter than the line plus a little
    var lastVoiced = 0; (rec.res.frames || []).forEach(function (f) { if (f.f) lastVoiced = Math.max(lastVoiced, f.t); });
    var to = Math.min(rec.data.length / rec.sr, Math.max(shift + Analysis.length(rec.obj) + 1.5, lastVoiced + 0.8));
    var t0 = Audio2.now() + 0.2, e1 = Audio2.playTake(rec.data, rec.sr, t0, from, to), t1 = e1 + 0.8;
    if (Sing.fix.playhead) Sing.fix.playhead(t0, from - shift, to - from);      // the sweep follows the take (its axis starts where the take starts)
    var e2 = Audio2.playTake(rec.data, rec.sr, t1, from, to); Audio2.playLine(rec.obj, t1 + (shift - from), 0.1);
    if (done) later(done, (e2 - Audio2.now() + 0.3) * 1000, my);
  }

  $('micCheck').addEventListener('click', function () { if (state === 'idle' || state === 'error' || state === 'rest') micCheck(); });
  $('big').addEventListener('click', function () {
    if (state === 'idle' || state === 'error' || state === 'rest') { begin(); }
    else if (state === 'countin' || state === 'guide' || state === 'ready') { token++; clearTimers(); Audio2.hush(); setState('idle', 'Tap to sing'); }
    else if (state === 'sing') { stop(token); }
    else if (state === 'feedback') { token++; clearTimers(); Audio2.hush(); begin(); }
  });

  // ---- ⚙️
  $('gear').onclick = function () { $('drawer').hidden = false; refresh(); };
  $('close').onclick = function () { $('drawer').hidden = true; };
  function refresh() {
    $('objname').textContent = Store.get('myline', null) ? 'Your fixed line' : OBJ.name; $('objnotes').textContent = lineNames(); $('backLine').hidden = !Store.get('myline', null);
    $('trans').textContent = S.transpose === 0 ? 'Starting height.' : (S.transpose < 0 ? S.transpose * -1 + (S.transpose === -1 ? ' piano key' : ' piano keys') + ' lower than the start.' : S.transpose + (S.transpose === 1 ? ' piano key' : ' piano keys') + ' higher than the start.');
    $('speak').textContent = S.speak ? '🗣️ Spoken answer: on' : '🔇 Spoken answer: off'; $('speak').classList.toggle('sel', S.speak);
    $('vol').value = S.vol; $('showErr').textContent = S.showErr ? 'Show errors: on' : 'Show errors: off'; $('showErr').classList.toggle('sel', S.showErr);
    $('ver').textContent = Sing.version + ' · build ' + Sing.build; drawErr(); weekText(); notesDraw();
  }
  $('lower').onclick = function () { S.transpose = Math.max(-7, S.transpose - 1); saveS(); refresh(); preview(); };
  $('higher').onclick = function () { S.transpose = Math.min(3, S.transpose + 1); saveS(); refresh(); preview(); };
  $('reset').onclick = function () { S.transpose = 0; saveS(); refresh(); };
  function preview() { Audio2.ensure(); Audio2.hush(); Audio2.playLine(tobj(), Audio2.now() + 0.05, 0.3); }
  $('speak').onclick = function () { S.speak = !S.speak; saveS(); refresh(); };
  $('vol').oninput = function () { S.vol = +this.value; saveS(); Audio2.setVolume(S.vol); };
  $('showErr').onclick = function () { S.showErr = !S.showErr; saveS(); refresh(); };

  function hear(fn) { Audio2.ensure(); Audio2.hush(); token++; clearTimers(); fn(); }
  function slot(name, label) {
    hear(function () { Store.getTake(name).then(function (r) { if (!r) { $('hmsg').textContent = 'No ' + label + ' yet.'; return; } $('hmsg').textContent = ''; playback(r, token); }).catch(function (e) { Sing.err('Store', e); }); });
  }
  $('hLine').onclick = function () { hear(function () { Audio2.playLine(tobj(), Audio2.now() + 0.1, 0.3); $('hmsg').textContent = ''; }); };
  $('hLast').onclick = function () { hear(function () { if (!last) { $('hmsg').textContent = 'No try yet today.'; return; } $('hmsg').textContent = ''; playback(last, token); }); };
  $('hFirst').onclick = function () { slot('first', 'first try'); };
  $('hBest').onclick = function () { slot('best', 'best try'); };

  $('bestUse').onclick = function () {
    Store.getTake('best').then(function (rec) {
      if (!rec || !rec.res || !rec.res.heard) { $('fixMsg2').textContent = 'No best try saved yet.'; return; }
      var base = rec.obj || tobj();
      var notes = base.notes.map(function (n, k) {
        var r = rec.res.notes[k];
        if (!r || r.missed) return { midi: n.midi, start: n.start, dur: n.dur, cents: n.cents || 0 };
        return { midi: n.midi, start: n.start, dur: n.dur, cents: (n.cents || 0) + Math.round(r.err) };
      });
      Store.set('myline', { name: 'Your best try', notes: notes });
      refresh(); preview();
      $('fixMsg2').textContent = 'Saved your best try as the line. Sing it again and try to match it.';
    }).catch(function (e) { Sing.err('Best try', e); });
  };
  $('backLine').onclick = function () { Store.set('myline', null); refresh(); if (Sing.fix.redraw) Sing.fix.redraw(); };
  // ---- show me (opt-in graph)
  function drawGraph() { paintGraph('graph'); paintGraph('mainGraph'); }
  function paintGraph(id) {
    var cv = $(id), c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
    if (!last || !last.res.heard) { c.fillStyle = '#3a3340'; c.font = '20px sans-serif'; c.fillText('Your picture shows after a try.', 20, 40); return; }
    var o = last.obj, r = last.res, tmax = r.shift + Analysis.length(o) + 1, lo = Math.min.apply(null, o.notes.map(E)) - 4, hi = Math.max.apply(null, o.notes.map(E)) + 4;
    function X(t) { return 10 + (t / tmax) * (cv.width - 20); } function Y(m) { return cv.height - 10 - ((m - lo) / (hi - lo)) * (cv.height - 20); }
    c.strokeStyle = '#3a3340'; c.lineWidth = 2.5; c.setLineDash([10, 6]);                    // the line: dashed boxes
    o.notes.forEach(function (n) { var x = X(n.start + r.shift), w = X(n.start + r.shift + n.dur) - x; c.fillStyle = 'rgba(207,238,221,0.6)'; c.fillRect(x, Y(E(n) + 0.5), w, Y(E(n) - 0.5) - Y(E(n) + 0.5)); c.strokeRect(x, Y(E(n) + 0.5), w, Y(E(n) - 0.5) - Y(E(n) + 0.5)); });
    c.setLineDash([]);
    r.frames.forEach(function (f) { if (!f.f) return; var m = Pitch.hzToMidi(f.f); if (m < lo || m > hi) return; c.fillStyle = matchColour(o, f.t - r.shift, m) || '#c0392b'; c.beginPath(); c.arc(X(f.t), Y(m), 4, 0, 6.3); c.fill(); });
  }

  // ---- this week (for a lesson)
  function weekText() {
    var cut = Date.now() - 7 * 86400000, L = Store.get('log', []).filter(function (r) { return r.at > cut && r.heard; });
    var days = {}; L.forEach(function (r) { days[new Date(r.at).toDateString()] = 1; });
    var lines = ['Sing Along: this week', 'Objective: ' + OBJ.name + ' (' + lineNames() + ')', 'Tries heard: ' + L.length + ' on ' + Object.keys(days).length + ' day(s)'];
    var best = null; L.forEach(function (r) { if (r.topErr !== null && (!best || Math.abs(r.topErr) < Math.abs(best.topErr))) best = r; });
    if (best) lines.push('Best high note: ' + Analysis.keysWords(best.topErr) + ', held ' + best.topHeld + ' of ' + best.topWant + ' seconds');
    var lastR = L[L.length - 1]; if (lastR) lines.push('Most recent: ' + (lastR.topErr === null ? 'high note not heard' : 'high note ' + Analysis.keysWords(lastR.topErr)), 'One thing to try: ' + lastR.tip);
    $('week').value = lines.join('\n');
  }
  function copyText(text, btn, ta) {
    function fb() { ta.select(); ta.setSelectionRange(0, text.length); btn.textContent = 'Select all and copy'; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { btn.textContent = '✅ Copied'; }, fb); else fb();
  }
  $('copyWeek').onclick = function () { weekText(); copyText($('week').value, this, $('week')); };

  // ---- notes for improvement: on this device first; saved to the family database when signed in (sg_notes)
  function allNotes() { return Store.get('notes', []); }
  function setNotes(all) { Store.set('notes', all); }
  function famLine() {
    $('famState').textContent = Family.signedIn() ? 'Family database: signed in as ' + Family.who() + '. New notes are saved there too.' : 'Family database: not signed in. Notes stay on this device.';
    $('famSignIn').hidden = Family.signedIn(); $('famOut').hidden = !Family.signedIn();
  }
  function syncOne(n) {
    if (!Family.signedIn()) return Promise.resolve();
    return Family.pushNotes([n]).then(function () { n.synced = true; }, function (e) { Sing.err('Family notes', e); });
  }
  function notesDraw() {
    var box = $('notes'); box.innerHTML = ''; famLine();
    allNotes().slice().reverse().forEach(function (n) {
      var d = document.createElement('div'); d.className = 'note' + (n.done ? ' done' : '');
      d.textContent = n.text + ' (' + n.date + ', v' + n.v + (n.where ? ', ' + n.where : '') + ')' + (n.synced ? ' · in family database' : ' · device only');
      var b = document.createElement('button'); b.className = 'o'; b.type = 'button'; b.textContent = n.done ? 'Reopen' : 'Done';
      b.onclick = function () {
        var all = allNotes(); all.forEach(function (x) { if (x.id === n.id) x.done = !x.done; }); setNotes(all); notesDraw();
        if (Family.signedIn() && n.synced) Family.setStatus(n.id, !n.done).catch(function (e) { Sing.err('Family notes', e); });
      };
      d.appendChild(document.createElement('br')); d.appendChild(b); box.appendChild(d);
    });
  }
  $('addNote').onclick = function () {
    var t = $('noteText').value.trim(); if (!t) return; var all = allNotes(); var n = { id: Date.now(), text: t, date: new Date().toISOString().slice(0, 16).replace('T', ' '), v: Sing.version, where: state, done: false, synced: false };
    all.push(n); setNotes(all); $('noteText').value = ''; notesDraw();
    syncOne(n).then(function () { setNotes(allNotes().map(function (x) { return x.id === n.id ? n : x; })); notesDraw(); });
  };
  $('syncNotes').onclick = function () {
    if (!Family.signedIn()) { $('syncMsg').textContent = 'Sign in first (above).'; return; }
    var all = allNotes(), todo = all.filter(function (n) { return !n.synced; });
    if (!todo.length) { $('syncMsg').textContent = 'All notes are already in the family database.'; return; }
    $('syncMsg').textContent = 'Saving ' + todo.length + '...';
    Family.pushNotes(todo).then(function () {
      todo.forEach(function (n) { n.synced = true; }); setNotes(all); $('syncMsg').textContent = 'Saved ' + todo.length + ' note(s) to the family database.'; notesDraw();
    }, function (e) { Sing.err('Family notes', e); $('syncMsg').textContent = 'Not saved: ' + (e && e.message || 'no connection') + '. Notes stay on this device.'; });
  };
  $('famGo').onclick = function () {
    var em = $('famEmail').value.trim(), pw = $('famPass').value; if (!em || !pw) { $('syncMsg').textContent = 'Enter the email and password.'; return; }
    $('syncMsg').textContent = 'Signing in...';
    Family.signIn(em, pw).then(function () { $('famPass').value = ''; $('syncMsg').textContent = 'Signed in.'; notesDraw(); }, function (e) { Sing.err('Family sign-in', e); $('syncMsg').textContent = 'Sign-in did not work: ' + (e && e.message || 'try again'); });
  };
  $('famBye').onclick = function () { Family.signOut(); $('syncMsg').textContent = 'Signed out. Notes stay on this device.'; notesDraw(); };
  $('copyNotes').onclick = function () {
    var ta = $('noteText'), text = allNotes().map(function (n) { return (n.done ? '[done] ' : '[open] ') + n.date + ' v' + n.v + ': ' + n.text; }).join('\n') || 'No notes yet.';
    ta.value = text; copyText(text, this, ta);
  };

  // ---- this device
  var eraseArmed = false;
  $('erase').onclick = function () {
    if (!eraseArmed) { eraseArmed = true; this.textContent = 'Tap again to erase'; setTimeout(function () { eraseArmed = false; $('erase').textContent = 'Erase this device'; }, 4000); return; }
    Store.erase().then(function () { location.reload(); });
  };
  window.addEventListener('pagehide', function () { Audio2.closeMic(); });

  // test hook: feed a made-up take through the same path as a real one
  Sing.testTake = function (x, sr) { token++; clearTimers(); Audio2.ensure(); setState('sing'); return new Promise(function (res) { finish(x, sr, token); var iv = setInterval(function () { if (last && state !== 'think') { clearInterval(iv); res(last.res); } }, 50); }); };
  Sing.state = function () { return state; };
  Sing.liveCount = function () { return live.length; };
  Sing.liveHeard = function () { return live.filter(function (p) { return p.m != null; }).length; };
  Sing.line = function () { return tobj().notes.map(function (n) { return E(n); }); };
  Sing.beginTest = begin;
  // The hooks for "Fix my voice" (js/fixmode.js): the last try, the target, saving, and playback.
  Sing.fix = {
    lastTry: function () { return last; },
    target: function () { return tobj(); },
    save: function (notes) { Store.set('myline', { name: 'Your fixed line', notes: notes }); refresh(); },
    clear: function () { Store.set('myline', null); refresh(); },
    show: function (on) { $('fixMode').hidden = !on; if (on && Sing.fix.redraw) { Sing.fix.redraw(true); setTimeout(function () { $('fixMode').scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 300); } },
    playLine: function (notes) { hear(function () { var t0 = Audio2.now() + 0.1; Audio2.playLine({ name: 'fixed', notes: notes }, t0, 0.3); if (Sing.fix.playhead) Sing.fix.playhead(t0, 0, Analysis.length({ notes: notes })); }); },
    now: function () { return Audio2.now(); },
    playTake: function (notes) {
      if (!last || !last.res.heard) { $('fixMsg2').textContent = 'Sing a try first.'; return; }
      var segs = [];
      last.res.notes.forEach(function (r, k) {
        var want = notes[k], was = last.obj.notes[k];
        if (r.missed || !want || !was) return;
        var nudge = (want.cents || 0) - (was.cents || 0);
        if (nudge) segs.push({ from: r.from - 0.02, to: r.to + 0.02, cents: nudge });
      });
      var fixed = segs.length ? Fix.apply(last.data, last.sr, segs) : last.data;
      hear(function () { playback({ data: fixed, sr: last.sr, res: last.res, obj: last.obj }, token); });
    }
  };
  setState('idle', 'Tap the circle, then sing along'); $('ver').textContent = Sing.version;
})();
