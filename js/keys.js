// Play along: an on-screen piano to play with a finger or mouse, and (optionally) the microphone
// showing which keys she is playing on the real piano. Tap or drag across keys; several fingers at once.
// Sound is made in the page (Web Audio, no files). The range can be widened or narrowed and moved.
(function () {
  'use strict';
  var h = PC.h, $ = function (id) { return document.getElementById(id); };
  var LOW = 21, HIGH = 108;                              // A0 to C8: the whole piano, 88 keys
  var WHITES_TOTAL = 52;
  var ZOOMS = [7, 14, 21, 25, 52];                       // how many white keys are on screen: 1, 2, 3, 3½ octaves (the default), all
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var KEY_RATIO = 4.8;                                   // a white key is 6.4 times as long as it is wide, squashed 25%: 4.8
  var notesFall = [], wf = null;
  // The waterfall shows a set number of beats (⚙️ tempo, slider on the page). It is one picture of that many beats.
  function beatWindow() { return PC.settings.beatsShown * 60 / PC.settings.tempo; }   // seconds on screen
  function now() { return performance.now() / 1000; }

  function isBlack(m) { var p = m % 12; return p === 1 || p === 3 || p === 6 || p === 8 || p === 10; }
  function nameOf(m) { return NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  var WHITE = [];
  for (var m0 = LOW; m0 <= HIGH; m0++) if (!isBlack(m0)) WHITE.push(m0);

  var zoom = 3, start = 0, inner = null, kb = null, mic = null, voices = {}, ptr = {}, heardTimer = {}, heardList = [], micOn = false;

  function keyEl(m) { return inner.querySelector('.key[data-m="' + m + '"]'); }

  // Keys are placed as percentages of the whole keyboard (all 52 white keys wide), so the visible part is just a window.
  function build() {
    inner.textContent = '';
    for (var m = LOW; m <= HIGH; m++) {
      var black = isBlack(m), k = h('div', { 'class': 'key ' + (black ? 'black' : 'white'), 'data-m': m, 'aria-label': nameOf(m) });
      if (black) {
        var wi = WHITE.indexOf(m - 1);                    // a black key sits on the edge of the white key below it
        k.style.left = ((wi + 1 - 0.3) / WHITES_TOTAL * 100) + '%';
        k.style.width = (0.6 / WHITES_TOTAL * 100) + '%';
      } else {
        k.style.left = (WHITE.indexOf(m) / WHITES_TOTAL * 100) + '%';
        k.style.width = (100 / WHITES_TOTAL) + '%';
        k.appendChild(h('span', { 'class': 'lbl', text: nameOf(m) }));
      }
      inner.appendChild(k);
    }
  }

  function count() { return ZOOMS[zoom]; }
  function layout() {
    var n = count();
    start = Math.max(0, Math.min(WHITES_TOTAL - n, start));
    inner.style.width = (WHITES_TOTAL / n * 100) + '%';
    inner.style.transform = 'translateX(' + (-start / WHITES_TOTAL * 100) + '%)';
    inner.dataset.labels = (PC.settings.keyNames && n <= 14) ? 'all' : (PC.settings.keyNames ? 'c' : 'none');
    $('zLabel').textContent = n === WHITES_TOTAL ? 'All 88 keys' : n === 25 ? '3½ octaves' : n === 7 ? '1 octave' : (n / 7) + ' octaves';
    $('zNarrow').disabled = zoom === 0;
    $('zWide').disabled = zoom === ZOOMS.length - 1;
    var mv = $('move');
    mv.max = WHITES_TOTAL - n; mv.value = start; mv.disabled = n === WHITES_TOTAL;
    sizeKeys();
  }
  // The keys take the bottom quarter of the screen, and keep the real piano proportions (KEY_RATIO times the
  // width of one white key) whenever that fits in the quarter. The waterfall takes the rest of the height above.
  function sizeKeys() {
    var white = kb.clientWidth / count();
    kb.style.height = Math.round(Math.max(90, Math.min(white * KEY_RATIO, window.innerHeight * 0.25))) + 'px';
  }
  // Change the width, keeping the middle of the view where it was.
  function setZoom(next) {
    var n0 = count(), mid = start + n0 / 2;
    zoom = Math.max(0, Math.min(ZOOMS.length - 1, next));
    start = Math.round(mid - count() / 2);
    layout();
  }

  // ---- sound
  function noteOn(m) {
    if (voices[m]) return;
    var c = PC.ctx(), t = c.currentTime, f = 440 * Math.pow(2, (m - 69) / 12), v = (PC.settings.volume / 100) * 0.35;
    var out = c.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(v, t + 0.008);       // hammer
    out.gain.exponentialRampToValueAtTime(v * 0.25, t + 0.4);  // the string fades
    out.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    out.connect(c.destination);
    var oscs = [[1, 1], [2, 0.35], [3, 0.12], [4, 0.05]].map(function (p) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f * p[0]; g.gain.value = p[1];
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 3.05);
      return o;
    });
    voices[m] = { out: out, oscs: oscs, bar: addBar(m, 'key', null) };
    var el = keyEl(m); if (el) el.classList.add('down');
  }
  function noteOff(m) {
    var v = voices[m]; if (!v) return;
    var c = PC.ctx(), t = c.currentTime;
    v.out.gain.cancelScheduledValues(t);
    v.out.gain.setTargetAtTime(0.0001, t, 0.06);             // key let go: the sound dies away quickly
    v.oscs.forEach(function (o) { try { o.stop(t + 0.4); } catch (e) { /* already stopped */ } });
    if (v.bar) v.bar.t1 = now();                             // let go: the note starts to fall
    delete voices[m];
    var el = keyEl(m); if (el) el.classList.remove('down');
  }

  // ---- fingers and mouse: a tap plays a key; dragging across keys plays them one after another
  function keyAt(e) {
    var el = document.elementFromPoint(e.clientX, e.clientY);
    return el && el.classList && el.classList.contains('key') ? Number(el.dataset.m) : null;
  }
  function wireKeys() {
    kb.addEventListener('pointerdown', function (e) {
      var m = keyAt(e); if (m == null) return;
      e.preventDefault();
      try { kb.setPointerCapture(e.pointerId); } catch (err) { /* not needed */ }
      ptr[e.pointerId] = m; noteOn(m);
    });
    kb.addEventListener('pointermove', function (e) {
      var cur = ptr[e.pointerId]; if (cur == null) return;
      var m = keyAt(e);
      if (m != null && m !== cur) { noteOff(cur); noteOn(m); ptr[e.pointerId] = m; }
    });
    function end(e) {
      var m = ptr[e.pointerId]; if (m == null) return;
      noteOff(m); delete ptr[e.pointerId];
    }
    kb.addEventListener('pointerup', end);
    kb.addEventListener('pointercancel', end);
    kb.addEventListener('lostpointercapture', end);
  }

  // ---- the waterfall: each note starts at the top of the picture and grows while it is held. When it lets go,
  // the note falls down onto its key and disappears into the keys. Microphone notes last a short moment.
  function addBar(m, src, len) {
    var bar = { m: m, src: src, t0: now(), t1: len ? now() + len : null };
    notesFall.push(bar);
    if (notesFall.length > 300) notesFall.shift();
    return bar;
  }
  // Light lines every measure (4 beats, so they follow the tempo), falling with the notes. Each has a tiny measure
  // number, counted from when the page opened: measure 1 is the first 4 beats.
  function drawMeasures(g, w, h, pps, t) {
    var mSec = 4 * 60 / PC.settings.tempo, span = beatWindow();
    g.font = '10px system-ui, sans-serif'; g.textBaseline = 'alphabetic';
    for (var k = Math.max(0, Math.ceil((t - span) / mSec)); k * mSec <= t; k++) {
      var y = (t - k * mSec) * pps;
      if (y > h) continue;
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, y, w, 1);
      g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText(String(k + 1), 4, Math.max(10, y - 3));
    }
  }
  function drawWaterfall() {
    requestAnimationFrame(drawWaterfall);
    if (!wf) return;
    var cssW = wf.clientWidth, cssH = wf.clientHeight, dpr = window.devicePixelRatio || 1;
    if (wf.width !== Math.round(cssW * dpr) || wf.height !== Math.round(cssH * dpr)) {
      wf.width = Math.round(cssW * dpr); wf.height = Math.round(cssH * dpr);
    }
    var g = wf.getContext('2d'), box = wf.getBoundingClientRect(), t = now();
    var pps = cssH / beatWindow();                           // pixels per second: the whole picture is the beats shown
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cssW, cssH);
    if (PC.settings.measureLines) drawMeasures(g, cssW, cssH, pps, t);
    notesFall = notesFall.filter(function (b) {
      var end = b.t1 == null ? t : b.t1;
      var top = Math.max(0, (t - end) * pps), bottom = Math.min(cssH, (t - b.t0) * pps);
      if (top >= cssH) return false;                         // landed on the keys
      var el = keyEl(b.m); if (!el || bottom <= top) return true;
      var r = el.getBoundingClientRect(), x = r.left - box.left + 2, w = r.width - 4;
      g.fillStyle = b.src === 'mic' ? '#7fd6a6' : '#ff9e8a';
      g.fillRect(x, top, w, bottom - top);
      return true;
    });
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillRect(0, cssH - 2, cssW, 2);
  }

  // ---- the microphone: the keys she plays on the real piano light up for a moment, and the words under the keys list them
  function lightHeard(m) {
    var el = keyEl(m); if (!el) return;
    el.classList.add('heard');
    clearTimeout(heardTimer[m]);
    heardTimer[m] = setTimeout(function () { el.classList.remove('heard'); }, 450);
  }
  function setHeardText() {
    $('heard').textContent = heardList.length ? 'Heard: ' + heardList.join('   ') : 'Play a key on the piano and it lights up here.';
  }
  function hearNote(m) {
    if (m < LOW || m > HIGH) return;
    lightHeard(m); addBar(m, 'mic', 0.35);
    heardList.push(nameOf(m)); if (heardList.length > 6) heardList.shift();
    setHeardText();
  }
  function setMicLabel(state) {
    var midi = PC.settings.input === 'midi', icon = midi ? '🎹 ' : '🎤 ';
    mic.textContent = icon + (state === 'on' ? (midi ? 'MIDI keyboard on: tap to turn off' : 'Microphone on: tap to turn off') : state === 'busy' ? 'Starting…' : midi ? 'Show what the MIDI keyboard plays' : 'Show what the microphone hears');
    mic.setAttribute('aria-pressed', String(state === 'on'));
    mic.classList.toggle('on', state === 'on');
  }
  function toggleMic() {
    if (micOn) {
      Listen.stop(); micOn = false; setMicLabel('off');
      $('heard').textContent = PC.settings.input === 'midi' ? 'MIDI keyboard off.' : 'Microphone off.';
      return;
    }
    setMicLabel('busy');
    PC.ctx();
    Listen.start().then(function () { micOn = true; setMicLabel('on'); setHeardText(); }, function (e) {
      var midi = PC.settings.input === 'midi';
      PC.err(midi ? 'MIDI' : 'Microphone', e);
      setMicLabel('off');
      $('heard').textContent = midi ? e.message : 'The microphone is blocked or busy. ' + (e && e.name === 'NotAllowedError' ? 'Allow it in the browser settings.' : 'Another app or tab may be using it.');
    });
  }

  // ---- the studio: record from the keyboard, reshape, play back. It takes the place of the waterfall and keys.
  var studioBtn = null;
  function studio(on) {
    if (on && micOn) toggleMic();
    document.body.classList.toggle('studioOn', on);
    window.Studio.show(on);
    var title = document.querySelector('.bar h1');                // the header names the one that is open
    title.textContent = on ? 'Studio' : 'Play along'; title.prepend(Chrome.icon(on ? 'studio' : 'play'));
    PC.store.set('studioOn', on);
    PC.store.set('lastPage', on ? 'studio' : 'play');           // Home's "Back to" names the one that is open
    if (studioBtn) studioBtn.textContent = on ? '🎼 Back to the keys' : '🎹 Open the studio';
    if (!on) layout();
  }

  // Changing between microphone and MIDI: whatever was listening stops, and starts again the new way.
  function changeInput() {
    var was = micOn;
    if (was) toggleMic(); else setMicLabel('off');
    if (was || PC.settings.input === 'midi') toggleMic();
  }

  // The controls sit in the ⚙️ panel, or above the waterfall when "Show on the main screen" is on.
  function placeControls() {
    var tools = $('tools');
    (PC.settings.showControls ? $('toolsSlot') : $('controlsHome')).appendChild(tools);
  }

  document.addEventListener('DOMContentLoaded', function () {
    inner = $('kbInner'); kb = $('kb'); mic = $('mic'); wf = $('wf');
    Chrome.init({ page: 'play', desc: 'Play the keys with a finger or mouse. Turn the microphone on to see what you play on the piano.', sections: [
      { id: 'studio', icon: '🎬', title: 'Studio: record and reshape', open: true, build: function () {
        studioBtn = h('button', { 'class': 'btn wide', type: 'button', text: '🎹 Open the studio', onclick: function () {
          studio(!document.body.classList.contains('studioOn')); Chrome.open(false);
        } });
        return [studioBtn, $('st-setup')];
      } },
      { id: 'controls', icon: '🎛️', title: 'Keys on screen and the microphone', open: true, build: function () { return [
        Chrome.check('showControls', 'Show on the main screen', 'Puts these controls above the waterfall. The waterfall gets shorter to make room.'),
        h('div', { id: 'controlsHome' })
      ].concat(MidiIn.control(changeInput)); } },
      { id: 'keys', icon: '🎹', title: 'Keys', open: false, build: function () { return [
        h('div', { 'class': 'hint', text: 'Whether the note names show on the keys, and how loud the sound is.' }),
        Chrome.check('measureLines', 'Measure lines', 'Light lines every 4 beats in the waterfall, with the measure number'),
        Chrome.check('keyNames', 'Note names on the keys', 'Names show on the C keys, and on every white key when two octaves or fewer are on screen'),
        Chrome.range('tempo', 'Tempo', 40, 200, 5, ' BPM'),
        h('div', { 'class': 'hint', text: 'The waterfall shows the beats set on the page (4 to 16). The tempo sets how fast a beat is.' }),
        Chrome.range('volume', 'Sound volume', 10, 100, 5, '%')
      ]; } }
    ] });
    placeControls();
    setMicLabel('off');
    build();
    start = WHITE.indexOf(60) - Math.floor(count() / 2);     // open on the middle C octave
    layout(); wireKeys();
    $('zNarrow').addEventListener('click', function () { setZoom(zoom - 1); });
    $('zWide').addEventListener('click', function () { setZoom(zoom + 1); });
    $('move').addEventListener('input', function () { start = Number(this.value); layout(); });
    var beats = $('beats');
    function paintBeats() { beats.value = PC.settings.beatsShown; $('beatsLabel').textContent = PC.settings.beatsShown + (PC.settings.beatsShown === 1 ? ' beat' : ' beats'); }
    beats.addEventListener('input', function () { PC.set('beatsShown', Number(beats.value)); paintBeats(); });
    paintBeats();
    mic.addEventListener('click', toggleMic);
    $('st-close').addEventListener('click', function () { studio(false); });
    // Links can ask for one of the two: #keys or #studio. With neither, whatever was open last time. The hash is then
    // cleared, so the same link works again later.
    function fromHash() {
      var want = location.hash; if (want !== '#keys' && want !== '#studio') return false;
      history.replaceState(null, '', location.pathname + location.search); Chrome.open(false); studio(want === '#studio'); return true;
    }
    if (!fromHash() && PC.store.get('studioOn', false)) studio(true);
    window.addEventListener('hashchange', fromHash);
    PC.on('pitch', function (o) { if (micOn && Listen.source !== 'midi' && o && o.midi != null) hearNote(o.midi); });
    PC.on('midinote', function (m) { if (micOn) hearNote(m); });          // MIDI: every key of a chord lights up
    PC.on('setting', function (key) {
      if (key === 'showControls') placeControls();
      if (key === 'keyNames') layout();
      if (key === 'beatsShown') paintBeats();
    });
    window.addEventListener('resize', layout);
    requestAnimationFrame(drawWaterfall);
    setHeardText();
    window.Along = { bars: function () { return notesFall.length; }, pps: function () { return wf.clientHeight / beatWindow(); }, keyH: function () { return kb.getBoundingClientRect().height; }, zoom: function () { return count(); }, start: function () { return start; }, noteOn: noteOn, noteOff: noteOff, held: function () { return Object.keys(voices).map(Number); } };
  });
})();
