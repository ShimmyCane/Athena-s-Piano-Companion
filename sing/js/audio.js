// Audio: the microphone (processing off), a sound made in the page for the guide tone, and playback of a take.
(function () {
  'use strict';
  var Au = window.Audio2 = { ctx: null, sr: 44100, ready: false, capturing: false, chunks: [], level: 0, onLevel: null };
  var stream = null, node = null, master = null;

  Au.ensure = function () {                                  // inside the first touch (lesson H9)
    if (!Au.ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      Au.ctx = new C(); master = Au.ctx.createGain(); master.connect(Au.ctx.destination); Au.setVolume(Sing.settings.vol);
    }
    if (Au.ctx.state !== 'running') Au.ctx.resume();
    Au.sr = Au.ctx.sampleRate;
    return Au.ctx;
  };
  Au.setVolume = function (v) { if (master) master.gain.value = Math.max(0, Math.min(1, v / 100)); };

  var WORKLET = 'class P extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}' +
    'process(i){var x=i[0]&&i[0][0];if(!x)return true;for(var k=0;k<x.length;k++){this.b[this.n++]=x[k];' +
    'if(this.n===2048){this.port.postMessage(this.b.slice(0));this.n=0}}return true}}registerProcessor("sg-tap",P)';
  function feed(a) {
    var s = 0, i; for (i = 0; i < a.length; i++) s += a[i] * a[i];
    var r = Math.sqrt(s / a.length); Au.level = r > Au.level ? r : Au.level * 0.8 + r * 0.2;
    if (Au.capturing) Au.chunks.push(a);
    if (Au.onLevel) Au.onLevel(r);
  }
  Au.feed = feed;
  // One microphone request per visit; never retried after a refusal (lesson H11).
  Au.openMic = async function () {
    if (Au.ready) return;
    var c = Au.ensure();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser cannot use the microphone here (it needs https).');
    // singing, not speech: echo cancelling, noise suppression and auto volume off (lesson H10)
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    var src = c.createMediaStreamSource(stream), mute = c.createGain(); mute.gain.value = 0; mute.connect(c.destination);
    if (c.audioWorklet && window.AudioWorkletNode) {
      var url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await c.audioWorklet.addModule(url);
      node = new AudioWorkletNode(c, 'sg-tap'); node.port.onmessage = function (ev) { feed(ev.data); };
    } else {
      node = c.createScriptProcessor(2048, 1, 1); node.onaudioprocess = function (ev) { feed(new Float32Array(ev.inputBuffer.getChannelData(0))); };
    }
    src.connect(node); node.connect(mute); Au.ready = true;
  };
  Au.closeMic = function () {
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null; if (node) { try { node.disconnect(); } catch (e) { /* done */ } node = null; } Au.ready = false;
  };
  Au.begin = function () { Au.chunks = []; Au.capturing = true; };
  Au.end = function () {
    Au.capturing = false; var n = 0, o = 0; Au.chunks.forEach(function (c) { n += c.length; });
    var out = new Float32Array(n); Au.chunks.forEach(function (c) { out.set(c, o); o += c.length; }); Au.chunks = [];
    return out;
  };

  // ---- sounds made in the page
  function tone(t, freq, dur, peak, type) {
    var c = Au.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t + 0.04);
    g.gain.setValueAtTime(Math.max(0.001, peak), t + Math.max(0.05, dur - 0.12)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.03);
  }
  // Plays an objective (a soft round tone per note). Returns the time it ends.
  Au.playLine = function (obj, t0, peak) {
    var end = t0;
    obj.notes.forEach(function (n) { tone(t0 + n.start, Pitch.midiToHz(n.midi + (n.cents || 0) / 100), n.dur, peak, 'sine'); end = Math.max(end, t0 + n.start + n.dur); });
    return end;
  };
  Au.playTake = function (data, sr, t0, from, to) {
    var c = Au.ctx, a = Math.max(0, Math.floor(from * sr)), b = Math.min(data.length, Math.floor(to * sr));
    var buf = c.createBuffer(1, Math.max(1, b - a), sr); buf.copyToChannel(data.subarray(a, b), 0);
    var s = c.createBufferSource(), g = c.createGain(); g.gain.value = 1; s.buffer = buf; s.connect(g); g.connect(master); s.start(t0);
    return t0 + (b - a) / sr;
  };
  Au.chime = function (up) { var t = Au.ctx.currentTime + 0.02; tone(t, up ? 784 : 659, 0.25, 0.25, 'triangle'); tone(t + 0.14, up ? 1175 : 523, 0.35, 0.25, 'triangle'); };
  Au.hush = function () { if (!Au.ctx) return; try { master.disconnect(); } catch (e) { /* done */ } master = Au.ctx.createGain(); master.connect(Au.ctx.destination); Au.setVolume(Sing.settings.vol); if (window.speechSynthesis) speechSynthesis.cancel(); };
  Au.now = function () { return Au.ctx.currentTime; };
})();
