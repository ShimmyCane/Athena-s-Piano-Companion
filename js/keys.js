// Play along: an on-screen piano to play with a finger or mouse, and (optionally) the microphone
// showing which keys she is playing on the real piano. Tap or drag across keys; several fingers at once.
// Sound is made in the page (Web Audio, no files). The range can be widened or narrowed and moved.
(function () {
  'use strict';
  var h = PC.h, $ = function (id) { return document.getElementById(id); };
  var LOW = 21, HIGH = 108;                              // A0 to C8: the whole piano, 88 keys
  var WHITES_TOTAL = 52;
  var ZOOMS = [7, 14, 21, 28, 52];                       // how many white keys are on screen: 1, 2, 3, 4 octaves, all
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var KEYH = { normal: 'normal', tall: 'tall', tallest: 'tallest' };

  function isBlack(m) { var p = m % 12; return p === 1 || p === 3 || p === 6 || p === 8 || p === 10; }
  function nameOf(m) { return NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  var WHITE = [];
  for (var m0 = LOW; m0 <= HIGH; m0++) if (!isBlack(m0)) WHITE.push(m0);

  var zoom = 2, start = 0, inner = null, kb = null, mic = null, voices = {}, ptr = {}, heardTimer = {}, heardList = [], micOn = false;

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
    $('zLabel').textContent = n === WHITES_TOTAL ? 'All 88 keys' : (n / 7) + (n === 7 ? ' octave' : ' octaves');
    $('zNarrow').disabled = zoom === 0;
    $('zWide').disabled = zoom === ZOOMS.length - 1;
    var mv = $('move');
    mv.max = WHITES_TOTAL - n; mv.value = start; mv.disabled = n === WHITES_TOTAL;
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
    voices[m] = { out: out, oscs: oscs };
    var el = keyEl(m); if (el) el.classList.add('down');
  }
  function noteOff(m) {
    var v = voices[m]; if (!v) return;
    var c = PC.ctx(), t = c.currentTime;
    v.out.gain.cancelScheduledValues(t);
    v.out.gain.setTargetAtTime(0.0001, t, 0.06);             // key let go: the sound dies away quickly
    v.oscs.forEach(function (o) { try { o.stop(t + 0.4); } catch (e) { /* already stopped */ } });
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
    lightHeard(m);
    heardList.push(nameOf(m)); if (heardList.length > 6) heardList.shift();
    setHeardText();
  }
  function setMicLabel(state) {
    mic.textContent = state === 'on' ? '🎤 Microphone on: tap to turn off' : state === 'busy' ? '🎤 Starting…' : '🎤 Show what the microphone hears';
    mic.setAttribute('aria-pressed', String(state === 'on'));
    mic.classList.toggle('on', state === 'on');
  }
  function toggleMic() {
    if (micOn) {
      Listen.stop(); micOn = false; setMicLabel('off');
      $('heard').textContent = 'Microphone off.';
      return;
    }
    setMicLabel('busy');
    PC.ctx();
    Listen.start().then(function () { micOn = true; setMicLabel('on'); setHeardText(); }, function (e) {
      PC.err('Microphone', e);
      setMicLabel('off');
      $('heard').textContent = 'The microphone is blocked or busy. ' + (e && e.name === 'NotAllowedError' ? 'Allow it in the browser settings.' : 'Another app or tab may be using it.');
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    inner = $('kbInner'); kb = $('kb'); mic = $('mic');
    Chrome.init({ page: 'play', desc: 'Play the keys with a finger or mouse. Turn the microphone on to see what you play on the piano.', sections: [
      { id: 'keys', icon: '🎹', title: 'Keys', open: true, build: function () { return [
        h('div', { 'class': 'hint', text: 'How tall the keys are, and whether their names show.' }),
        Chrome.seg('keyh', [{ v: 'normal', label: 'Normal' }, { v: 'tall', label: 'Tall' }, { v: 'tallest', label: 'Tallest' }], 'grid2'),
        Chrome.check('keyNames', 'Note names on the keys', 'Names show on the C keys, and on every white key when two octaves or fewer are on screen'),
        Chrome.range('volume', 'Sound volume', 10, 100, 5, '%')
      ]; } }
    ] });
    document.body.dataset.keyh = PC.settings.keyh || KEYH.tallest;
    build();
    start = WHITE.indexOf(60) - Math.floor(count() / 2);     // open on the middle C octave
    layout(); wireKeys();
    $('zNarrow').addEventListener('click', function () { setZoom(zoom - 1); });
    $('zWide').addEventListener('click', function () { setZoom(zoom + 1); });
    $('move').addEventListener('input', function () { start = Number(this.value); layout(); });
    mic.addEventListener('click', toggleMic);
    PC.on('pitch', function (o) { if (micOn && o && o.midi != null) hearNote(o.midi); });
    PC.on('setting', function (key) {
      if (key === 'keyh') document.body.dataset.keyh = PC.settings.keyh;
      if (key === 'keyNames') layout();
    });
    setHeardText();
    window.Along = { zoom: function () { return count(); }, start: function () { return start; }, noteOn: noteOn, noteOff: noteOff, held: function () { return Object.keys(voices).map(Number); } };
  });
})();
