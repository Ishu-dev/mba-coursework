/* Elysium Falls: scene art (SVG) + procedural music and sound effects (Web Audio). No external files. */
(function () {
  'use strict';

  // make sure phones get a proper mobile layout
  if (!document.querySelector('meta[name=viewport]')) { var mv = document.createElement('meta'); mv.name = 'viewport'; mv.content = 'width=device-width, initial-scale=1'; document.head.appendChild(mv); }

  /* ======================================================= AUDIO ======================================================= */
  var ctx = null, master, musicBus, sfxBus, padFilter, windGain, muted = false, mood = 'calm', nextTime = 0, step = 0, chordIx = 0, timer = null;
  try { muted = localStorage.getItem('elysium-muted') === '1'; } catch (e) {}

  var MOODS = {
    calm:  { root: 50, bpm: 84,  arp: 0.55, cutoff: 1900, heart: 0,    wind: 0,     chords: [[0,4,7,11],[-3,0,4,7],[5,9,12,16],[7,11,14,18]] },
    hope:  { root: 53, bpm: 92,  arp: 0.7,  cutoff: 2600, heart: 0,    wind: 0,     chords: [[0,4,7,14],[-5,-1,2,7],[-3,0,4,9],[5,9,12,16]] },
    tense: { root: 45, bpm: 104, arp: 0.65, cutoff: 1250, heart: 0.35, wind: 0.025, chords: [[0,3,7,10],[-4,0,3,7],[-2,2,5,9],[-5,-1,2,7]] },
    dread: { root: 38, bpm: 70,  arp: 0.28, cutoff: 650,  heart: 0.6,  wind: 0.06,  chords: [[0,3,6,10],[1,4,8,13],[0,3,7,12],[-1,3,6,11]] }
  };
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function noiseBuffer(sec) {
    var b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  function initAudio() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.7; sfxBus.connect(master);
    padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = MOODS[mood].cutoff; padFilter.Q.value = 0.7;
    padFilter.connect(musicBus);
    // simple echo for space
    var dl = ctx.createDelay(1.0), fb = ctx.createGain(), wet = ctx.createGain();
    dl.delayTime.value = 0.36; fb.gain.value = 0.32; wet.gain.value = 0.25;
    padFilter.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(musicBus);
    // wind bed
    var wn = ctx.createBufferSource(); wn.buffer = noiseBuffer(4); wn.loop = true;
    var wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.6;
    var lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.08; lg.gain.value = 300; lfo.connect(lg); lg.connect(wf.frequency); lfo.start();
    windGain = ctx.createGain(); windGain.gain.value = MOODS[mood].wind;
    wn.connect(wf); wf.connect(windGain); windGain.connect(musicBus); wn.start();
    nextTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 25);
    updateBtn();
  }

  function pad(notes, t, dur) {
    notes.forEach(function (n, i) {
      [-7, 7].forEach(function (det) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + 1.4); g.gain.setValueAtTime(0.045, t + dur - 1.2); g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
        o.connect(g); g.connect(padFilter); o.start(t); o.stop(t + dur + 0.7);
      });
    });
    var s = ctx.createOscillator(), sg = ctx.createGain();
    s.type = 'sine'; s.frequency.value = mtof(notes[0] - 12);
    sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(0.18, t + 1); sg.gain.setValueAtTime(0.18, t + dur - 0.8); sg.gain.linearRampToValueAtTime(0, t + dur + 0.5);
    s.connect(sg); sg.connect(musicBus); s.start(t); s.stop(t + dur + 0.6);
  }
  function pluck(n, t, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = mtof(n);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
    o.connect(g); g.connect(padFilter); o.start(t); o.stop(t + 1);
  }
  function thump(t, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.3);
  }
  function schedule() {
    if (!ctx) return;
    var M = MOODS[mood], stepDur = 60 / M.bpm / 2;
    while (nextTime < ctx.currentTime + 0.15) {
      var chord = M.chords[chordIx % M.chords.length].map(function (x) { return x + M.root; });
      if (step % 16 === 0) { pad(chord, nextTime, stepDur * 16); }
      if (Math.random() < M.arp && step % 2 === 0 || step % 8 === 0) {
        var n = chord[Math.floor(Math.random() * chord.length)] + (Math.random() < 0.5 ? 12 : 24);
        pluck(n, nextTime, 0.05 + Math.random() * 0.03);
      }
      if (M.heart && (step % 8 === 0 || step % 8 === 1)) thump(nextTime, M.heart * (step % 8 === 0 ? 0.5 : 0.32));
      step++; if (step % 16 === 0) chordIx++;
      nextTime += stepDur;
    }
  }
  function setMood(m) {
    if (!MOODS[m]) return;
    document.body.classList.remove('mood-calm', 'mood-hope', 'mood-tense', 'mood-dread');
    document.body.classList.add('mood-' + m);
    if (m === mood) return;
    mood = m;
    if (ctx) {
      var t = ctx.currentTime;
      padFilter.frequency.cancelScheduledValues(t); padFilter.frequency.setTargetAtTime(MOODS[m].cutoff, t, 0.8);
      windGain.gain.setTargetAtTime(MOODS[m].wind, t, 1);
    }
  }

  /* ---------- sound effects ---------- */
  function tone(type, f1, f2, t, dur, vol, dest) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(dest || sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, dur, vol, type, freq, q) {
    var s = ctx.createBufferSource(); s.buffer = noiseBuffer(dur + 0.1);
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    var g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + dur + 0.05);
    return f;
  }
  var SFX = {
    click: function (t) { tone('sine', 660, 990, t, 0.08, 0.12); },
    rankup: function (t) { [72, 76, 79, 84, 88].forEach(function (n, i) { tone('triangle', mtof(n), 0, t + i * 0.07, 0.5, 0.14); }); tone('sine', mtof(96), 0, t + 0.36, 1.2, 0.05); },
    boom: function (t) { tone('sine', 95, 32, t, 0.7, 0.55); noise(t, 0.35, 0.35, 'lowpass', 500); },
    growl: function (t) {
      var f = noise(t, 1.4, 0.4, 'bandpass', 240, 5);
      var l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 7; lg.gain.value = 90; l.connect(lg); lg.connect(f.frequency); l.start(t); l.stop(t + 1.5);
      tone('sawtooth', 72, 55, t, 1.2, 0.06);
    },
    static: function (t) { noise(t, 0.7, 0.12, 'highpass', 2500); tone('square', 1200, 0, t + 0.05, 0.08, 0.02); },
    chime: function (t) { [84, 88, 91].forEach(function (n, i) { tone('sine', mtof(n), 0, t + i * 0.12, 1.6, 0.09); }); },
    drumroll: function (t) { for (var i = 0; i < 18; i++) noise(t + i * 0.07, 0.06, 0.08 + i * 0.012, 'bandpass', 1800, 0.8); tone('sine', 80, 40, t + 1.3, 0.6, 0.5); },
    victory: function (t) { [60, 64, 67, 72].forEach(function (n, i) { tone('triangle', mtof(n), 0, t + 2.1 + i * 0.09, 1.4, 0.13); }); [72, 76, 79].forEach(function (n) { tone('sine', mtof(n), 0, t + 2.5, 2.2, 0.07); }); }
  };
  function play(name) { if (!ctx || muted || !SFX[name]) return; try { SFX[name](ctx.currentTime + 0.02); } catch (e) {} }

  /* ---------- mute button ---------- */
  var btn = document.createElement('button'); btn.id = 'snd'; btn.type = 'button'; btn.title = 'Music on/off';
  function updateBtn() { btn.textContent = (muted || !ctx) ? '🔇' : '🔊'; }
  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (!ctx) { muted = false; initAudio(); updateBtn(); return; }
    muted = !muted; master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.1);
    try { localStorage.setItem('elysium-muted', muted ? '1' : '0'); } catch (e2) {}
    updateBtn();
  });
  function addBtn() { if (!document.getElementById('snd')) document.body.appendChild(btn); updateBtn(); }

  document.addEventListener('pointerdown', function (e) {
    if (e.target === btn) return;
    if (!ctx && !muted) initAudio();
    var link = e.target.closest && e.target.closest('tw-link, .enchantment-link');
    if (link) play('click');
  }, true);

  /* ======================================================= ART ======================================================= */
  var uid = 0;
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function sky(id, stops) {
    return '<defs><linearGradient id="sky' + id + '" x1="0" y1="0" x2="0" y2="1">' + stops.map(function (c, i) { return '<stop offset="' + (i / (stops.length - 1)) + '" stop-color="' + c + '"/>'; }).join('') +
      '</linearGradient><radialGradient id="glow' + id + '" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="beam' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>' +
      '<rect width="800" height="300" fill="url(#sky' + id + ')"/>';
  }
  function stars(seed, n, maxY) { var r = rng(seed), s = ''; for (var i = 0; i < n; i++) s += '<circle class="' + (i % 3 ? '' : 'twinkle') + '" style="animation-delay:' + (r() * 4).toFixed(1) + 's" cx="' + (r() * 800).toFixed(0) + '" cy="' + (r() * maxY).toFixed(0) + '" r="' + (r() * 1.3 + 0.3).toFixed(1) + '" fill="#fff" opacity="' + (r() * 0.6 + 0.3).toFixed(2) + '"/>'; return s; }
  function skyline(seed, base, minH, maxH, color, win, winP, x0, x1) {
    var r = rng(seed), s = '', x = x0 || -10; x1 = x1 || 810;
    while (x < x1) {
      var w = 26 + r() * 46, h = minH + r() * (maxH - minH), y = base - h;
      s += '<rect x="' + x.toFixed(0) + '" y="' + y.toFixed(0) + '" width="' + w.toFixed(0) + '" height="' + (h + 2).toFixed(0) + '" fill="' + color + '"/>';
      if (r() < 0.25) s += '<rect x="' + (x + w / 2 - 1).toFixed(0) + '" y="' + (y - 14).toFixed(0) + '" width="2" height="14" fill="' + color + '"/>';
      if (win) for (var wy = y + 8; wy < base - 8; wy += 12) for (var wx = x + 5; wx < x + w - 6; wx += 9) if (r() < winP) s += '<rect class="' + (r() < 0.08 ? 'twinkle' : '') + '" x="' + wx.toFixed(0) + '" y="' + wy.toFixed(0) + '" width="4" height="5" fill="' + win + '" opacity="' + (0.5 + r() * 0.5).toFixed(2) + '"/>';
      x += w + 2 + r() * 6;
    }
    return s;
  }
  function person(x, y, s, c) { return '<g transform="translate(' + x + ',' + y + ') scale(' + s + ')" fill="' + c + '"><circle cx="0" cy="-30" r="6"/><path d="M-7,-22 Q0,-25 7,-22 L8,-4 L4,-4 L4,0 L-4,0 L-4,-4 L-8,-4 Z"/></g>'; }
  function zombie(x, y, s, c) { return '<g transform="translate(' + x + ',' + y + ') scale(' + s + ')" fill="' + c + '"><g class="bob"><circle cx="3" cy="-30" r="6"/><path d="M-6,-22 Q2,-26 8,-21 L7,-4 L3,0 L-4,0 L-5,-5 Z"/><path d="M5,-20 L22,-17 L22,-14 L5,-15 Z"/><path d="M3,-15 L20,-11 L20,-8 L3,-10 Z"/></g></g>'; }
  function crowd(seed, n, x0, x1, y, s, c) { var r = rng(seed), out = ''; for (var i = 0; i < n; i++) out += person((x0 + r() * (x1 - x0)).toFixed(0), (y + r() * 6).toFixed(0), (s * (0.85 + r() * 0.3)).toFixed(2), c); return out; }
  function horde(n, y, s, c, cls) { var out = '<g class="' + (cls || 'zwalk') + '">'; for (var i = 0; i < n; i++) out += zombie(i * 34 + (i % 2) * 9, y + (i % 3) * 4, s, c); return out + '</g>'; }
  function wall(y, h, c, line) { var s = '<rect x="0" y="' + y + '" width="800" height="' + h + '" fill="' + c + '"/>'; for (var yy = y + 12; yy < y + h; yy += 12) s += '<line x1="0" x2="800" y1="' + yy + '" y2="' + yy + '" stroke="' + line + '" stroke-width="1"/>'; for (var xx = 0; xx < 800; xx += 36) s += '<rect x="' + xx + '" y="' + (y - 8) + '" width="22" height="9" fill="' + c + '"/>'; return s; }
  function dome(cx, cy, rx, ry, c) { return '<path d="M' + (cx - rx) + ',' + cy + ' A' + rx + ',' + ry + ' 0 0 1 ' + (cx + rx) + ',' + cy + '" fill="' + c + '" fill-opacity=".07" stroke="' + c + '" stroke-opacity=".55" stroke-width="2"/><path d="M' + (cx - rx * .6) + ',' + cy + ' A' + rx * .6 + ',' + ry * .92 + ' 0 0 1 ' + (cx + rx * .6) + ',' + cy + '" fill="none" stroke="' + c + '" stroke-opacity=".25" stroke-width="1"/>'; }
  function towers(cx, base, c, glow) { var s = '', hs = [150, 205, 170, 230, 160, 190]; for (var i = 0; i < hs.length; i++) { var x = cx - 90 + i * 30; s += '<path d="M' + x + ',' + base + ' L' + (x + 4) + ',' + (base - hs[i]) + ' L' + (x + 18) + ',' + (base - hs[i] - 16) + ' L' + (x + 22) + ',' + base + ' Z" fill="' + c + '"/><rect x="' + (x + 10) + '" y="' + (base - hs[i] + 6) + '" width="2" height="' + (hs[i] - 20) + '" fill="' + glow + '" opacity=".8"/>'; } return s; }
  function fog(id, c, y) { return '<g class="drift"><ellipse cx="200" cy="' + y + '" rx="260" ry="22" fill="' + c + '" opacity=".12"/><ellipse cx="620" cy="' + (y + 8) + '" rx="300" ry="18" fill="' + c + '" opacity=".1"/><ellipse cx="1000" cy="' + y + '" rx="260" ry="22" fill="' + c + '" opacity=".12"/></g>'; }
  function moon(x, y, r, c, id) { return '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 3) + '" fill="url(#glow' + id + ')" opacity=".25"/><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>'; }
  function beam(x, y, w, id, cls) { return '<polygon class="' + (cls || '') + '" style="transform-origin:' + x + 'px ' + y + 'px" points="' + x + ',' + y + ' ' + (x - w) + ',300 ' + (x + w) + ',300" fill="url(#beam' + id + ')"/>'; }
  function ground(y, c) { return '<rect x="0" y="' + y + '" width="800" height="' + (300 - y) + '" fill="' + c + '"/>'; }
  function candle(x, y, s) { return '<g transform="translate(' + x + ',' + y + ') scale(' + s + ')"><circle cx="0" cy="-58" r="40" fill="#ffc857" opacity=".12" class="pulse"/><path d="M0,-74 C8,-62 6,-52 0,-48 C-6,-52 -8,-62 0,-74 Z" fill="#ffd166" class="pulse"/><path d="M0,-66 C3,-60 3,-54 0,-52 C-3,-54 -3,-60 0,-66 Z" fill="#fff"/><rect x="-10" y="-46" width="20" height="46" rx="3" fill="#efe6d2"/><rect x="-1" y="-50" width="2" height="5" fill="#333"/></g>'; }

  var SCENES = {
    title: function (i) { return sky(i, ['#04060f', '#141047', '#3b2a7c']) + stars(1, 90, 170) + moon(660, 60, 16, '#f1f0ff', i) + skyline(3, 300, 40, 110, '#0b0a24', '#6b5cff', 0.12) + dome(400, 300, 210, 190, '#39d0c3') + towers(400, 300, '#0e1a33', '#39d0c3') + skyline(7, 300, 15, 55, '#05050f', '#ffb547', 0.05) + horde(5, 296, 0.55, '#05040a') + fog(i, '#7c6cff', 280); },
    utopia: function (i) { return sky(i, ['#6fc8ff', '#bfeaff', '#effcff']) + '<circle cx="640" cy="70" r="30" fill="#fff6d6"/><circle cx="640" cy="70" r="70" fill="#fff6d6" opacity=".25"/>' + skyline(11, 300, 50, 120, '#b7d7e8', '#ffffff', 0.15) + dome(400, 300, 220, 200, '#39d0c3') + towers(400, 300, '#f4fbff', '#39d0c3') + '<path d="M0,250 Q200,230 400,248 T800,240" stroke="#2a7f8a" stroke-width="3" fill="none"/>' + [80, 170, 600, 700, 740].map(function (x, k) { return '<circle cx="' + x + '" cy="' + (282 - k % 2 * 6) + '" r="' + (22 + k * 3) + '" fill="#4caf7a"/>'; }).join('') + ground(290, '#3f9b6b') + '<path d="M120,60 l8,5 l8,-5 M160,48 l6,4 l6,-4 M500,40 l7,4 l7,-4" stroke="#335" stroke-width="2" fill="none"/>'; },
    dayzero: function (i) { return sky(i, ['#12030a', '#4a0b17', '#c0392b']) + stars(5, 25, 90) + skyline(13, 210, 20, 80, '#2a0710', '#ff9f43', 0.08) + wall(150, 150, '#1a0508', '#2c0a10') + '<rect x="360" y="190" width="80" height="110" fill="#ffcf6b" opacity=".9"/><rect x="360" y="190" width="30" height="110" fill="#14040a"/><rect x="412" y="190" width="28" height="110" fill="#14040a"/>' + crowd(17, 9, 250, 400, 298, 1.1, '#0a0205') + horde(6, 298, 1.15, '#050103') + fog(i, '#ff4d5e', 285); },
    vow: function (i) { return sky(i, ['#05060b', '#0e1220', '#1b1a2c']) + stars(19, 50, 200) + wall(200, 100, '#0b0d16', '#141826') + candle(400, 245, 1.5); },
    metro: function (i) { return sky(i, ['#020305', '#0a0d14', '#141a26']) + '<path d="M0,40 Q400,-30 800,40 L800,300 L0,300 Z" fill="#0c1018"/><path d="M60,300 L380,150 M740,300 L420,150" stroke="#2b3240" stroke-width="3"/>' + '<rect x="40" y="130" width="330" height="110" rx="14" fill="#1d2433"/><rect x="380" y="130" width="380" height="110" rx="14" fill="#1d2433"/>' + [0, 1, 2, 3, 4].map(function (k) { return '<rect x="' + (60 + k * 60) + '" y="150" width="44" height="40" rx="5" fill="#ffd98a" opacity=".85"/>'; }).join('') + [0, 1, 2, 3, 4].map(function (k) { return '<rect class="flicker" style="animation-delay:' + k * 0.4 + 's" x="' + (400 + k * 70) + '" y="150" width="54" height="40" rx="5" fill="#ff3b3b" opacity=".7"/>'; }).join('') + crowd(23, 6, 410, 740, 192, 0.75, '#2a0000') + crowd(29, 5, 70, 340, 192, 0.7, '#3a2a10') + '<circle class="flicker" cx="400" cy="70" r="10" fill="#ff3b3b"/><circle cx="400" cy="70" r="40" fill="#ff3b3b" opacity=".15" class="flicker"/>'; },
    tunnel: function (i) { return sky(i, ['#020305', '#07090f', '#0d1119']) + '<path d="M80,300 Q80,60 400,50 Q720,60 720,300" fill="#0b0e15" stroke="#1d2433" stroke-width="10"/><path d="M120,120 L680,120 M110,140 L690,140" stroke="#232a38" stroke-width="5"/>' + beam(400, 70, 160, i, 'sweep') + crowd(31, 7, 250, 560, 292, 0.9, '#03040a'); },
    crash: function (i) { return sky(i, ['#0a0612', '#3a0f1e', '#ff7043']) + towers(560, 240, '#120714', '#ffd166') + ground(240, '#140a10') + '<rect x="40" y="150" width="380" height="90" rx="20" fill="#1d2433"/><rect x="390" y="160" width="50" height="70" fill="#ffd98a"/>' + [0, 1, 2, 3].map(function (k) { return '<line x1="440" y1="' + (150 + k * 15) + '" x2="' + (500 + k * 20) + '" y2="' + (120 + k * 25) + '" stroke="#ffd166" stroke-width="2" class="flicker" style="animation-delay:' + k * .3 + 's"/>'; }).join('') + crowd(37, 10, 450, 760, 280, 0.85, '#0a0306') + fog(i, '#ff7043', 270); },
    shelter: function (i) { return sky(i, ['#06070d', '#1a1320', '#4a2a1a']) + stars(41, 30, 100) + skyline(43, 300, 30, 90, '#0e0b12', '#ffb547', 0.06) + '<rect x="250" y="50" width="300" height="250" fill="#171320"/>' + (function () { var s = '', r = rng(47); for (var y = 70; y < 250; y += 26) for (var x = 268; x < 530; x += 30) s += '<rect x="' + x + '" y="' + y + '" width="16" height="14" fill="' + (r() < 0.55 ? '#ffcf6b' : '#0c0a10') + '" opacity=".9"/>'; return s; })() + '<rect x="380" y="250" width="40" height="50" fill="#ffe2a0"/>' + crowd(53, 9, 90, 360, 298, 0.8, '#05040a') + horde(4, 298, 0.7, '#05040a', 'zwalk2') + fog(i, '#ffb547', 290); },
    smuggler: function (i) { return sky(i, ['#05060a', '#14101a', '#2a1f14']) + '<rect x="0" y="0" width="160" height="300" fill="#0b0a10"/><rect x="640" y="0" width="160" height="300" fill="#0b0a10"/>' + ground(250, '#0e0c10') + '<rect x="280" y="170" width="200" height="80" rx="8" fill="#20202a"/><rect x="480" y="190" width="70" height="60" rx="8" fill="#2a2a36"/><circle cx="320" cy="252" r="16" fill="#09090c"/><circle cx="510" cy="252" r="16" fill="#09090c"/>' + beam(550, 215, 0, i) + '<polygon points="550,210 800,180 800,260" fill="#fff4c2" opacity=".25"/>' + '<rect x="200" y="220" width="40" height="30" fill="#5a4630"/><rect x="215" y="196" width="30" height="24" fill="#6b5338"/>' + person(600, 255, 1.3, '#020203') + '<rect x="587" y="214" width="26" height="4" fill="#020203"/>'; },
    wall: function (i) { return sky(i, ['#04050a', '#101626', '#2b2140']) + stars(59, 40, 120) + beam(120, 90, 90, i, 'sweep') + beam(680, 90, 90, i, 'sweep') + wall(110, 190, '#141826', '#1c2233') + crowd(61, 12, 60, 760, 108, 0.6, '#05060a') + [0, 1, 2, 3, 4, 5].map(function (k) { return '<circle class="flicker" style="animation-delay:' + k * .5 + 's" cx="' + (90 + k * 125) + '" cy="' + (150 + (k % 2) * 30) + '" r="3" fill="#ffd166"/>'; }).join('') + fog(i, '#7c6cff', 290); },
    council: function (i) { return sky(i, ['#07080f', '#12162a', '#1d2444']) + '<circle cx="400" cy="70" r="46" fill="#0b0e1c" stroke="#ffd166" stroke-width="3"/><line x1="400" y1="70" x2="400" y2="40" stroke="#ffd166" stroke-width="3"/><line x1="400" y1="70" x2="422" y2="80" stroke="#ffd166" stroke-width="3"/>' + [0, 1, 2].map(function (k) { return '<path d="M' + (60 + k * 50) + ',300 A' + (340 - k * 50) + ',' + (150 - k * 25) + ' 0 0 1 ' + (740 - k * 50) + ',300" fill="none" stroke="#2a3150" stroke-width="18"/>'; }).join('') + (function () { var s = ''; for (var k = 0; k < 24; k++) { var a = Math.PI * (k / 23), x = 400 - Math.cos(a) * 300, y = 300 - Math.sin(a) * 130; s += person(x.toFixed(0), y.toFixed(0), 0.55, k < 12 ? '#39d0c3' : '#ff5a5f'); } return s; })() + '<rect x="370" y="220" width="60" height="80" fill="#2a3150"/>' + person(400, 222, 0.9, '#ffd166'); },
    quarantine: function (i) { return sky(i, ['#0a0408', '#2a0b12', '#521421']) + skyline(67, 300, 30, 110, '#1a060b', '#ff4d5e', 0.1, -10, 380) + skyline(71, 300, 50, 150, '#0d1a24', '#39d0c3', 0.14, 420, 810) + '<rect x="380" y="60" width="40" height="240" fill="#0b0d14"/><path d="M380,58 l8,-8 l8,8 l8,-8 l8,8" stroke="#888" fill="none"/>' + horde(4, 298, 0.7, '#040102') + fog(i, '#ff4d5e', 285); },
    evac: function (i) { return sky(i, ['#0b0710', '#3a1c14', '#ff8a3d']) + skyline(73, 300, 30, 100, '#150b0a', '#ffb547', 0.08) + ground(270, '#0e0806') + crowd(79, 18, 40, 760, 292, 0.9, '#050203') + '<path d="M600,250 l18,-8 l0,16 Z" fill="#ffd166"/>' + fog(i, '#ff8a3d', 280); },
    knives: function (i) { return sky(i, ['#020205', '#090b14', '#141826']) + skyline(83, 300, 40, 130, '#07080e', '#30364a', 0.05) + '<rect x="396" y="60" width="8" height="240" fill="#1b1f2c"/><rect x="380" y="56" width="40" height="8" fill="#1b1f2c"/>' + '<polygon points="400,64 300,300 500,300" fill="#ffd98a" opacity=".12"/>' + crowd(89, 10, 150, 650, 296, 1, '#020204') + '<line class="flicker" x1="470" y1="250" x2="490" y2="236" stroke="#e8f1ff" stroke-width="3"/>'; },
    night: function (i) { return sky(i, ['#03050c', '#0c1430', '#18264a']) + stars(97, 80, 200) + moon(600, 70, 20, '#eef2ff', i) + skyline(101, 300, 40, 140, '#070a16', '#ffcf6b', 0.08) + fog(i, '#39d0c3', 290); },
    lab: function (i) { return sky(i, ['#04100e', '#0a1f1c', '#0f2b27']) + [0, 1, 2].map(function (row) { return '<rect x="60" y="' + (70 + row * 60) + '" width="680" height="6" fill="#163b35"/>' + (function () { var s = ''; for (var k = 0; k < 16; k++) s += '<rect class="pulse" style="animation-delay:' + ((k + row) * .2).toFixed(1) + 's" x="' + (70 + k * 42) + '" y="' + (40 + row * 60) + '" width="14" height="30" rx="4" fill="#3ddc84" opacity=".8"/>'; return s; })(); }).join('') + '<path d="M370,300 L370,240 L340,200 L460,200 L430,240 L430,300 Z" fill="#3ddc84" opacity=".3"/>' + crowd(103, 8, 120, 680, 298, 0.8, '#020806'); },
    money: function (i) { return sky(i, ['#0b0904', '#2a2108', '#5a4510']) + towers(400, 300, '#1a1406', '#ffd166') + (function () { var s = '', r = rng(107); for (var k = 0; k < 30; k++) s += '<ellipse class="twinkle" style="animation-delay:' + (r() * 3).toFixed(1) + 's" cx="' + (r() * 800).toFixed(0) + '" cy="' + (r() * 260).toFixed(0) + '" rx="7" ry="4" fill="#ffd166" opacity=".8"/>'; return s; })() + ground(285, '#120e04'); },
    election: function (i) { return sky(i, ['#05060d', '#121a36', '#27346a']) + beam(200, 0, 120, i, 'sweep') + beam(600, 0, 120, i, 'sweep') + '<rect x="330" y="170" width="140" height="70" rx="6" fill="#1d2444"/><rect x="345" y="182" width="110" height="10" fill="#ffd166"/>' + person(400, 172, 1.1, '#ffd166') + '<rect x="60" y="40" width="120" height="60" fill="#39d0c3" opacity=".7"/><rect x="620" y="40" width="120" height="60" fill="#9ca3af" opacity=".5"/>' + crowd(109, 40, 0, 800, 300, 0.95, '#03040a'); },
    innerwall: function (i) { return sky(i, ['#1a1030', '#6b3a5a', '#ffb36b']) + '<circle cx="400" cy="230" r="70" fill="#ffd166" opacity=".9"/><circle cx="400" cy="230" r="160" fill="#ffd166" opacity=".15"/>' + skyline(113, 300, 40, 120, '#2a1530', '#ffd166', 0.1) + '<rect x="0" y="210" width="800" height="90" fill="#2b1a2e"/><path d="M380,210 L395,240 L385,260 L402,300" stroke="#ffd166" stroke-width="3" fill="none"/>' + crowd(127, 10, 20, 360, 300, 0.9, '#140a14') + crowd(131, 10, 440, 780, 300, 0.9, '#140a14'); },
    finale: function (i) { return sky(i, ['#1a1030', '#7a3f5f', '#ffc27a']) + '<circle cx="620" cy="220" r="60" fill="#fff0c2" opacity=".9"/>' + skyline(137, 300, 50, 150, '#2a1830', '#ffd166', 0.2) + towers(300, 300, '#331c38', '#ffd166') + (function () { var s = '', r = rng(139); for (var k = 0; k < 26; k++) s += '<circle class="pulse" style="animation-delay:' + (r() * 3).toFixed(1) + 's" cx="' + (r() * 800).toFixed(0) + '" cy="' + (30 + r() * 170).toFixed(0) + '" r="' + (2 + r() * 2).toFixed(1) + '" fill="#ffd166"/>'; return s; })(); },
    gate: function (i) { return sky(i, ['#0b0205', '#2a060e', '#5a0d1c']) + wall(120, 180, '#150407', '#22070c') + '<rect x="350" y="170" width="100" height="130" fill="#0a0203"/><circle cx="400" cy="100" r="34" fill="#1a0508" stroke="#ff4d5e" stroke-width="3"/><text x="400" y="107" font-family="monospace" font-size="18" text-anchor="middle" fill="#ff4d5e">9:14</text>' + crowd(149, 14, 20, 340, 300, 0.8, '#030001') + person(560, 115, 1, '#ffd166'); },
    crown: function (i) { return sky(i, ['#05050b', '#151024', '#2d2340']) + stars(151, 60, 140) + towers(400, 300, '#191225', '#ffd166') + dome(400, 300, 210, 200, '#ffd166') + skyline(157, 300, 20, 60, '#08060e', '#30364a', 0.04); },
    radio: function (i) { return sky(i, ['#05060b', '#101626', '#1b2238']) + '<rect x="300" y="110" width="200" height="120" rx="14" fill="#2a2f3f"/><circle cx="350" cy="170" r="34" fill="#141824" stroke="#39d0c3" stroke-width="2"/><rect x="400" y="140" width="80" height="10" fill="#39d0c3" class="flicker"/><rect x="400" y="160" width="60" height="6" fill="#555"/>' + [1, 2, 3].map(function (k) { return '<path class="pulse" style="animation-delay:' + k * .3 + 's" d="M' + (500 + k * 20) + ',130 Q' + (520 + k * 20) + ',170 ' + (500 + k * 20) + ',210" stroke="#39d0c3" stroke-width="3" fill="none"/>'; }).join('') + ground(230, '#0b0e16'); },
    horde: function (i) { return sky(i, ['#0a0205', '#2a060e', '#7a1a1a']) + skyline(163, 240, 40, 120, '#170409', '#ff6b3d', 0.06) + ground(240, '#0e0305') + horde(14, 290, 1.1, '#030001') + '<g class="zwalk2">' + (function () { var s = ''; for (var k = 0; k < 10; k++) s += zombie(k * 44, 262, 0.75, '#1a0508'); return s; })() + '</g>' + fog(i, '#ff4d5e', 280); },
    drawing: function (i) { return sky(i, ['#fff8e7', '#fff1d0', '#ffe6b0']) + '<rect x="250" y="40" width="300" height="220" fill="#ffffff" stroke="#e0c89a" stroke-width="4" transform="rotate(-3 400 150)"/>' + '<g transform="rotate(-3 400 150)" stroke-linecap="round" stroke-linejoin="round"><circle cx="360" cy="120" r="18" fill="none" stroke="#ff6b3d" stroke-width="5"/><path d="M360,138 L360,200 M360,155 L330,175 M360,155 L410,140 M360,200 L340,235 M360,200 L380,235" stroke="#ff6b3d" stroke-width="5" fill="none"/><rect x="410" y="100" width="50" height="130" fill="none" stroke="#3a7bd5" stroke-width="5"/><path d="M300,70 L320,70 M330,70 L340,60" stroke="#ffd166" stroke-width="5"/><text x="400" y="255" font-family="Comic Sans MS, cursive" font-size="26" text-anchor="middle" fill="#e63946">HERO</text></g>'; }
  };

  function renderScene(el) {
    var name = el.getAttribute('data-scene'), f = SCENES[name] || SCENES.night, id = 's' + (++uid);
    el.innerHTML = '<svg viewBox="0 0 800 300" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + name + ' scene">' + f(id) + '</svg>';
  }

  /* ======================================================= DOM HOOKS ======================================================= */
  function fmt(el) { var t = el.textContent.trim(); var n = Number(t); if (!isNaN(n) && t !== '') el.textContent = Math.round(n).toLocaleString('en-US'); }
  var lastPassage = null;
  function process() {
    addBtn();
    var nodes = document.querySelectorAll('.scene:not([data-done])');
    for (var i = 0; i < nodes.length; i++) { nodes[i].setAttribute('data-done', '1'); renderScene(nodes[i]); }
    nodes = document.querySelectorAll('.mood:not([data-done])');
    for (i = 0; i < nodes.length; i++) { nodes[i].setAttribute('data-done', '1'); setMood(nodes[i].getAttribute('data-mood')); }
    nodes = document.querySelectorAll('.sfx:not([data-done])');
    for (i = 0; i < nodes.length; i++) { nodes[i].setAttribute('data-done', '1'); play(nodes[i].getAttribute('data-sfx')); }
    nodes = document.querySelectorAll('.num:not([data-done])');
    for (i = 0; i < nodes.length; i++) { nodes[i].setAttribute('data-done', '1'); fmt(nodes[i]); }
    var p = document.querySelector('tw-passage');
    if (p && p !== lastPassage) { lastPassage = p; try { window.scrollTo(0, 0); } catch (e) {} }
    // lift the score bar out of the passage so it can stay fixed to the top of the window
    if (p && p.getAttribute('data-hudchecked') !== '1') {
      p.setAttribute('data-hudchecked', '1');
      var old = document.getElementById('hudfixed'); if (old) old.remove();
      var hud = p.querySelector('.hud');
      document.body.classList.toggle('hashud', !!hud);
      if (hud) { var wrap = document.createElement('div'); wrap.id = 'hudfixed'; hud.parentNode.removeChild(hud); wrap.appendChild(hud); document.body.appendChild(wrap); }
    }
  }
  var pending = false;
  new MutationObserver(function () { if (pending) return; pending = true; requestAnimationFrame(function () { pending = false; process(); }); })
    .observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', process); else setTimeout(process, 0);
})();