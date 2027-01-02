// The little piano on Home: tap or slide across it; each key sounds, lights in its own colour and lets a note float up.
// A toy for hands and mouse only (Play along is the real keyboard), so it is hidden from screen readers.
(function () {
  'use strict';
  var h = PC.h, FIRST = 60, WHITES = window.innerWidth < 600 ? 8 : 15,      // one octave on a phone, two elsewhere
    BLACK = [1, 3, 6, 8, 10];
  var COLOURS = ['#ff6f5e', '#ff9a3d', '#ffc61a', '#3fbf8c', '#2fa4ec', '#7c6cf0', '#e668b3'];
  function sound(m) {
    var c = PC.ctx(), t = c.currentTime + 0.005, f = 440 * Math.pow(2, (m - 69) / 12), v = PC.settings.volume / 100 * 0.3;
    [[1, 1, 1.4], [2, 0.3, 0.8], [3, 0.1, 0.4]].forEach(function (p) {          // overtone, loudness, seconds to fade
      var o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f * p[0]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * p[1], t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + p[2] + 0.05);
    });
  }
  function floatNote(box, key, colour) {
    if (box.querySelectorAll('.floaty').length > 24) return;
    var a = box.getBoundingClientRect(), b = key.getBoundingClientRect();
    var n = h('span', { 'class': 'floaty', text: Math.random() < 0.5 ? '♪' : '♫', style: 'left:' + (b.left - a.left + b.width / 2) + 'px;color:' + colour + ';--sway:' + Math.round(Math.random() * 60 - 30) + 'px' });
    n.addEventListener('animationend', function () { n.remove(); });
    box.appendChild(n);
  }
  function mount(box) {
    var held = {}, w = 0, m = FIRST;                                            // held: pointer id -> the key under it
    while (w < WHITES) {
      var black = BLACK.indexOf(m % 12) >= 0;
      box.appendChild(h('i', { 'class': 'tk ' + (black ? 'tb' : 'tw'), 'data-m': m,
        style: '--k:' + COLOURS[(black ? w - 1 : w) % 7] + ';left:' + (black ? w - 0.3 : w) * 100 / WHITES + '%;width:' + (black ? 0.6 : 1) * 100 / WHITES + '%' }));
      if (!black) w++;
      m++;
    }
    function keyAt(e) { var k = document.elementFromPoint(e.clientX, e.clientY); return k && k.classList.contains('tk') && box.contains(k) ? k : null; }
    function lift(id) { if (held[id]) held[id].classList.remove('down'); delete held[id]; }
    function press(e) {
      var k = keyAt(e); if (k === held[e.pointerId]) return;
      lift(e.pointerId); if (!k) return;
      held[e.pointerId] = k; k.classList.add('down');
      sound(+k.dataset.m); floatNote(box, k, '#fff');
    }
    box.addEventListener('pointerdown', function (e) { e.preventDefault(); press(e); });
    window.addEventListener('pointermove', function (e) { if (e.pointerId in held) { press(e); } });
    ['pointerup', 'pointercancel'].forEach(function (t) { window.addEventListener(t, function (e) { lift(e.pointerId); }); });
  }
  window.ToyKeys = { mount: mount };
})();
