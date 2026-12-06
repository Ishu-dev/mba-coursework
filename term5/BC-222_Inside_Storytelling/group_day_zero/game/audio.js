/*
 * DAY ZERO audio engine (public/audio.js)
 * BC-222 Inside Storytelling, Section B, Group 7.
 *
 * Every sound is synthesised at runtime with WebAudio. No audio files, no imports, no CDN.
 * Classic script. Attaches one global: window.DZAudio.
 *
 * Public API
 *   DZAudio.init()            Create or resume the AudioContext. Call it from a user gesture
 *                             (first key press or click). Safe to call any number of times.
 *                             Returns true once a context exists. Called before the page has
 *                             had any gesture it returns false and does nothing (no autoplay
 *                             warning); a capture-phase listener on pointerdown/keydown/
 *                             touchend/mousedown then creates the context on the first gesture.
 *   DZAudio.play(name, opts)  Fire-and-forget cue. Unknown names are ignored.
 *   DZAudio.ambient(level)    0 = fade out. 1..5 = tension bed, week 5 (1) to week 1 (5).
 *                             'dayzero' = 6 AM bed with a ticking clock. 'warm' = the flip.
 *                             Changes crossfade over 1.5 s.
 *   DZAudio.setMuted(bool)    Silences everything at once. Unmute brings back the current bed.
 *   DZAudio.isMuted()
 *   DZAudio.setVolume(0..1)   Master volume (squared internally so the slider feels even).
 *
 * Optional cue opts, all optional:
 *   volume 0..1, pan -1..1, team ('kingfisher'|'myna'|'parakeet'|'bulbul', sets a gentle pan),
 *   delay (seconds).
 *   tickFinal {n: seconds left, 5..1}   gain {amount: 1|2}   slot {i: slot index 0..12}
 *   reveal {i: card index}   chat {tone: 'warm'|'neutral'|'hostile'|'system'|'outsider'}
 *   whoosh {dir: 'left'|'right'}
 *
 * Nothing in here throws. Before init(), or in a browser without WebAudio, every call is a
 * no-op. The requested ambient level, mute state and volume are remembered and applied on init.
 *
 * Mix: cues -> sfx bus, beds -> ambient bus (ducked while cues play), shared convolution
 * reverb from a generated impulse response, then a 28 Hz high-pass -> limiter -> soft clipper
 * (output can never exceed -1.38 dBFS) -> master volume -> speakers.
 *
 * Test hooks (underscore = internal, used by tests/audio-check.mjs and tests/audio-demo.html):
 *   DZAudio._render(name, ctx, dest, opts)   build the full mix chain on any BaseAudioContext
 *                                            and schedule one cue (opts.count for a burst).
 *   DZAudio._renderAmbient(level, ctx, dest, seconds)
 *   DZAudio._renderSequence(steps, ctx, dest)  steps: [{at, cue, opts} | {at, ambient}]
 *   DZAudio._offline(name, opts) / _offlineAmbient(level, seconds) / _offlineSequence(steps, seconds)
 *                                            -> Promise<AudioBuffer> (48 kHz stereo)
 *   DZAudio._cueLength(name), DZAudio._cues, DZAudio._stats(), DZAudio._tap()
 */
(function (root) {
  'use strict';

  var AC = root.AudioContext || root.webkitAudioContext || null;
  var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext || null;

  var XFADE = 1.5;        // ambient crossfade in seconds
  var AMB_TRIM = 0.55;    // overall ambient level, keeps the beds under the cues and the presenter
  var GLOBAL_MAX = 28;    // concurrent cue voices before low-priority cues are dropped

  /* ------------------------------------------------------------------ helpers */

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function cents(c) { return Math.pow(2, c / 1200); }
  function jitter(c) { return cents(rand(-c, c)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { v = Number(v); return (v === v && isFinite(v)) ? v : d; }
  function tanh(x) {
    if (x > 20) return 1;
    if (x < -20) return -1;
    var e = Math.exp(2 * x);
    return (e - 1) / (e + 1);
  }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  // Random element that differs from the previous one, so rapid repeats never sound identical.
  function pickOther(arr, last) {
    var i = (Math.random() * arr.length) | 0;
    if (arr.length > 1 && arr[i] === last) i = (i + 1 + ((Math.random() * (arr.length - 1)) | 0)) % arr.length;
    return arr[i];
  }

  // Freeze an AudioParam from time t: later events are dropped and a ramp in progress is cut
  // at its value at t. Careful: when no ramp is in progress cancelAndHoldAtTime inserts no
  // anchor, so a following linearRamp would start from the previous event's time (possibly
  // minutes ago) and jump. Always follow holdParam with setTargetAtTime, which starts from
  // the param's actual value at t.
  function holdParam(p, t) {
    try {
      if (p.cancelAndHoldAtTime) { p.cancelAndHoldAtTime(t); return; }
    } catch (e) { /* fall through */ }
    var v = p.value;
    p.cancelScheduledValues(t);
    p.setValueAtTime(v, t);
  }
  // Glide to v over about dur seconds (99% there at t + dur), from wherever the param is.
  function rampTo(p, v, t, dur) {
    holdParam(p, t);
    p.setTargetAtTime(v, t, Math.max(0.001, dur) / 5);
  }

  // Disconnect a note's private nodes once its source has finished.
  function cleanup(src, nodes) {
    var fn = function () {
      for (var i = 0; i < nodes.length; i++) { try { nodes[i].disconnect(); } catch (e) { /* ignore */ } }
    };
    try {
      if (src.addEventListener) src.addEventListener('ended', fn);
    } catch (e) { /* ignore */ }
  }

  var TEAM_PAN = { kingfisher: -0.4, myna: -0.13, parakeet: 0.13, bulbul: 0.4 };

  /* ----------------------------------------------- shared buffers and curves */

  var cache = {};
  function cached(key, make) {
    if (!cache[key]) cache[key] = make();
    return cache[key];
  }

  function noiseBuffer(c) {
    return cached('noise' + c.sampleRate, function () {
      var n = Math.floor(c.sampleRate * 2), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    });
  }

  // Stepped random data (sample and hold): raw material for the glitch cue.
  function dataBuffer(c) {
    return cached('data' + c.sampleRate, function () {
      var sr = c.sampleRate, n = Math.floor(sr * 0.6), buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0), i = 0;
      while (i < n) {
        var hold = 8 + ((Math.random() * 220) | 0);
        var v = (Math.random() * 2 - 1) * (Math.random() < 0.15 ? 0.2 : 0.8);
        for (var k = 0; k < hold && i < n; k++, i++) d[i] = v;
      }
      return buf;
    });
  }

  // Generated room impulse response: a few early reflections plus a noise tail that decays
  // (RT60 about 1.8 s) and darkens over time. Energy is normalised to 1 so send levels are
  // predictable. Kept short on purpose: the lecture hall adds its own reverb.
  function impulse(c) {
    return cached('ir' + c.sampleRate, function () {
      var sr = c.sampleRate, len = Math.floor(sr * 2.0), buf = c.createBuffer(2, len, sr);
      var pre = 0.009, tau = 0.26;
      var taps = [0.0113, 0.0171, 0.0239, 0.0307, 0.0419, 0.0537, 0.0661];
      for (var ch = 0; ch < 2; ch++) {
        var d = buf.getChannelData(ch), y = 0, e = 0, i;
        for (i = 0; i < len; i++) {
          var t = i / sr;
          if (t < pre) { d[i] = 0; continue; }
          var k = 0.1 + 0.8 * Math.exp(-(t - pre) / 0.3);
          y += k * ((Math.random() * 2 - 1) - y);
          d[i] = y * Math.exp(-(t - pre) / tau) * Math.min(1, (t - pre) / 0.006);
        }
        for (var j = 0; j < taps.length; j++) {
          var idx = Math.floor((taps[j] + ch * 0.0017 * ((j % 3) + 1)) * sr);
          if (idx < len) d[idx] += (j % 2 ? -1 : 1) * 0.6 * Math.pow(0.78, j);
        }
        for (i = 0; i < len; i++) e += d[i] * d[i];
        var s = e > 0 ? 1 / Math.sqrt(e) : 1;
        for (i = 0; i < len; i++) d[i] *= s;
      }
      return buf;
    });
  }

  // Safety clipper: identity below 0.7, smooth tanh knee above, ceiling 0.853 (-1.38 dBFS).
  // Inputs beyond +-1 clamp to the curve ends, so the output can never pass that ceiling.
  function clipCurve() {
    return cached('clip', function () {
      var n = 8192, cv = new Float32Array(n), k = 0.7, w = 0.16;
      for (var i = 0; i < n; i++) {
        var x = (i / (n - 1)) * 2 - 1, ax = Math.abs(x);
        var y = ax <= k ? ax : k + w * tanh((ax - k) / w);
        cv[i] = x < 0 ? -y : y;
      }
      return cv;
    });
  }

  function driveCurve(amt) {
    return cached('drive' + amt, function () {
      var n = 2048, cv = new Float32Array(n), norm = tanh(amt);
      for (var i = 0; i < n; i++) {
        var x = (i / (n - 1)) * 2 - 1;
        cv[i] = tanh(amt * x) / norm;
      }
      return cv;
    });
  }

  /* --------------------------------------------------------------- mix bus */

  // Builds the whole output chain on any BaseAudioContext, so live play and offline
  // test renders go through exactly the same processing.
  function makeBus(c, dest) {
    var b = { c: c, voices: {}, last: {}, lastNote: {}, duckEnd: 0, duckLevel: 1, started: 0, dropped: 0, revealCount: 0 };
    b.noise = noiseBuffer(c);
    b.pre = c.createGain();
    b.sfx = c.createGain();
    b.sfx.connect(b.pre);

    b.ambIn = c.createGain();
    b.ambIn.gain.value = AMB_TRIM;
    b.duck = c.createGain();
    b.ambIn.connect(b.duck);
    b.duck.connect(b.pre);
    b.ambSend = c.createGain();
    b.ambSend.gain.value = AMB_TRIM;
    b.duckSend = c.createGain();
    b.ambSend.connect(b.duckSend);

    b.rev = c.createGain();
    var hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 220;
    hp.Q.value = 0.5;
    var conv = c.createConvolver();
    conv.normalize = false;
    conv.buffer = impulse(c);
    var ret = c.createGain();
    ret.gain.value = 0.8;
    b.rev.connect(hp);
    b.duckSend.connect(hp);
    hp.connect(conv);
    conv.connect(ret);
    ret.connect(b.pre);

    // Limiter. DynamicsCompressorNode adds automatic makeup gain (+3.4 dB at these settings,
    // measured in Chrome), so the trim in front cancels it: unity gain below about -2.6 dBFS,
    // a ceiling near -2.2 dBFS above it. The clipper after it only catches attack overshoot.
    b.pre.gain.value = 0.674;
    var lim = c.createDynamicsCompressor();
    lim.threshold.value = -6;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.002;
    lim.release.value = 0.15;
    var clip = c.createWaveShaper();
    clip.curve = clipCurve();
    clip.oversample = 'none';

    // Subsonic filter: nothing useful lives below 28 Hz, and hall subwoofers should not get it
    // (the flip's tape stop dives that low).
    var sub = c.createBiquadFilter();
    sub.type = 'highpass';
    sub.frequency.value = 28;
    sub.Q.value = 0;

    b.master = c.createGain();
    b.pre.connect(sub);
    sub.connect(lim);
    lim.connect(clip);
    clip.connect(b.master);
    b.master.connect(dest);
    return b;
  }

  /* ----------------------------------------------------------------- voices */

  // One cue instance: a gain (cue level), optional stereo position, dry to the sfx bus and
  // a reverb send. Disconnects itself when its last source ends.
  function Voice(b, t, o, def) {
    var c = b.c;
    this.c = c;
    this.b = b;
    this.t = t;
    this.end = t;
    this.lastSrc = null;
    var g = c.createGain();
    g.gain.value = (def.gain == null ? 1 : def.gain) * clamp(num(o.volume, 1), 0, 1.5);
    this.input = g;
    this.nodes = [g];
    var head = g;
    var pan = o.pan != null ? num(o.pan, 0) : (o.team && TEAM_PAN[o.team] != null ? TEAM_PAN[o.team] : (def.pan || 0));
    if (pan && c.createStereoPanner) {
      var p = c.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p);
      head = p;
      this.nodes.push(p);
    }
    head.connect(b.sfx);
    if (def.send) {
      var s = c.createGain();
      s.gain.value = def.send;
      head.connect(s);
      s.connect(b.rev);
      this.nodes.push(s);
    }
  }
  Voice.prototype.track = function (src, stopAt) {
    src.stop(stopAt);
    if (stopAt >= this.end) { this.end = stopAt; this.lastSrc = src; }
    return src;
  };
  Voice.prototype.done = function () {
    var nodes = this.nodes;
    if (this.lastSrc) {
      this.lastSrc.onended = function () {
        for (var i = 0; i < nodes.length; i++) { try { nodes[i].disconnect(); } catch (e) { /* ignore */ } }
      };
    }
    return this.end - this.t;
  };
  // A sub-destination with its own stereo position (for scattered pings and sparkles).
  Voice.prototype.pan = function (p, dest) {
    if (!this.c.createStereoPanner) return dest || this.input;
    var n = this.c.createStereoPanner();
    n.pan.value = clamp(p, -1, 1);
    n.connect(dest || this.input);
    return n;
  };

  function filter(v, type, f, q, dest) {
    var n = v.c.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q == null ? 0.7 : q;
    n.connect(dest || v.input);
    return n;
  }

  /* ------------------------------------------------------------ instruments */

  // Linear attack, optional hold, exponential decay. d = time to fall 40 dB.
  // Returns the time the note reaches -80 dB, used as the stop time.
  function envelope(p, t, a, peak, hold, d) {
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(peak, t + a);
    if (hold > 0) p.setValueAtTime(peak, t + a + hold);
    p.setTargetAtTime(0, t + a + hold, Math.max(0.001, d / 4.6));
    return t + a + hold + d * 2 + 0.02;
  }

  // Plain oscillator note with optional exponential pitch glide (f -> f2).
  function tone(v, t, o) {
    var c = v.c, osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || 0.1));
    if (o.det) osc.detune.setValueAtTime(o.det, t);
    var end = envelope(g.gain, t, o.a == null ? 0.003 : o.a, o.g == null ? 0.3 : o.g, o.hold || 0, o.d == null ? 0.2 : o.d);
    osc.connect(g);
    g.connect(o.dest || v.input);
    osc.start(t);
    v.track(osc, end);
    cleanup(osc, [g]);
    return osc;
  }

  // Two-operator FM: bells, plucks, metal. index = peak modulation index, decaying to
  // index * idxEnd over about idxDecay seconds (bright strike, mellow ring).
  function fm(v, t, o) {
    var c = v.c, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    var ratio = o.ratio || 2, mf = o.f * ratio, idx = (o.index == null ? 1 : o.index) * mf;
    car.frequency.setValueAtTime(o.f, t);
    mod.frequency.setValueAtTime(mf, t);
    mg.gain.setValueAtTime(idx, t);
    mg.gain.setTargetAtTime(idx * (o.idxEnd == null ? 0.05 : o.idxEnd), t, (o.idxDecay || 0.15) / 3);
    mod.connect(mg);
    mg.connect(car.frequency);
    var end = envelope(g.gain, t, o.a == null ? 0.002 : o.a, o.g == null ? 0.25 : o.g, o.hold || 0, o.d == null ? 0.4 : o.d);
    car.connect(g);
    g.connect(o.dest || v.input);
    car.start(t);
    mod.start(t);
    mod.stop(end);
    v.track(car, end);
    cleanup(car, [g, mg]);
    return car;
  }

  // Filtered noise burst with optional filter sweep (f -> f2 over sweep seconds).
  function noiseHit(v, t, o) {
    var c = v.c, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = v.b.noise;
    src.loop = true;
    if (o.rate) src.playbackRate.setValueAtTime(o.rate, t);
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.f || 1000, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + (o.sweep || 0.2));
    f.Q.setValueAtTime(o.q == null ? 1 : o.q, t);
    var end = envelope(g.gain, t, o.a == null ? 0.001 : o.a, o.g == null ? 0.3 : o.g, o.hold || 0, o.d == null ? 0.05 : o.d);
    src.connect(f);
    f.connect(g);
    g.connect(o.dest || v.input);
    src.start(t, Math.random() * 1.8);
    v.track(src, end);
    cleanup(src, [f, g]);
    return g;
  }

  // Soft piano-like note: FM body whose brightness decays, a slightly sharp second partial
  // and a felt hammer tick. vel 0..1. Lower notes ring longer.
  function piano(v, t, f, vel, o) {
    o = o || {};
    var dest = o.dest || v.input, d = (o.d || 1.8) * Math.pow(262 / f, 0.3);
    fm(v, t, { f: f, ratio: 1, index: 0.5 + 1.1 * vel, idxEnd: 0.08, idxDecay: 0.5, a: 0.004, d: d, g: 0.26 * vel, dest: dest });
    tone(v, t, { f: f * 2.003, a: 0.003, d: d * 0.3, g: 0.07 * vel, dest: dest });
    noiseHit(v, t, { type: 'bandpass', f: Math.min(f * 5, 4200), q: 1.5, a: 0.001, d: 0.02, g: 0.04 * vel, dest: dest });
  }

  // Wooden mallet (marimba-like): fundamental plus fast-dying inharmonic partials.
  function mallet(v, t, f, vel, dest) {
    tone(v, t, { f: f, a: 0.002, d: 0.32, g: 0.34 * vel, dest: dest });
    tone(v, t, { f: f * 3.98, a: 0.001, d: 0.05, g: 0.1 * vel, dest: dest });
    tone(v, t, { f: f * 9.1, a: 0.001, d: 0.015, g: 0.035 * vel, dest: dest });
  }

  // Synth brass: three detuned saws, a pitch scoop, a filter that blooms then settles,
  // delayed vibrato.
  function brass(v, t, f, dur, o) {
    o = o || {};
    var c = v.c, flt = c.createBiquadFilter(), g = c.createGain(), dest = o.dest || v.input;
    var lo = Math.max(f * 1.3, 280), hi = Math.min(f * (o.bright || 6), 5200), sus = Math.min(f * 3.2, 3800);
    var peak = o.g == null ? 0.1 : o.g, r = o.r || 0.18, endNote = t + dur, stop = endNote + r * 2 + 0.02;
    flt.type = 'lowpass';
    flt.Q.value = 2;
    flt.frequency.setValueAtTime(lo, t);
    flt.frequency.linearRampToValueAtTime(hi, t + 0.06);
    flt.frequency.setTargetAtTime(sus, t + 0.06, 0.12);
    flt.frequency.setTargetAtTime(lo, endNote, r / 3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.03);
    g.gain.setTargetAtTime(peak * 0.78, t + 0.03, 0.1);
    g.gain.setTargetAtTime(0, endNote, r / 4.6);
    flt.connect(g);
    g.connect(dest);
    var lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 5.3;
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * 0.0045, t + Math.min(0.45, dur + 0.01));
    lfo.connect(lg);
    var det = [-8, 0, 7];
    for (var i = 0; i < det.length; i++) {
      var s = c.createOscillator();
      s.type = 'sawtooth';
      s.frequency.setValueAtTime(f * 0.985, t);
      s.frequency.linearRampToValueAtTime(f, t + 0.04);
      s.detune.setValueAtTime(det[i] + rand(-2, 2), t);
      lg.connect(s.frequency);
      s.connect(flt);
      s.start(t);
      v.track(s, stop);
    }
    lfo.start(t);
    lfo.stop(stop);
    cleanup(lfo, [lg, flt, g]);
  }

  // Pad note: triangle plus a quieter detuned saw, slow envelope.
  function padNote(v, t, f, o) {
    var dest = o.dest || v.input, a = o.a || 0.5, hold = o.hold || 0.5, d = o.d || 1.2, g = o.g || 0.05;
    tone(v, t, { type: 'triangle', f: f, det: -5, a: a, hold: hold, d: d, g: g, dest: dest });
    tone(v, t, { type: 'sawtooth', f: f, det: 6, a: a, hold: hold, d: d, g: g * 0.35, dest: dest });
  }

  /* ------------------------------------------------------------------- cues */
  // Each builder: fn(ctx, startTime, bus, opts) -> length in seconds. len is the nominal
  // length, duck = [ambient gain while the cue plays, hold seconds] or null.

  var CUES = {};
  function cue(name, len, duck, fn) { CUES[name] = { len: len, duck: duck, fn: fn }; }

  // Countdown second: a small woodblock.
  cue('tick', 0.12, null, function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.78, send: 0.04 }), j = jitter(12);
    tone(v, t, { f: 1250 * j, f2: 1080 * j, glide: 0.025, a: 0.001, d: 0.045, g: 0.5 });
    tone(v, t, { f: 3100 * j, a: 0.001, d: 0.016, g: 0.1 });
    tone(v, t, { f: 420 * j, f2: 300, glide: 0.03, a: 0.001, d: 0.035, g: 0.18 });
    noiseHit(v, t, { type: 'highpass', f: 3800, q: 0.7, a: 0.0005, d: 0.007, g: 0.22 });
    return v.done();
  });

  // Final five seconds: brighter block, a low pulse and a tense ping that climbs a semitone
  // per second (opts.n = seconds left).
  cue('tickFinal', 0.35, [0.8, 0.25], function (c, t, b, o) {
    var n = clamp(Math.round(num(o.n, 5)), 1, 9), k = cents(clamp(5 - n, 0, 4) * 100);
    var v = new Voice(b, t, o, { gain: 1.08, send: 0.12 });
    tone(v, t, { f: 1568 * k, f2: 1380 * k, glide: 0.03, a: 0.001, d: 0.06, g: 0.45 });
    tone(v, t, { f: 4020 * k, a: 0.001, d: 0.018, g: 0.08 });
    noiseHit(v, t, { type: 'highpass', f: 4200, a: 0.0005, d: 0.009, g: 0.28 });
    tone(v, t, { f: 120, f2: 58, glide: 0.1, a: 0.002, d: 0.2, g: 0.5 });
    tone(v, t, { type: 'triangle', f: 196 * k, f2: 150 * k, glide: 0.08, a: 0.002, d: 0.12, g: 0.18 });
    fm(v, t + 0.004, { f: 1175 * k, ratio: 3.5, index: 0.5, idxDecay: 0.06, a: 0.002, d: 0.22, g: 0.1 });
    return v.done();
  });

  // Votes locked: latch click, then the heavy bolt ("ka-chunk").
  cue('lock', 0.35, [0.7, 0.3], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.65, send: 0.1 }), j = jitter(20), t2 = t + 0.055;
    noiseHit(v, t, { type: 'bandpass', f: 2600 * j, q: 1.6, a: 0.0005, d: 0.018, g: 0.5 });
    fm(v, t, { f: 640 * j, ratio: 2.76, index: 1.2, idxDecay: 0.03, a: 0.001, d: 0.05, g: 0.16 });
    tone(v, t2, { f: 170, f2: 62, glide: 0.07, a: 0.001, d: 0.18, g: 0.85 });
    tone(v, t2, { type: 'triangle', f: 240 * j, f2: 150, glide: 0.05, a: 0.001, d: 0.08, g: 0.3 });
    noiseHit(v, t2, { type: 'lowpass', f: 1500, q: 0.7, a: 0.001, d: 0.055, g: 0.55 });
    fm(v, t2, { f: 335 * j, ratio: 2.41, index: 1.4, idxDecay: 0.04, a: 0.001, d: 0.11, g: 0.2 });
    noiseHit(v, t2, { type: 'highpass', f: 5200, a: 0.0005, d: 0.006, g: 0.22 });
    return v.done();
  });

  // Transition: band-passed air that sweeps up and across the stereo field, with a low body.
  cue('whoosh', 0.7, [0.75, 0.5], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.46, send: 0.25 }), dur = 0.62, dest = v.input;
    if (c.createStereoPanner && o.pan == null && !o.team) {
      var p = c.createStereoPanner(), dir = o.dir === 'left' ? -1 : 1;
      p.pan.setValueAtTime(-0.55 * dir, t);
      p.pan.linearRampToValueAtTime(0.55 * dir, t + dur);
      p.connect(v.input);
      dest = p;
    }
    var src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b.noise;
    src.loop = true;
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(320, t);
    bp.frequency.exponentialRampToValueAtTime(2800, t + dur * 0.5);
    bp.frequency.exponentialRampToValueAtTime(800, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55, t + dur * 0.48);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(t, Math.random());
    v.track(src, t + dur + 0.02);
    cleanup(src, [bp, g]);
    tone(v, t + dur * 0.2, { f: 150, f2: 70, glide: dur * 0.6, a: dur * 0.25, d: 0.3, g: 0.18, dest: dest });
    return v.done();
  });

  // Paper card turning: two quick flutters, then the card lands.
  cue('cardFlip', 0.3, null, function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.66, send: 0.08 }), j = jitter(40), tl = t + 0.15;
    noiseHit(v, t, { type: 'bandpass', f: 900 * j, f2: 3800 * j, sweep: 0.07, q: 1.3, a: 0.014, d: 0.06, g: 0.45 });
    noiseHit(v, t + 0.05, { type: 'bandpass', f: 1900 * j, f2: 5200, sweep: 0.05, q: 1.5, a: 0.008, d: 0.05, g: 0.28 });
    noiseHit(v, tl, { type: 'lowpass', f: 1000, q: 0.7, a: 0.001, d: 0.03, g: 0.45 });
    tone(v, tl, { f: 220 * j, f2: 150, glide: 0.03, a: 0.001, d: 0.05, g: 0.3 });
    return v.done();
  });

  // Shortlist +1/+2: bright rising bell figure (A5 E6, or A5 C#6 E6 for amount 2).
  cue('gain', 0.55, [0.75, 0.4], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.15, send: 0.18 }), j = jitter(8);
    var notes = num(o.amount, 1) >= 2 ? [81, 85, 88] : [81, 88];
    for (var i = 0; i < notes.length; i++) {
      var tt = t + i * 0.065, f = mtof(notes[i]) * j;
      fm(v, tt, { f: f, ratio: 2, index: 0.9, idxEnd: 0.1, idxDecay: 0.12, a: 0.002, d: 0.36, g: 0.32 });
      tone(v, tt, { type: 'triangle', f: f / 2, a: 0.003, d: 0.18, g: 0.16 });
    }
    noiseHit(v, t + 0.05, { type: 'highpass', f: 7500, q: 0.5, a: 0.01, d: 0.16, g: 0.05 });
    return v.done();
  });

  // Shortlist +3: five-note D major run, a held shimmer and a small punch.
  cue('bigGain', 1.0, [0.6, 0.8], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.04, send: 0.28 }), j = jitter(8), arp = [74, 78, 81, 86, 90], ch = [74, 78, 81], i;
    for (i = 0; i < arp.length; i++) {
      fm(v, t + i * 0.055, { f: mtof(arp[i]) * j, ratio: 2, index: 1, idxEnd: 0.1, idxDecay: 0.12, a: 0.002, d: 0.5, g: 0.28 });
    }
    for (i = 0; i < ch.length; i++) tone(v, t + 0.22, { type: 'triangle', f: mtof(ch[i]) * j, a: 0.05, hold: 0.12, d: 0.55, g: 0.07 });
    tone(v, t, { f: 150, f2: 74, glide: 0.08, a: 0.002, d: 0.18, g: 0.42 });
    noiseHit(v, t + 0.2, { type: 'highpass', f: 7000, q: 0.5, a: 0.04, d: 0.35, g: 0.06 });
    return v.done();
  });

  // Own score down: muted falling figure (E4 to C4, sagging) under a closing filter.
  cue('loss', 0.75, [0.7, 0.5], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.51, send: 0.15 }), j = jitter(10), t2 = t + 0.16;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1;
    lp.frequency.setValueAtTime(1500, t);
    lp.frequency.exponentialRampToValueAtTime(420, t + 0.75);
    lp.connect(v.input);
    tone(v, t, { type: 'triangle', f: mtof(64) * j, a: 0.005, hold: 0.07, d: 0.16, g: 0.42, dest: lp });
    tone(v, t, { type: 'sawtooth', f: mtof(64) * j, det: -7, a: 0.005, hold: 0.07, d: 0.16, g: 0.08, dest: lp });
    tone(v, t2, { type: 'triangle', f: mtof(60) * j, f2: mtof(59) * j, glide: 0.4, a: 0.006, hold: 0.1, d: 0.32, g: 0.48, dest: lp });
    tone(v, t2, { type: 'sawtooth', f: mtof(60) * j, f2: mtof(59) * j, glide: 0.4, det: 7, a: 0.006, hold: 0.1, d: 0.32, g: 0.09, dest: lp });
    tone(v, t2, { f: 98, f2: 62, glide: 0.15, a: 0.003, d: 0.22, g: 0.3 });
    return v.done();
  });

  // Undercut by another team: sub impact, knock, driven fluttering grit, and a minor-second
  // saw sting that sinks under a closing filter (the betrayal).
  cue('hit', 0.85, [0.5, 0.7], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.9, send: 0.2 }), j = jitter(15);
    tone(v, t, { f: 100 * j, f2: 38, glide: 0.26, a: 0.001, d: 0.5, g: 0.95 });
    tone(v, t, { type: 'triangle', f: 190 * j, f2: 90, glide: 0.12, a: 0.001, d: 0.16, g: 0.4 });
    noiseHit(v, t, { type: 'lowpass', f: 600, q: 1, a: 0.001, d: 0.14, g: 0.75 });
    var am = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(), sh = c.createWaveShaper();
    am.gain.value = 0.12;
    am.connect(v.input);
    lfo.type = 'square';
    lfo.frequency.value = 31;
    lg.gain.value = 0.12;
    lfo.connect(lg);
    lg.connect(am.gain);
    sh.curve = driveCurve(5);
    sh.connect(am);
    noiseHit(v, t, { type: 'bandpass', f: 1700 * j, q: 0.9, a: 0.002, d: 0.24, g: 0.9, dest: sh });
    lfo.start(t);
    v.track(lfo, t + 0.55);
    cleanup(lfo, [lg, sh, am]);
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3;
    lp.frequency.setValueAtTime(2000, t);
    lp.frequency.exponentialRampToValueAtTime(260, t + 0.7);
    lp.connect(v.input);
    tone(v, t, { type: 'sawtooth', f: mtof(50), a: 0.004, hold: 0.04, d: 0.6, g: 0.13, dest: lp });
    tone(v, t, { type: 'sawtooth', f: mtof(51), a: 0.004, hold: 0.04, d: 0.6, g: 0.11, dest: lp });
    tone(v, t, { type: 'sawtooth', f: mtof(38), a: 0.004, hold: 0.04, d: 0.5, g: 0.1, dest: lp });
    return v.done();
  });

  // Another team helps you: soft warm bells (D5 F#5 B5) over a quiet D4/A4 bloom.
  cue('gift', 1.1, [0.75, 0.6], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.73, send: 0.38 }), j = jitter(8), n = [74, 78, 83];
    for (var i = 0; i < n.length; i++) {
      fm(v, t + i * 0.09, { f: mtof(n[i]) * j, ratio: 1, index: 0.8, idxEnd: 0.15, idxDecay: 0.25, a: 0.004, d: 0.8, g: 0.24 });
    }
    tone(v, t, { f: mtof(62) * j, a: 0.12, hold: 0.15, d: 0.5, g: 0.11 });
    tone(v, t, { f: mtof(69) * j, a: 0.15, hold: 0.12, d: 0.5, g: 0.07 });
    return v.done();
  });

  // Banner stinger: short riser into a sus2 brass stab with a drum hit. Neutral on purpose,
  // because combos can be good or bad.
  cue('combo', 0.75, [0.6, 0.6], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.68, send: 0.22 }), j = jitter(6), th = t + 0.14, ch = [62, 69, 74, 76];
    noiseHit(v, t, { type: 'bandpass', f: 700, f2: 5200, sweep: 0.14, q: 1.2, a: 0.13, d: 0.025, g: 0.22 });
    for (var i = 0; i < ch.length; i++) brass(v, th, mtof(ch[i]) * j, 0.15, { g: 0.085, bright: 6, r: 0.28 });
    tone(v, th, { f: 140, f2: 55, glide: 0.12, a: 0.001, d: 0.28, g: 0.65 });
    noiseHit(v, th, { type: 'bandpass', f: 1900, q: 0.8, a: 0.001, d: 0.09, g: 0.32 });
    return v.done();
  });

  // Group chat explosion: a swarm of clashing pings that speeds up, over a stuttering,
  // driven low cluster (C#2 D2 G2), with data shards at the end.
  cue('meltdown', 1.2, [0.45, 1.1], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.39, send: 0.2 }), pool = [76, 77, 82, 83, 70, 71, 88, 89, 79, 80];
    var tt = t, gap = 0.085, i;
    for (i = 0; i < 18; i++) {
      fm(v, tt, { f: mtof(pick(pool)) * jitter(35), ratio: 1.41, index: 1.1, idxDecay: 0.05, a: 0.002, d: 0.13, g: 0.14 + 0.05 * Math.random(), dest: v.pan(rand(-0.8, 0.8)) });
      tt += gap * rand(0.7, 1.2);
      gap = Math.max(0.022, gap * 0.85);
    }
    var lp = c.createBiquadFilter(), sh = c.createWaveShaper(), gate = c.createGain(), out = c.createGain();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.Q.value = 2;
    sh.curve = driveCurve(3);
    lp.connect(sh);
    sh.connect(gate);
    out.gain.value = 0.22;
    gate.connect(out);
    out.connect(v.input);
    gate.gain.setValueAtTime(0, t);
    var g0 = t + 0.1;
    while (g0 < t + 0.95) {
      var on = rand(0.03, 0.07);
      gate.gain.setTargetAtTime(1, g0, 0.004);
      gate.gain.setTargetAtTime(0, g0 + on, 0.006);
      g0 += on + rand(0.02, 0.06);
    }
    tone(v, t, { type: 'sawtooth', f: mtof(37), a: 0.05, hold: 0.7, d: 0.22, g: 0.5, dest: lp });
    tone(v, t, { type: 'sawtooth', f: mtof(38), det: 10, a: 0.05, hold: 0.7, d: 0.22, g: 0.5, dest: lp });
    tone(v, t, { type: 'sawtooth', f: mtof(43), a: 0.05, hold: 0.7, d: 0.22, g: 0.4, dest: lp });
    for (i = 0; i < 6; i++) {
      noiseHit(v, t + 0.45 + i * 0.08 * rand(0.8, 1.2), { type: 'bandpass', f: rand(900, 4000), q: 2, a: 0.001, d: 0.03, g: 0.22, dest: v.pan(rand(-0.6, 0.6)) });
    }
    return v.done();
  });

  // Everyone cooperated: golden D major add9 swell under a rising bell arpeggio.
  cue('pact', 1.3, [0.45, 1.3], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.2, send: 0.26 }), i, ch = [50, 57, 62, 66, 69, 76], top = [81, 86, 90, 93];
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.exponentialRampToValueAtTime(3400, t + 0.5);
    lp.frequency.exponentialRampToValueAtTime(1600, t + 1.1);
    lp.connect(v.input);
    for (i = 0; i < ch.length; i++) padNote(v, t, mtof(ch[i]), { a: 0.3, hold: 0.32, d: 0.42, g: 0.075, dest: lp });
    for (i = 0; i < top.length; i++) fm(v, t + 0.3 + i * 0.1, { f: mtof(top[i]), ratio: 2, index: 0.6, idxDecay: 0.2, a: 0.003, d: 0.42, g: 0.11 });
    tone(v, t, { f: mtof(38), a: 0.3, hold: 0.35, d: 0.5, g: 0.18 });
    noiseHit(v, t, { type: 'highpass', f: 6000, q: 0.5, a: 0.35, hold: 0.05, d: 0.4, g: 0.04 });
    return v.done();
  });

  // Phone notification: two wooden mallet notes rising a fourth (B5 to E6). Original motif.
  cue('notify', 0.45, [0.8, 0.3], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.93, send: 0.12 }), j = jitter(6);
    mallet(v, t, mtof(83) * j, 0.75);
    mallet(v, t + 0.105, mtof(88) * j, 1);
    return v.done();
  });

  // Batch chat message: a small water-drop pop. Tone colours it.
  var CHAT_TONE = { warm: 1.22, neutral: 1, hostile: 0.75, system: 0.9, outsider: 0.62 };
  cue('chat', 0.16, null, function (c, t, b, o) {
    var f = 760 * (CHAT_TONE[o.tone] || 1) * jitter(40);
    var v = new Voice(b, t, o, { gain: 1.5, send: 0.06 });
    tone(v, t, { f: f * 0.55, f2: f * 1.5, glide: 0.035, a: 0.002, d: 0.06, g: 0.5 });
    tone(v, t + 0.02, { f: f * 1.5, a: 0.002, d: 0.05, g: 0.1 });
    if (o.tone === 'hostile') noiseHit(v, t, { type: 'lowpass', f: 600, a: 0.001, d: 0.04, g: 0.25 });
    if (o.tone === 'outsider') tone(v, t + 0.012, { f: f * 0.58, f2: f * 1.43, glide: 0.04, a: 0.002, d: 0.07, g: 0.25 });
    return v.done();
  });

  // A team walks out: a hinge creak, then a door closing far away in a hollow room.
  // Mostly reverb, little dry signal, so it sounds distant.
  cue('leave', 1.4, [0.4, 1.2], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.46, send: 0.9 }), ts = t + 0.42;
    var creak = c.createBiquadFilter();
    creak.type = 'bandpass';
    creak.Q.value = 6;
    creak.frequency.setValueAtTime(650, t);
    creak.frequency.linearRampToValueAtTime(900, t + 0.36);
    creak.connect(v.input);
    tone(v, t, { type: 'sawtooth', f: 34, f2: 52, glide: 0.36, a: 0.1, hold: 0.12, d: 0.15, g: 0.35, dest: creak });
    tone(v, ts, { f: 75, f2: 45, glide: 0.2, a: 0.003, d: 0.55, g: 0.85 });
    noiseHit(v, ts, { type: 'lowpass', f: 340, q: 0.7, a: 0.003, d: 0.22, g: 0.8 });
    noiseHit(v, ts, { type: 'bandpass', f: 190, q: 11, a: 0.008, d: 0.85, g: 0.9 });
    tone(v, ts, { type: 'triangle', f: 110, a: 0.02, d: 0.8, g: 0.1 });
    noiseHit(v, ts + 0.09, { type: 'bandpass', f: 1500, q: 2, a: 0.001, d: 0.02, g: 0.12 });
    return v.done();
  });

  // The board fails to render a team that left: shards of stepped data and short bleeps.
  cue('glitch', 0.4, [0.7, 0.3], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.05, send: 0.08 }), buf = dataBuffer(c), tt = t, i;
    var lp = filter(v, 'lowpass', 6500, 0.7);
    for (i = 0; i < 9; i++) {
      var s = c.createBufferSource(), g = c.createGain(), dur = rand(0.014, 0.045), lvl = rand(0.25, 0.5);
      s.buffer = buf;
      s.playbackRate.value = pick([0.5, 1, 1, 2]);
      g.gain.setValueAtTime(0, tt);
      g.gain.linearRampToValueAtTime(lvl, tt + 0.002);
      g.gain.setValueAtTime(lvl, tt + dur - 0.003);
      g.gain.linearRampToValueAtTime(0, tt + dur);
      s.connect(g);
      g.connect(v.pan(rand(-0.5, 0.5), lp));
      s.start(tt, Math.random() * 0.5);
      v.track(s, tt + dur + 0.01);
      cleanup(s, [g]);
      if (Math.random() < 0.5) tone(v, tt, { type: 'square', f: pick([440, 660, 880, 1320, 1760]), a: 0.001, hold: dur * 0.6, d: 0.01, g: 0.07, dest: lp });
      tt += dur + rand(0.005, 0.03);
    }
    tone(v, tt, { f: 90, f2: 45, glide: 0.06, a: 0.001, d: 0.08, g: 0.4 });
    return v.done();
  });

  // Rubber stamp on paper on a desk.
  cue('stamp', 0.3, [0.75, 0.2], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.84, send: 0.12 }), j = jitter(30);
    tone(v, t, { f: 175 * j, f2: 85, glide: 0.05, a: 0.001, d: 0.09, g: 0.75 });
    noiseHit(v, t, { type: 'lowpass', f: 2100 * j, q: 0.6, a: 0.001, d: 0.05, g: 0.65 });
    noiseHit(v, t, { type: 'bandpass', f: 470 * j, q: 3, a: 0.001, d: 0.09, g: 0.6 });
    noiseHit(v, t, { type: 'highpass', f: 4600, a: 0.0005, d: 0.009, g: 0.28 });
    noiseHit(v, t + 0.13, { type: 'bandpass', f: 1300, q: 1, a: 0.012, d: 0.04, g: 0.07 });
    return v.done();
  });

  // Typewriter key: click, metal ping, small body. Pitch and level vary per keystroke.
  cue('type', 0.08, null, function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 2.7 * rand(0.8, 1.1), send: 0.03, pan: rand(-0.15, 0.15) }), j = jitter(110);
    noiseHit(v, t, { type: 'highpass', f: 3200 * j, a: 0.0005, d: 0.006, g: 0.5 });
    fm(v, t, { f: 1850 * j, ratio: 1.5, index: 0.8, idxDecay: 0.01, a: 0.0005, d: 0.024, g: 0.2 });
    tone(v, t, { f: 270 * j, f2: 180, glide: 0.02, a: 0.001, d: 0.028, g: 0.28 });
    return v.done();
  });

  // A student joined: tiny pentatonic bloop, never the same note twice in a row.
  var JOIN_NOTES = [86, 88, 90, 93, 95, 98];
  cue('join', 0.25, null, function (c, t, b, o) {
    var m = pickOther(JOIN_NOTES, b.lastNote.join);
    b.lastNote.join = m;
    var f = mtof(m) * jitter(6), v = new Voice(b, t, o, { gain: 1, send: 0.1, pan: rand(-0.3, 0.3) });
    tone(v, t, { f: f * 0.75, f2: f, glide: 0.025, a: 0.003, d: 0.15, g: 0.42 });
    fm(v, t, { f: f, ratio: 2, index: 0.3, idxDecay: 0.05, a: 0.003, d: 0.11, g: 0.14 });
    return v.done();
  });

  // 6:00 AM on Day Zero: three bursts of alarm beeps climbing A5, B5, C#6 (the last beep
  // lifts to D6) over a rising swell, landing on a low boom and a bright D major chord.
  cue('dayzeroIntro', 3.2, [0.3, 2.9], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.56, send: 0.24 }), groups = [81, 83, 85], i, k;
    var lp = filter(v, 'lowpass', 4200, 0.7);
    for (i = 0; i < 3; i++) {
      var g0 = t + i * 0.72;
      for (k = 0; k < 4; k++) {
        var f = mtof(groups[i]) * (k === 3 && i === 2 ? cents(100) : 1);
        fm(v, g0 + k * 0.12, { f: f, ratio: 1, index: 0.55, idxEnd: 0.3, idxDecay: 0.05, a: 0.004, hold: 0.045, d: 0.035, g: 0.22, dest: lp });
      }
      tone(v, g0, { f: mtof(38), a: 0.004, d: 0.3, g: 0.5 });
      tone(v, g0, { type: 'triangle', f: mtof(50), a: 0.004, d: 0.18, g: 0.18 });
    }
    var sw = c.createBiquadFilter();
    sw.type = 'lowpass';
    sw.Q.value = 3;
    sw.frequency.setValueAtTime(200, t);
    sw.frequency.exponentialRampToValueAtTime(2400, t + 2.15);
    sw.connect(v.input);
    tone(v, t, { type: 'sawtooth', f: mtof(38), a: 2.0, hold: 0.1, d: 0.12, g: 0.16, dest: sw });
    tone(v, t, { type: 'sawtooth', f: mtof(45), det: 6, a: 2.0, hold: 0.1, d: 0.12, g: 0.12, dest: sw });
    noiseHit(v, t + 0.6, { type: 'highpass', f: 3000, a: 1.5, d: 0.08, g: 0.05 });
    var th = t + 2.18, ch = [50, 57, 62, 66, 69, 74];
    tone(v, th, { f: 110, f2: 40, glide: 0.3, a: 0.002, d: 0.6, g: 0.85 });
    noiseHit(v, th, { type: 'lowpass', f: 900, a: 0.002, d: 0.15, g: 0.5 });
    for (i = 0; i < ch.length; i++) brass(v, th, mtof(ch[i]), 0.5, { g: 0.06, bright: 5, r: 0.5 });
    fm(v, th, { f: mtof(86), ratio: 3, index: 0.5, idxDecay: 0.2, a: 0.002, d: 0.9, g: 0.12 });
    fm(v, th + 0.05, { f: mtof(93), ratio: 3, index: 0.4, idxDecay: 0.2, a: 0.002, d: 0.8, g: 0.07 });
    return v.done();
  });

  // A firm's slot lights up: relay click, power-on glide and a bell. opts.i climbs a
  // D major pentatonic scale, so slots lit in sequence play a rising run.
  var SLOT_NOTES = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95, 98, 100, 102];
  cue('slot', 0.5, [0.85, 0.3], function (c, t, b, o) {
    var i = clamp(Math.round(num(o.i, 0)), 0, SLOT_NOTES.length - 1), f = mtof(SLOT_NOTES[i]) * jitter(5);
    var v = new Voice(b, t, o, { gain: 1.5, send: 0.2 });
    noiseHit(v, t, { type: 'bandpass', f: 3000, q: 1.2, a: 0.0005, d: 0.012, g: 0.38 });
    tone(v, t, { type: 'triangle', f: f * 0.45, f2: f * 0.5, glide: 0.05, a: 0.004, d: 0.16, g: 0.2 });
    fm(v, t + 0.012, { f: f, ratio: 3, index: 0.65, idxDecay: 0.08, a: 0.002, d: 0.42, g: 0.26 });
    tone(v, t, { type: 'sawtooth', f: 100, a: 0.01, d: 0.22, g: 0.06, dest: filter(v, 'lowpass', 500, 0.7) });
    return v.done();
  });

  // A slot stays dark: the same relay click, a hum that sags and dies, an empty box.
  cue('slotDark', 0.65, [0.6, 0.6], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.46, send: 0.3 }), j = jitter(20);
    noiseHit(v, t, { type: 'bandpass', f: 1500 * j, q: 1.5, a: 0.0005, d: 0.014, g: 0.32 });
    tone(v, t + 0.02, { type: 'sawtooth', f: 64, f2: 40, glide: 0.5, a: 0.03, d: 0.42, g: 0.3, dest: filter(v, 'lowpass', 280, 0.7) });
    noiseHit(v, t, { type: 'bandpass', f: 225 * j, q: 13, a: 0.01, d: 0.55, g: 1.2 });
    tone(v, t, { f: 125 * j, f2: 80, glide: 0.06, a: 0.001, d: 0.12, g: 0.38 });
    return v.done();
  });

  // An offer lands: a brighter two-note mallet ping, a small thump of weight, then a
  // cascade of tiny metallic sparkles scattered across the stereo field.
  var SPARKLE = [2637, 2960, 3136, 3520, 3951, 4699];
  cue('offer', 0.95, [0.7, 0.7], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 1.08, send: 0.24 }), j = jitter(6), tt = t + 0.17;
    mallet(v, t, mtof(85) * j, 0.8);
    mallet(v, t + 0.09, mtof(93) * j, 1);
    tone(v, t, { f: 125, f2: 72, glide: 0.08, a: 0.001, d: 0.14, g: 0.3 });
    for (var i = 0; i < 10; i++) {
      fm(v, tt, { f: pick(SPARKLE) * jitter(15), ratio: 2.76, index: 0.45, idxDecay: 0.05, a: 0.001, d: rand(0.12, 0.3), g: 0.075 * (1 - i / 14), dest: v.pan(rand(-0.6, 0.6)) });
      tt += rand(0.022, 0.045);
    }
    return v.done();
  });

  // Winner crowned: brass pickup triplet, D5, F#5, A5, then a full D major chord with a
  // timpani boom. The third drops out early and the filter closes, so the triumph ends on
  // an open, slightly hollow fifth.
  cue('fanfare', 2.6, [0.35, 2.5], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.6, send: 0.34 }), i, tc = t + 1.12;
    var hollow = c.createBiquadFilter();
    hollow.type = 'lowpass';
    hollow.Q.value = 1;
    hollow.frequency.setValueAtTime(6000, t);
    hollow.frequency.setValueAtTime(6000, tc + 0.45);
    hollow.frequency.exponentialRampToValueAtTime(700, tc + 1.6);
    hollow.connect(v.input);
    for (i = 0; i < 3; i++) brass(v, t + i * 0.1, mtof(69), 0.07, { g: 0.15, dest: hollow });
    brass(v, t + 0.31, mtof(74), 0.36, { g: 0.17, dest: hollow });
    brass(v, t + 0.31, mtof(62), 0.36, { g: 0.1, dest: hollow });
    brass(v, t + 0.72, mtof(78), 0.16, { g: 0.15, dest: hollow });
    brass(v, t + 0.92, mtof(81), 0.16, { g: 0.15, dest: hollow });
    var ch = [[38, 1.3], [50, 1.3], [57, 1.3], [62, 1.3], [66, 0.45], [69, 1.3], [74, 1.3], [78, 0.4]];
    for (i = 0; i < ch.length; i++) brass(v, tc, mtof(ch[i][0]), ch[i][1], { g: 0.085, r: ch[i][1] > 1 ? 0.7 : 0.25, dest: hollow });
    tone(v, tc, { f: 98, f2: 45, glide: 0.35, a: 0.002, d: 0.7, g: 0.9 });
    noiseHit(v, tc, { type: 'lowpass', f: 700, a: 0.002, d: 0.2, g: 0.5 });
    noiseHit(v, tc, { type: 'highpass', f: 6500, q: 0.5, a: 0.005, d: 1.2, g: 0.07 });
    return v.done();
  });

  // The board flips: a reverse swell (noise and the board's D minor chord rising out of
  // nothing), then a tape stop (pitch falls toward zero, filter closes) into silence.
  // The ambient bed is ducked to silence for the whole cue and comes back slowly after,
  // so play('flip') followed at once by ambient('warm') lets the warm bed rise from the quiet.
  cue('flip', 2.2, [0.001, 2.4], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.75, send: 0.3 }), sw = 1.05, ts = t + sw, te = ts + 0.85, i, k;
    var ns = c.createBufferSource(), nbp = c.createBiquadFilter(), ng = c.createGain();
    ns.buffer = b.noise;
    ns.loop = true;
    nbp.type = 'bandpass';
    nbp.Q.value = 0.8;
    nbp.frequency.setValueAtTime(500, t);
    nbp.frequency.exponentialRampToValueAtTime(5500, ts);
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.32, ts);
    ng.gain.linearRampToValueAtTime(0, ts + 0.03);
    ns.connect(nbp);
    nbp.connect(ng);
    ng.connect(v.input);
    ns.start(t, Math.random());
    v.track(ns, ts + 0.05);
    cleanup(ns, [nbp, ng]);
    var lp = c.createBiquadFilter(), cg = c.createGain();
    lp.type = 'lowpass';
    lp.Q.value = 1.5;
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.exponentialRampToValueAtTime(3200, ts);
    lp.frequency.exponentialRampToValueAtTime(120, te);
    lp.connect(v.input);
    cg.gain.setValueAtTime(0.0001, t);
    cg.gain.exponentialRampToValueAtTime(1, ts);
    cg.gain.setValueAtTime(1, ts + 0.15);
    cg.gain.linearRampToValueAtTime(0, te);
    cg.connect(lp);
    var ch = [50, 53, 57, 62, 65], det = [-6, 6];
    for (i = 0; i < ch.length; i++) {
      for (k = 0; k < det.length; k++) {
        var f = mtof(ch[i]), s = c.createOscillator(), g = c.createGain();
        s.type = 'sawtooth';
        s.detune.value = det[k];
        s.frequency.setValueAtTime(f * 0.94, t);
        s.frequency.exponentialRampToValueAtTime(f, ts);
        s.frequency.setValueAtTime(f, ts + 0.05);
        s.frequency.linearRampToValueAtTime(f * 0.03, te);
        g.gain.value = 0.05;
        s.connect(g);
        g.connect(cg);
        s.start(t);
        v.track(s, te + 0.02);
        cleanup(s, [g]);
      }
    }
    tone(v, ts, { f: 82, f2: 30, glide: 0.8, a: 0.01, hold: 0.3, d: 0.4, g: 0.45 });
    return v.done();
  });

  // A team's life card turns over: a soft rolled piano cluster. Successive reveals walk
  // through D, Bm, G and A colours (opts.i picks one; without it they cycle).
  var REVEAL = [[62, 69, 74, 76, 78], [59, 66, 69, 73, 74], [55, 62, 66, 69, 71], [57, 64, 69, 71, 73]];
  cue('reveal', 1.3, [0.6, 1.0], function (c, t, b, o) {
    var idx = o.i != null ? Math.abs(Math.round(num(o.i, 0))) : b.revealCount++;
    var vc = REVEAL[idx % REVEAL.length], v = new Voice(b, t, o, { gain: 1, send: 0.34 });
    for (var i = 0; i < vc.length; i++) {
      piano(v, t + i * 0.032 + rand(0, 0.012), mtof(vc[i]), 0.5 + 0.12 * Math.random() + (i === vc.length - 1 ? 0.1 : 0), { d: 1.2 });
    }
    return v.done();
  });

  // Week 1 heartbeat: lub-dub, with enough upper body to survive small speakers.
  function beat(v, t, k) {
    tone(v, t, { f: 64, f2: 42, glide: 0.09, a: 0.004, d: 0.15, g: 0.85 * k });
    tone(v, t, { type: 'triangle', f: 120, f2: 80, glide: 0.06, a: 0.004, d: 0.09, g: 0.3 * k });
    noiseHit(v, t, { type: 'lowpass', f: 240, q: 0.8, a: 0.004, d: 0.07, g: 0.55 * k });
  }
  cue('heartbeat', 0.5, [0.8, 0.4], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.83, send: 0.05 });
    beat(v, t, 1);
    beat(v, t + 0.18, 0.72);
    return v.done();
  });

  // Warm pad bloom for the reveal: D major 9 opening up, two soft piano notes on top.
  cue('warm', 3.4, [0.5, 2.4], function (c, t, b, o) {
    var v = new Voice(b, t, o, { gain: 0.9, send: 0.45 }), ch = [50, 57, 64, 66, 73], i;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.4;
    lp.frequency.setValueAtTime(320, t);
    lp.frequency.exponentialRampToValueAtTime(2300, t + 0.9);
    lp.frequency.exponentialRampToValueAtTime(1100, t + 2.8);
    lp.connect(v.input);
    for (i = 0; i < ch.length; i++) padNote(v, t + i * 0.04, mtof(ch[i]), { a: 0.7, hold: 0.9, d: 1.4, g: 0.085, dest: lp });
    tone(v, t, { f: mtof(38), a: 0.6, hold: 0.9, d: 1.1, g: 0.16 });
    piano(v, t + 0.5, mtof(78), 0.45, { d: 1.8 });
    piano(v, t + 0.62, mtof(81), 0.38, { d: 1.8 });
    return v.done();
  });

  // A student's sentence appears: soft pop plus a bell note from the D major pentatonic.
  var SENT_NOTES = [74, 76, 78, 81, 83, 86];
  cue('sentence', 0.4, null, function (c, t, b, o) {
    var m = pickOther(SENT_NOTES, b.lastNote.sentence);
    b.lastNote.sentence = m;
    var v = new Voice(b, t, o, { gain: 1.36, send: 0.2, pan: rand(-0.25, 0.25) });
    tone(v, t, { f: 430, f2: 920, glide: 0.022, a: 0.002, d: 0.05, g: 0.32 });
    fm(v, t + 0.012, { f: mtof(m) * jitter(5), ratio: 1, index: 0.6, idxDecay: 0.12, a: 0.003, d: 0.42, g: 0.24 });
    return v.done();
  });

  /* ---------------------------------------------------------- ambient beds */
  // A scene owns a gain into the ambient bus, a reverb send, any continuous oscillators,
  // and a schedule(until) method that books notes ahead of time (lookahead scheduler).

  function sceneBase(c, b, kind, trim) {
    var s = { kind: kind, c: c, b: b, oscs: [], next: 0, step: 0, stopAt: Infinity, deadAt: Infinity, stopped: false };
    s.out = c.createGain();
    s.out.gain.value = 0;
    s.out.connect(b.ambIn);
    s.trim = c.createGain();
    s.trim.gain.value = trim == null ? 1 : trim;
    s.trim.connect(s.out);
    s.send = c.createGain();
    s.send.gain.value = 0.25;
    s.out.connect(s.send);
    s.send.connect(b.ambSend);
    s.v = { c: c, b: b, input: s.trim, track: function (src, at) { src.stop(at); return src; } };
    s.sink = function (node) { return { c: c, b: b, input: node, track: s.v.track }; };
    s.keep = function (o) { s.oscs.push(o); return o; };
    s.start = function (t, f) {
      s.out.gain.setValueAtTime(0, t);
      s.out.gain.linearRampToValueAtTime(1, t + f);
      s.next = t + 0.05;
      for (var i = 0; i < s.oscs.length; i++) s.oscs[i].start(t);
    };
    s.stop = function (t, f) {
      if (s.stopped) return;
      s.stopped = true;
      rampTo(s.out.gain, 0, t, f);
      for (var i = 0; i < s.oscs.length; i++) { try { s.oscs[i].stop(t + f + 0.05); } catch (e) { /* ignore */ } }
      s.stopAt = t + f;
      s.deadAt = t + f + 0.6;
    };
    s.dispose = function () {
      try { s.out.disconnect(); } catch (e) { /* ignore */ }
      try { s.send.disconnect(); } catch (e2) { /* ignore */ }
    };
    s.schedule = function () {};
    return s;
  }

  // Tension bed, levels 1..5 (week 5 to week 1). One engine for all five levels: changing
  // level ramps tempo, filter, loudness and the dissonant colour layers over 1.5 s.
  //   drone: D1/D2 saws through a resonant low-pass whose cutoff opens with each week
  //   colour layers arrive in order: A2 (fifth), F3 (minor third), Bb2 (minor sixth),
  //     Eb3 (flat second), G#2 (tritone)
  //   pulse: filtered D2 plucks on the beat, eighths from level 3, a Phrygian Eb lean at
  //     level 4+, clock ticks on the off-beats from level 2, a quiet heartbeat at level 5
  var LEVELS = {
    1: { bpm: 64, cut: 240, vol: 0.5, mix: [1, 0, 0, 0, 0], eighths: 0, tick: 0, heart: 0 },
    2: { bpm: 72, cut: 330, vol: 0.6, mix: [1, 0.8, 0, 0, 0], eighths: 0, tick: 0.35, heart: 0 },
    3: { bpm: 82, cut: 460, vol: 0.72, mix: [1, 1, 0.7, 0, 0], eighths: 0.6, tick: 0.6, heart: 0 },
    4: { bpm: 92, cut: 640, vol: 0.85, mix: [1, 1, 1, 0.7, 0], eighths: 0.8, tick: 0.8, heart: 0 },
    5: { bpm: 104, cut: 880, vol: 1, mix: [1, 1, 1, 1, 0.8], eighths: 1, tick: 1, heart: 1 }
  };

  function ambientHeart(v, t) {
    tone(v, t, { f: 60, f2: 42, glide: 0.08, a: 0.004, d: 0.13, g: 0.45 });
    tone(v, t, { type: 'triangle', f: 110, f2: 75, glide: 0.06, a: 0.004, d: 0.07, g: 0.12 });
    noiseHit(v, t, { type: 'lowpass', f: 200, q: 0.8, a: 0.004, d: 0.06, g: 0.3 });
    tone(v, t + 0.17, { f: 66, f2: 46, glide: 0.07, a: 0.004, d: 0.11, g: 0.3 });
    tone(v, t + 0.17, { type: 'triangle', f: 120, f2: 82, glide: 0.05, a: 0.004, d: 0.06, g: 0.08 });
  }

  function tensionScene(c, b, level) {
    var s = sceneBase(c, b, 'tension', 0.31), P = LEVELS[level], R = 38, i;
    s.level = level;
    s.send.gain.value = 0.18;
    var lvl = c.createGain();
    lvl.gain.value = P.vol;
    lvl.connect(s.trim);
    var flt = c.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 3;
    flt.frequency.value = P.cut;
    var drone = c.createGain();
    drone.gain.value = 0.5;
    flt.connect(drone);
    drone.connect(lvl);
    var pulses = c.createGain();
    pulses.connect(lvl);
    var pv = s.sink(pulses);
    var lfo = s.keep(c.createOscillator()), lfoG = c.createGain();
    lfo.frequency.value = 0.07;
    lfoG.gain.value = P.cut * 0.3;
    lfo.connect(lfoG);
    lfoG.connect(flt.frequency);
    function drn(type, m, det, g, dest) {
      var o = s.keep(c.createOscillator()), gg = c.createGain();
      o.type = type;
      o.frequency.value = mtof(m);
      o.detune.value = det;
      gg.gain.value = g;
      o.connect(gg);
      gg.connect(dest);
    }
    drn('sawtooth', R, -7, 0.3, flt);
    drn('sawtooth', R, 6, 0.3, flt);
    drn('triangle', R - 12, 0, 0.45, flt);
    var defs = [[R + 7, 0.22], [R + 15, 0.13], [R + 8, 0.12], [R + 13, 0.1], [R + 6, 0.1]], layers = [];
    for (i = 0; i < defs.length; i++) {
      var lg = c.createGain();
      lg.gain.value = P.mix[i];
      lg.connect(flt);
      drn('sawtooth', defs[i][0], rand(-5, 5), defs[i][1], lg);
      layers.push(lg);
    }
    s.setLevel = function (L, t) {
      var Q = LEVELS[L];
      if (!Q) return;
      s.level = L;
      rampTo(flt.frequency, Q.cut, t, XFADE);
      rampTo(lfoG.gain, Q.cut * 0.3, t, XFADE);
      rampTo(lvl.gain, Q.vol, t, XFADE);
      for (var k = 0; k < layers.length; k++) rampTo(layers[k].gain, Q.mix[k], t, XFADE);
    };
    function pulse(t, vel) {
      var Q = LEVELS[s.level], o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = mtof((s.level >= 4 && s.step % 16 === 15) ? R + 1 : R);
      f.type = 'lowpass';
      f.Q.value = 6;
      f.frequency.setValueAtTime(140 + Q.cut * 1.4 * vel, t);
      f.frequency.setTargetAtTime(120, t, 0.07);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.42 * vel, t + 0.005);
      g.gain.setTargetAtTime(0, t + 0.005, 0.09);
      o.connect(f);
      f.connect(g);
      g.connect(pulses);
      o.start(t);
      o.stop(t + 0.6);
      cleanup(o, [f, g]);
    }
    s.schedule = function (until) {
      until = Math.min(until, s.stopAt);
      while (s.next < until) {
        var Q = LEVELS[s.level], t = s.next, pos = s.step % 8, on = pos % 2 === 0;
        if (on) pulse(t, pos === 0 ? 1 : 0.78);
        else if (Q.eighths) pulse(t, 0.5 * Q.eighths);
        if (!on && Q.tick) noiseHit(pv, t, { type: 'highpass', f: 6500, q: 0.7, a: 0.0005, d: 0.014, g: 0.08 * Q.tick });
        if (on && Q.heart) ambientHeart(pv, t);
        s.next += 30 / Q.bpm;
        s.step++;
      }
    };
    return s;
  }

  // Day Zero, 6 AM: brighter maj9 pads moving D, Bm, G, A every 8 s, a tick-tock clock
  // twice a second, a soft low pulse every 2 s and the odd morning bell.
  var DZ_CHORDS = [[50, 57, 64, 66, 73], [47, 54, 61, 62, 69], [43, 55, 62, 66, 69], [45, 57, 61, 64, 71]];
  function dayzeroScene(c, b) {
    var s = sceneBase(c, b, 'dayzero', 1.26);
    s.send.gain.value = 0.32;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.6;
    lp.frequency.value = 1700;
    lp.connect(s.trim);
    var lfo = s.keep(c.createOscillator()), lg = c.createGain();
    lfo.frequency.value = 0.05;
    lg.gain.value = 500;
    lfo.connect(lg);
    lg.connect(lp.frequency);
    var pads = s.sink(lp);
    s.schedule = function (until) {
      until = Math.min(until, s.stopAt);
      while (s.next < until) {
        var t = s.next, k = s.step, tick = k % 2 === 0, i;
        noiseHit(s.v, t, { type: 'bandpass', f: tick ? 2900 : 2300, q: 4, a: 0.0005, d: 0.02, g: 0.35 });
        tone(s.v, t, { f: tick ? 1650 : 1250, a: 0.0008, d: 0.018, g: 0.07 });
        if (k % 16 === 0) {
          var ch = DZ_CHORDS[(k / 16) % DZ_CHORDS.length];
          for (i = 0; i < ch.length; i++) padNote(pads, t + i * 0.03, mtof(ch[i]), { a: 1.6, hold: 6.9, d: 2.5, g: 0.034 });
        }
        if (k % 4 === 0) tone(s.v, t, { type: 'triangle', f: mtof(38), a: 0.01, d: 0.5, g: 0.14 });
        if (k % 8 === 4 && Math.random() < 0.75) {
          fm(s.v, t, { f: mtof(pick([78, 81, 83, 86, 88])), ratio: 3, index: 0.35, idxDecay: 0.2, a: 0.003, d: 1.4, g: 0.05 });
        }
        s.next += 0.5;
        s.step++;
      }
    };
    return s;
  }

  // The flip, ten years later: 64 BPM, one chord per bar, soft broken-chord piano over a pad.
  // Dmaj7, A/C#, Bm7, Gmaj7, D/F#, Em7, then a borrowed Gm6 (the bittersweet turn), Asus4 to A.
  var WARM = [
    { bass: 50, pad: [50, 57, 61, 66], top: [69, 73, 74, 78] },
    { bass: 49, pad: [49, 57, 64, 69], top: [69, 73, 76, 81] },
    { bass: 47, pad: [47, 54, 57, 62], top: [66, 69, 71, 74] },
    { bass: 43, pad: [55, 59, 62, 66], top: [67, 71, 74, 78] },
    { bass: 42, pad: [50, 54, 57, 62], top: [66, 69, 74, 78] },
    { bass: 40, pad: [52, 55, 59, 62], top: [64, 67, 71, 74] },
    { bass: 43, pad: [50, 52, 55, 58], top: [62, 64, 67, 70] },
    { bass: 45, pad: [52, 57, 62, 64], top: [64, 69, 74, 76], top2: [64, 69, 73, 76] }
  ];
  // [eighth in bar, chord tone (-1 = bass), velocity, probability]: humanised broken chords.
  var WARM_PAT = [[0, -1, 0.5, 1], [0, 0, 0.3, 1], [1, 1, 0.27, 0.85], [2, 2, 0.32, 1], [3, 3, 0.3, 0.7],
    [4, 1, 0.28, 1], [5, 2, 0.26, 0.6], [6, 3, 0.3, 0.9], [7, 2, 0.22, 0.4]];

  function warmScene(c, b) {
    var s = sceneBase(c, b, 'warm', 1), E = 30 / 64;
    s.send.gain.value = 0.5;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.3;
    lp.frequency.value = 1300;
    lp.connect(s.trim);
    var keys = c.createGain();
    keys.connect(s.trim);
    var pads = s.sink(lp), kv = s.sink(keys);
    s.schedule = function (until) {
      until = Math.min(until, s.stopAt);
      while (s.next < until) {
        var t = s.next, e = s.step % 8, ch = WARM[Math.floor(s.step / 8) % WARM.length], i;
        if (e === 0) {
          for (i = 0; i < ch.pad.length; i++) padNote(pads, t + i * 0.02, mtof(ch.pad[i]), { a: 1.1, hold: 2.4, d: 1.8, g: 0.032 });
        }
        for (i = 0; i < WARM_PAT.length; i++) {
          var p = WARM_PAT[i];
          if (p[0] !== e || Math.random() > p[3]) continue;
          var top = (e >= 4 && ch.top2) ? ch.top2 : ch.top, m = p[1] < 0 ? ch.bass : top[p[1]];
          piano(kv, t + (p[1] < 0 ? 0 : 0.012) + rand(-0.006, 0.012), mtof(m), clamp(p[2] + rand(-0.05, 0.05), 0.1, 1), { d: 2.0 });
        }
        s.next += E;
        s.step++;
      }
    };
    return s;
  }

  function makeScene(c, b, level) {
    if (level === 'dayzero') return dayzeroScene(c, b);
    if (level === 'warm') return warmScene(c, b);
    return tensionScene(c, b, level);
  }

  // Ambient controller for one bus: crossfades scenes, or retunes the tension bed in place.
  function Amb(b) {
    this.b = b;
    this.scene = null;
    this.fading = [];
    this.level = 0;
  }
  Amb.prototype.set = function (level, t) {
    if (level === this.level) return;
    var s = this.scene;
    if (s && s.kind === 'tension' && typeof level === 'number' && level > 0) {
      s.setLevel(level, t);
      this.level = level;
      return;
    }
    if (s) {
      s.schedule(t);
      s.stop(t, XFADE);
      this.fading.push(s);
      this.scene = null;
    }
    this.level = level;
    if (level !== 0) {
      this.scene = makeScene(this.b.c, this.b, level);
      this.scene.start(t, XFADE);
    }
  };
  // Books notes up to `until`. now < 0 means offline (never dispose).
  Amb.prototype.pump = function (until, now) {
    if (this.scene) this.scene.schedule(until);
    for (var i = this.fading.length - 1; i >= 0; i--) {
      var s = this.fading[i];
      if (now >= 0 && now > s.deadAt) {
        s.dispose();
        this.fading.splice(i, 1);
      } else {
        s.schedule(until);
      }
    }
    return !!this.scene || this.fading.length > 0;
  };

  function normLevel(l) {
    if (typeof l === 'string') {
      var s = l.toLowerCase().replace(/[\s_-]/g, '');
      if (s === 'dayzero' || s === 'day0') return 'dayzero';
      if (s === 'warm' || s === 'flip' || s === 'life') return 'warm';
      if (s === 'off' || s === 'none' || s === '') return 0;
    }
    if (l === false || l === null || l === undefined) return 0;
    var n = num(l, NaN);
    if (n !== n) return null;
    return clamp(Math.round(n), 0, 5);
  }

  /* ---------------------------------------------------------------- engine */

  // Per-cue voice limits. gap = minimum spacing between starts (rapid calls are spread out
  // instead of stacking), max = concurrent instances, low = dropped first when the whole
  // mix is busy, jit = random start offset so repeats never land on a rigid grid.
  var LIMITS = {
    join: { gap: 0.045, max: 6, low: 1, jit: 0.012 },
    chat: { gap: 0.07, max: 5, low: 1, jit: 0.01 },
    type: { gap: 0.03, max: 8, low: 1, jit: 0.006 },
    sentence: { gap: 0.09, max: 5, low: 1, jit: 0.01 },
    tick: { gap: 0.25, max: 2 },
    tickFinal: { gap: 0.25, max: 2 },
    notify: { gap: 0.08, max: 4, jit: 0.01 },
    offer: { gap: 0.12, max: 4 },
    slot: { gap: 0.05, max: 10 },
    slotDark: { gap: 0.05, max: 8 },
    gain: { gap: 0.06, max: 6 },
    bigGain: { gap: 0.1, max: 4 },
    loss: { gap: 0.06, max: 6 },
    hit: { gap: 0.08, max: 4 },
    gift: { gap: 0.08, max: 4 },
    stamp: { gap: 0.06, max: 4 },
    cardFlip: { gap: 0.05, max: 6 },
    whoosh: { gap: 0.1, max: 3 },
    lock: { gap: 0.1, max: 2 },
    glitch: { gap: 0.06, max: 4 },
    heartbeat: { gap: 0.3, max: 2 },
    reveal: { gap: 0.1, max: 4 },
    leave: { gap: 0.2, max: 2 },
    combo: { gap: 0.15, max: 2 },
    meltdown: { gap: 0.3, max: 1 },
    pact: { gap: 0.3, max: 1 },
    dayzeroIntro: { gap: 0.5, max: 1 },
    fanfare: { gap: 0.5, max: 1 },
    flip: { gap: 0.5, max: 1 },
    warm: { gap: 0.3, max: 2 }
  };
  var LIMIT_DEFAULT = { gap: 0.03, max: 4 };

  function hasCue(n) { return typeof n === 'string' && Object.prototype.hasOwnProperty.call(CUES, n); }

  function activeCount(b, now) {
    var n = 0;
    for (var k in b.voices) {
      if (!Object.prototype.hasOwnProperty.call(b.voices, k)) continue;
      var a = b.voices[k];
      for (var i = 0; i < a.length; i++) if (a[i] > now) n++;
    }
    return n;
  }

  // Dip the ambient bus (dry and reverb send) to `depth` from t, hold, then recover.
  // Overlapping ducks keep the deepest level and the latest end.
  function duck(b, t, now, depth, hold) {
    var active = now < b.duckEnd;
    var level = active ? Math.min(depth, b.duckLevel) : depth;
    var end = Math.max(active ? b.duckEnd : 0, t + hold);
    if (active && level >= b.duckLevel && end <= b.duckEnd) return;
    b.duckLevel = level;
    b.duckEnd = end;
    var ps = [b.duck.gain, b.duckSend.gain];
    for (var i = 0; i < ps.length; i++) {
      holdParam(ps[i], t);
      ps[i].setTargetAtTime(level, t, 0.03);
      ps[i].setTargetAtTime(1, end, 0.4);
    }
  }

  // Schedule one cue on a bus, applying the voice limits. o._now overrides the clock for
  // offline sequences.
  function trigger(b, name, o) {
    var def = CUES[name], c = b.c, now = o._now != null ? o._now : c.currentTime;
    var lim = LIMITS[name] || LIMIT_DEFAULT, prev = b.voices[name] || [], live = [], i;
    for (i = 0; i < prev.length; i++) if (prev[i] > now) live.push(prev[i]);
    b.voices[name] = live;
    if (live.length >= lim.max || (lim.low && activeCount(b, now) >= GLOBAL_MAX)) { b.dropped++; return false; }
    var delay = clamp(num(o.delay, 0), 0, 30), t = now + 0.012 + delay, last = b.last[name];
    if (last != null && t < last + lim.gap) t = last + lim.gap;
    if (lim.jit) t += rand(0, lim.jit);
    if (t - now - delay > 1.5) { b.dropped++; return false; }
    var len = def.fn(c, t, b, o);
    if (!(len > 0)) len = def.len;
    live.push(t + len);
    b.last[name] = t;
    b.started++;
    if (def.duck) duck(b, t, now, def.duck[0], def.duck[1]);
    return true;
  }

  /* ------------------------------------------------------------- live state */

  var ctx = null, bus = null, amb = null, timer = null, lastError = null;
  var muted = false, volume = 1, wanted = 0;

  function note(e) { lastError = String((e && e.stack) || e); }

  function masterTarget() { return muted ? 0 : volume * volume; }

  function applyMaster(fast) {
    if (!ctx || !bus) return;
    var now = ctx.currentTime, p = bus.master.gain;
    holdParam(p, now);
    // Mute: -40 dB within 20 ms. Unmute and volume: settled within about 70 ms.
    p.setTargetAtTime(masterTarget(), now, muted ? 0.004 : 0.015);
  }

  function lookahead() {
    try { if (root.document && root.document.hidden) return 1.6; } catch (e) { /* ignore */ }
    return 0.45;
  }

  function pump() {
    try {
      if (!ctx || !amb) return;
      var now = ctx.currentTime;
      if (!amb.pump(now + lookahead(), now) && timer) {
        root.clearInterval(timer);
        timer = null;
      }
    } catch (e) { note(e); }
  }

  function ensureTimer() {
    if (!timer && root.setInterval) timer = root.setInterval(pump, 100);
    pump();
  }

  function resume() {
    try {
      if (ctx && ctx.state !== 'running' && ctx.state !== 'closed' && ctx.resume) {
        var p = ctx.resume();
        if (p && p.then) p.then(function () { pump(); }, function () { /* not allowed yet */ });
      }
    } catch (e) { /* ignore */ }
  }

  // False only when the browser reports that the page has never had a user gesture. Creating
  // an AudioContext then would log an autoplay warning and leave it suspended, so init()
  // waits and the gesture listener below creates it on the first press or click.
  function gestureSeen() {
    try {
      var ua = root.navigator && root.navigator.userActivation;
      if (ua && ua.hasBeenActive === false) return false;
    } catch (e) { /* ignore */ }
    return true;
  }

  function init() {
    try {
      if (!AC) return false;
      if (ctx && ctx.state === 'closed') { ctx = null; bus = null; amb = null; }
      if (!ctx) {
        if (!gestureSeen()) return false;
        try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e1) { ctx = new AC(); }
        bus = makeBus(ctx, ctx.destination);
        bus.master.gain.value = masterTarget();
        amb = new Amb(bus);
        if (wanted !== 0) {
          amb.set(wanted, ctx.currentTime);
          ensureTimer();
        }
      }
      resume();
      return true;
    } catch (e) {
      note(e);
      return false;
    }
  }

  function play(name, opts) {
    try {
      if (!ctx || !bus || muted || !hasCue(name)) return false;
      if (ctx.state !== 'running') { resume(); return false; }
      return trigger(bus, name, (opts && typeof opts === 'object') ? opts : {});
    } catch (e) {
      note(e);
      return false;
    }
  }

  function ambient(level) {
    try {
      var lv = normLevel(level);
      if (lv === null) return false;
      wanted = lv;
      if (!ctx || !amb) return false;
      amb.set(lv, ctx.currentTime);
      ensureTimer();
      return true;
    } catch (e) {
      note(e);
      return false;
    }
  }

  function setMuted(m) {
    try {
      muted = !!m;
      applyMaster(true);
    } catch (e) { note(e); }
    return muted;
  }

  function isMuted() { return muted; }

  function setVolume(v) {
    try {
      volume = clamp(num(v, volume), 0, 1);
      applyMaster(false);
    } catch (e) { note(e); }
    return volume;
  }

  // Safety net: the first real gesture on the page creates or resumes the context, in case
  // the host forgets to call init(). Capture phase, passive, never blocks anything.
  try {
    if (AC && root.addEventListener) {
      var onGesture = function () {
        try { if (!ctx || ctx.state !== 'running') init(); } catch (e) { /* ignore */ }
      };
      var evs = ['pointerdown', 'keydown', 'touchend', 'mousedown'];
      for (var gi = 0; gi < evs.length; gi++) root.addEventListener(evs[gi], onGesture, { capture: true, passive: true });
      if (root.document && root.document.addEventListener) {
        root.document.addEventListener('visibilitychange', function () {
          try { if (ctx && !root.document.hidden) resume(); } catch (e) { /* ignore */ }
        });
      }
    }
  } catch (e) { /* ignore */ }

  /* ------------------------------------------------------------ test hooks */

  // steps: [{ at: seconds, cue: name, opts: {} } | { at: seconds, ambient: level }]
  function renderSequence(steps, c, dest, seconds) {
    var b = makeBus(c, dest || c.destination), a = new Amb(b), end = 0, i, k;
    var list = (steps || []).slice().sort(function (x, y) { return num(x.at, 0) - num(y.at, 0); });
    for (i = 0; i < list.length; i++) {
      var s = list[i], at = Math.max(0, num(s.at, 0));
      if (s.ambient !== undefined) {
        var lv = normLevel(s.ambient);
        if (lv !== null) {
          a.pump(at, -1);
          a.set(lv, at);
        }
      } else if (hasCue(s.cue)) {
        var o = {}, src = s.opts || {};
        for (k in src) if (Object.prototype.hasOwnProperty.call(src, k)) o[k] = src[k];
        o._now = at;
        if (trigger(b, s.cue, o)) end = Math.max(end, at + CUES[s.cue].len);
      }
    }
    var total = seconds || (c.length && c.sampleRate ? c.length / c.sampleRate : end + 3);
    a.pump(total, -1);
    return { bus: b, amb: a, end: end };
  }

  function renderCue(name, c, dest, opts) {
    var o = opts || {}, count = clamp(Math.round(num(o.count, 1)), 1, 200), spacing = Math.max(0, num(o.spacing, 0)), steps = [];
    for (var i = 0; i < count; i++) steps.push({ at: i * spacing, cue: name, opts: o });
    var r = renderSequence(steps, c, dest);
    return { end: r.end, started: r.bus.started, dropped: r.bus.dropped };
  }

  function offlineCtx(seconds, sr) {
    if (!OAC) return null;
    sr = sr || 48000;
    return new OAC(2, Math.max(1, Math.ceil(seconds * sr)), sr);
  }

  function finish(c, info) {
    return c.startRendering().then(function (buf) {
      try { buf.info = info; } catch (e) { /* ignore */ }
      return buf;
    });
  }

  function offline(name, opts, sr) {
    try {
      if (!hasCue(name)) return Promise.resolve(null);
      var o = opts || {}, n = Math.max(1, num(o.count, 1)), sp = Math.max(0, num(o.spacing, 0));
      var c = offlineCtx(CUES[name].len + 2.8 + (n - 1) * Math.max(sp, 0.06), sr);
      if (!c) return Promise.resolve(null);
      return finish(c, renderCue(name, c, c.destination, o));
    } catch (e) {
      note(e);
      return Promise.resolve(null);
    }
  }

  function offlineAmbient(level, seconds, sr) {
    try {
      var c = offlineCtx(seconds, sr);
      if (!c) return Promise.resolve(null);
      renderSequence([{ at: 0, ambient: level }], c, c.destination, seconds);
      return finish(c, { level: level, seconds: seconds });
    } catch (e) {
      note(e);
      return Promise.resolve(null);
    }
  }

  function offlineSequence(steps, seconds, sr) {
    try {
      var c = offlineCtx(seconds, sr);
      if (!c) return Promise.resolve(null);
      var r = renderSequence(steps, c, c.destination, seconds);
      return finish(c, { end: r.end, started: r.bus.started, dropped: r.bus.dropped });
    } catch (e) {
      note(e);
      return Promise.resolve(null);
    }
  }

  function stats() {
    var s = {
      ready: !!ctx, state: ctx ? ctx.state : 'none', sampleRate: ctx ? ctx.sampleRate : 0,
      baseLatency: ctx && ctx.baseLatency ? ctx.baseLatency : 0, muted: muted, volume: volume,
      ambient: amb ? amb.level : wanted, scenes: 0, active: 0, started: 0, dropped: 0, byCue: {}, lastError: lastError
    };
    try {
      if (amb) s.scenes = (amb.scene ? 1 : 0) + amb.fading.length;
      if (bus && ctx) {
        var now = ctx.currentTime;
        for (var k in bus.voices) {
          if (!Object.prototype.hasOwnProperty.call(bus.voices, k)) continue;
          var n = 0, a = bus.voices[k];
          for (var i = 0; i < a.length; i++) if (a[i] > now) n++;
          if (n) s.byCue[k] = n;
          s.active += n;
        }
        s.started = bus.started;
        s.dropped = bus.dropped;
      }
      // Chrome's playout counters, when available: fallback frames mean the audio thread
      // missed a deadline (an audible glitch).
      var ps = ctx && ctx.playoutStats;
      if (ps) s.playout = { fallbackFramesEvents: ps.fallbackFramesEvents, fallbackDuration: ps.fallbackDuration, totalDuration: ps.totalDuration };
    } catch (e) { /* ignore */ }
    return s;
  }

  // Analyser on the final output (after master volume), for meters and tests.
  function tap() {
    try {
      if (!ctx || !bus) return null;
      if (!bus.tap) {
        bus.tap = ctx.createAnalyser();
        bus.tap.fftSize = 2048;
        bus.master.connect(bus.tap);
      }
      return bus.tap;
    } catch (e) { return null; }
  }

  var names = [];
  for (var cn in CUES) if (Object.prototype.hasOwnProperty.call(CUES, cn)) names.push(cn);

  root.DZAudio = {
    init: init,
    play: play,
    ambient: ambient,
    setMuted: setMuted,
    isMuted: isMuted,
    setVolume: setVolume,
    _cues: names,
    _cueLength: function (n) { return hasCue(n) ? CUES[n].len : 0; },
    _render: function (n, c, d, o) {
      try { return hasCue(n) ? renderCue(n, c, d, o) : null; } catch (e) { note(e); return null; }
    },
    _renderAmbient: function (level, c, d, seconds) {
      try { renderSequence([{ at: 0, ambient: level }], c, d, seconds); return seconds; } catch (e) { note(e); return 0; }
    },
    _renderSequence: function (steps, c, d, seconds) {
      try { var r = renderSequence(steps, c, d, seconds); return { end: r.end, started: r.bus.started, dropped: r.bus.dropped }; } catch (e) { note(e); return null; }
    },
    _offline: offline,
    _offlineAmbient: offlineAmbient,
    _offlineSequence: offlineSequence,
    _stats: stats,
    _tap: tap,
    _lastError: function () { return lastError; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
