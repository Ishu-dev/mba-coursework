/* DAY ZERO walk.js: the walkable corridor on every phone, and the replay on the projector.
   Each week's options are places in a corridor and walking into one is your secret vote
   (Jenkins: choices laid out as geography, clues as embedded story).
   Classic script, no modules, no dependencies, no network. Attaches DZWalk to the global object.
   World units: 1 unit is 1 CSS px at scale 1. y grows downward and the wall meets the floor at y = 0.
   Never use the em dash character in this file. */
(function (root) {
  'use strict';

  var doc = root.document;
  var SUIT = { diamond: '♦', spade: '♠', heart: '♥', club: '♣' };   // the fallback when content has no suits
  // a suit's symbol: the content's own (emoji since round 5), else the card suits above
  function suitSym(su) { var S = (root.DZContent || {}).suits, x = S && su && S[su]; return (x && x.symbol) || SUIT[su] || ''; }
  var RED = '#D94A2B';
  var CEIL = -180;            // ceiling line
  var LANE = 18;              // the walking lane, in front of the wall
  var PLAQUE_Y = -147;        // centre line of the hanging letter signs
  var P_CEIL = 1.3;           // parallax of the hanging tube lights
  var P_FRONT = 1.42;         // parallax of the floor 90 units in front of the wall
  var SPEED = 172;            // walk speed, units per second
  var ENTER_MS = 320, EXIT_MS = 260, LEAVE_MS = 900;
  var TAU = Math.PI * 2;
  var SANS = '"SF Pro Display",-apple-system,BlinkMacSystemFont,system-ui,"Helvetica Neue",Roboto,Arial,sans-serif';
  var SERIF = '"New York",ui-serif,Georgia,"Times New Roman",serif';
  var MONO = '"SF Mono",ui-monospace,Menlo,Consolas,"Roboto Mono",monospace';

  // footprint of each kind of place, for taps and spacing
  var KIND_W = { door: 56, room: 56, common: 100, stairs: 100, board: 76, clock: 40, cooler: 44, trunk: 62, vending: 46,
    whiteboard: 120, table: 176, pile: 70, window: 76, lab: 62, backdoor: 58, glassdoor: 70, chairs: 160, sheet: 46,
    person: 70, terrace: 62 };
  var AJAR = { room: .16, backdoor: .1 };
  var LIVE_GAP = 140, LIVE_MARGIN = 72, LIVE_BAND = 290, LIVE_MID = 75, LIVE_AV = 1.45, LIVE_ENTER = 420, LIVE_EXIT = 360;
  // how the avatar goes in. inside: stands in the doorway behind the frame. path: walks along a flight of stairs.
  var ENTER = {
    door: { inside: 1 }, room: { inside: 1 }, lab: { inside: 1 }, common: { inside: 1 }, backdoor: { inside: 1 },
    glassdoor: { inside: 1 }, stairs: { path: 'down' }, terrace: { path: 'up' },
    trunk: { pose: 'crouch', dx: 36, face: -1, y: 6 }, pile: { pose: 'crouch', dx: 20, face: -1, y: 6 },
    person: { pose: 'knees', dx: 34, face: -1, y: 3 }, chairs: { pose: 'sit', dx: 62, face: 1, y: 1 },
    table: { pose: 'sit', dx: 30, face: -1, y: 12 }, whiteboard: { pose: 'reach', dx: 46, face: -1, y: 5 },
    sheet: { pose: 'reach', dx: 26, face: -1, y: 5 }, window: { pose: 'look', dx: 0, face: 1, y: 6 },
    board: { pose: 'look', dx: 0, face: 1, y: 6 }, clock: { pose: 'look', dx: 0, face: 1, y: 6 },
    cooler: { pose: 'stand', dx: 20, face: -1, y: 6 }, vending: { pose: 'stand', dx: 22, face: -1, y: 6 }
  };

  /* ------------------------------------------------------------------ small helpers */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function backOut(t) { t = clamp(t, 0, 1) - 1; return 1 + 2.70158 * t * t * t + 1.70158 * t * t; }
  function damp(a, b, rate, dt) { return lerp(a, b, 1 - Math.exp(-rate * dt)); }
  function now() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(s) {
    s = String(s); var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function chalk(a) { return 'rgba(217,212,199,' + a + ')'; }
  function rgbOf(hex) {
    var s = String(hex || '#888').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s.slice(0, 6), 16) || 0;
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function hexA(hex, a) { var c = rgbOf(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function shade(hex, f) {
    var c = rgbOf(hex);
    return 'rgb(' + Math.round(c[0] * f) + ',' + Math.round(c[1] * f) + ',' + Math.round(c[2] * f) + ')';
  }
  function canvasOf(w, h) {
    var c = doc.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  function el(tag, cls, parent, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  /* soft light sprites, made once and tinted per colour */
  var SPR = null;
  function glowSprite(rgb, hard) {
    var c = canvasOf(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(' + rgb + ',1)');
    gr.addColorStop(hard ? .45 : .2, 'rgba(' + rgb + ',' + (hard ? .7 : .5) + ')');
    gr.addColorStop(.62, 'rgba(' + rgb + ',.13)');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return c;
  }
  function sprites() {
    return SPR || (SPR = {
      amber: glowSprite('255,217,160'), warm: glowSprite('255,229,190'), cool: glowSprite('206,224,246'),
      white: glowSprite('236,238,241'), day: glowSprite('228,238,252'), red: glowSprite('217,74,43'),
      shadow: glowSprite('0,0,0', 1)
    });
  }

  /* ------------------------------------------------------------------ the scene: places laid out left to right */
  function fillFriend(s, friend) {
    s = String(s || '');
    if (friend) return s.replace(/\{friend\}/g, friend);
    return s.replace(/Team \{friend\}/g, 'your friend').replace(/\{friend\}/g, 'your friend')
      .replace(/([Yy]our friend) from your friend/g, '$1');
  }
  function captionOf(it, mood, friend) {
    var c = it.caption;
    if (c && typeof c === 'object') c = c[mood] || c.mid || c.high || c.low || '';
    return fillFriend(c, friend);
  }
  function isExit(it) { return it.type === 'exit'; }
  function byLetter(a, b) { return String(a.letter || '').localeCompare(String(b.letter || '')); }

  function lightsOf(it, day) {
    switch (it.kind) {
      case 'room': return [{ x: 0, y: -60, c: 'amber', r: 66, i: .24, door: 1 }];
      case 'door': return it.lit ? [{ x: 0, y: -112, c: 'amber', r: 84, i: .42 }] :
        it.glow ? [{ x: 0, y: -4, c: 'cool', r: 44, i: .3, pulse: 1 }] : [{ x: 0, y: -60, c: 'warm', r: 60, i: 0, door: 1 }];
      case 'common': return [{ x: 18, y: -60, c: 'cool', r: 86, i: .3, flick: 1 }];
      case 'lab': return [{ x: 0, y: -70, c: 'cool', r: 76, i: .24, door: 1 }];
      case 'vending': return [{ x: -4, y: -58, c: 'cool', r: 76, i: .34 }];
      case 'stairs': return [{ x: 0, y: -133, c: 'red', r: 44, i: .5 }];
      case 'window': return day ? [{ x: 0, y: -112, c: 'day', r: 124, i: .55 }] : [{ x: 0, y: -112, c: 'cool', r: 56, i: .1 }];
      case 'glassdoor': return [{ x: 0, y: -70, c: day ? 'day' : 'white', r: 78, i: .3 }];
      case 'backdoor': return [{ x: 0, y: -50, c: 'cool', r: 56, i: .1, door: 1 }];
      case 'trunk': return [{ x: 0, y: -28, c: 'amber', r: 46, i: 0, door: 1 }];
      case 'terrace': return [{ x: 8, y: -104, c: 'cool', r: 50, i: .14 }];
    }
    return null;
  }

  // o: { sceneId, options, leave }. Falls back to a plain corridor of doors in A-D order.
  function buildScene(o, gap, margin) {
    var C = root.DZContent || {}, W = C.walk || {}, sc = (W.scenes || {})[o.sceneId] || null;
    var opts = [], byId = {}, used = {}, items = [], spawn = 0;
    (o.options || []).forEach(function (op) { if (op && op.id != null && !byId[op.id]) { byId[op.id] = op; opts.push(op); } });
    function make(src, type, op) {
      var kind = type === 'exit' ? 'stairs' : KIND_W[src.kind] ? src.kind : 'door';
      return { type: type, id: type === 'option' ? op.id : type === 'exit' ? 'leave' : String(src.clue || 'clue'),
        option: op || null, kind: kind, caption: src.caption || '', lit: !!src.lit, glow: !!src.glow, sign: src.sign || '',
        open: 0, openE: 0, flags: [], x: 0, idx: 0, seed: 0, lights: null };
    }
    if (sc && sc.layout) sc.layout.forEach(function (it, i) {
      if (!it) return;
      if (i === sc.spawn) spawn = items.length;
      if (it.option != null) {
        var op = byId[it.option];
        if (op && !used[op.id]) { used[op.id] = 1; items.push(make(it, 'option', op)); }
      } else if (it.exit) { if (!items.some(isExit)) items.push(make(it, 'exit')); }
      else items.push(make(it, 'clue'));
    });
    var rest = opts.filter(function (op) { return !used[op.id]; }).sort(byLetter);
    var at = items.findIndex(isExit);
    if (at < 0) at = items.length;
    rest.forEach(function (op) { items.splice(at++, 0, make({ kind: 'door' }, 'option', op)); });
    if (!items.some(isExit)) items.push(make({ kind: 'stairs' }, 'exit'));
    var place = (sc && sc.place) || 'Corridor', day = !!(sc && sc.time === 'day');
    var floorNo = /ground/i.test(place) ? 0 : /second/i.test(place) ? 2 : /third/i.test(place) ? 3 : 1;
    items.forEach(function (it, i) {
      it.idx = i; it.x = margin + i * gap;
      it.seed = hash((o.sceneId || 'x') + ':' + i + it.kind);
      it.lights = lightsOf(it, day);
      it.num = floorNo ? String(floorNo * 100 + 11 + i * 2) : 'G' + (11 + i * 2);
    });
    return {
      id: o.sceneId || 'generic', place: place, day: day, academic: /academic/i.test(place), items: items,
      spawn: clamp(spawn, 0, items.length - 1), width: margin * 2 + (items.length - 1) * gap, gap: gap,
      leave: o.leave || C.leave || { id: 'leave', label: 'Leave the process', visible: '' }
    };
  }

  /* ------------------------------------------------------------------ people
     A pose is a small skeleton: hip height, thigh angles (near f, far b), knee bends, arm angles,
     elbow bends, torso lean, head tilt, shoulder lift. Angles are radians from straight down,
     positive toward the facing direction. */
  var POSE = {
    stand:  { hip: -26, tf: .04, tb: -.04, kf: .02, kb: .02, af: .1, ab: -.08, ef: .25, eb: .2, lean: .02, tilt: 0, sh: 0 },
    sit:    { hip: -14, tf: 1.5, tb: 1.42, kf: 1.5, kb: 1.32, af: .55, ab: .38, ef: .8, eb: .9, lean: -.04, tilt: .06, sh: 0 },
    knees:  { hip: -4, tf: 2.45, tb: 2.3, kf: 2.2, kb: 2.05, af: .6, ab: .5, ef: -1.8, eb: -1.7, lean: .32, tilt: .45, sh: 0 },
    crouch: { hip: -8, tf: 1.95, tb: 1.75, kf: 2.3, kb: 2.25, af: .9, ab: .6, ef: .2, eb: .4, lean: .62, tilt: .2, sh: 0 },
    reach:  { hip: -26, tf: .05, tb: -.05, kf: .02, kb: .02, af: 2.5, ab: -.05, ef: .35, eb: .2, lean: .06, tilt: -.15, sh: 0 },
    look:   { hip: -26, tf: .03, tb: -.03, kf: .02, kb: .02, af: .06, ab: -.04, ef: .2, eb: .15, lean: -.02, tilt: -.22, sh: 0 },
    shrug:  { hip: -26, tf: .05, tb: -.05, kf: .02, kb: .02, af: .3, ab: .22, ef: 1.3, eb: 1.25, lean: 0, tilt: -.06, sh: 2.4 }
  };
  var PK = ['hip', 'tf', 'tb', 'kf', 'kb', 'af', 'ab', 'ef', 'eb', 'lean', 'tilt', 'sh'];
  function pose(name) { var p = POSE[name] || POSE.stand, o = {}; for (var i = 0; i < PK.length; i++) o[PK[i]] = p[PK[i]]; return o; }
  function blend(a, b, t, out) { out = out || {}; for (var i = 0; i < PK.length; i++) out[PK[i]] = a[PK[i]] + (b[PK[i]] - a[PK[i]]) * t; return out; }
  function legReach(t, k) { return 13 * Math.cos(t) + 13 * Math.cos(t - k); }
  function walkPose(ph, amp, out) {
    out = out || {};
    var s = Math.sin(ph), c = Math.cos(ph), a = clamp(amp, 0, 1);
    out.tf = .5 * s * a + .03; out.tb = -.5 * s * a - .03;
    out.kf = .03 + .85 * a * Math.pow(Math.max(0, c), 1.5); out.kb = .03 + .85 * a * Math.pow(Math.max(0, -c), 1.5);
    out.af = .08 - .46 * s * a; out.ab = -.06 + .46 * s * a; out.ef = .25 + .3 * a; out.eb = .22 + .3 * a;
    out.lean = .02 + .07 * a; out.tilt = 0; out.sh = 0;
    out.hip = -Math.max(legReach(out.tf, out.kf), legReach(out.tb, out.kb));
    return out;
  }

  // o: { face, body, bodyFar, limb, far, head, rim, alpha, sc, hood, tie, paper }
  function figure(g, x, y, p, o) {
    var f = o.face < 0 ? -1 : 1, s = o.sc || 1, rim = o.rim == null ? .42 : o.rim;
    var body = o.body || '#2B313C', bodyFar = o.bodyFar || shade(body, .62);
    var limb = o.limb || '#161B24', far = o.far || '#0E1218';
    g.save(); g.translate(x, y); g.scale(f * s, s);
    if (o.alpha != null) g.globalAlpha *= clamp(o.alpha, 0, 1);
    g.lineCap = 'round'; g.lineJoin = 'round';
    var hy = p.hip, sx = Math.sin(p.lean) * 19, sy = hy - Math.cos(p.lean) * 19 - p.sh;
    function seg(ax, ay, a1, l1, a2, l2, w, col, foot) {
      var bx = ax + Math.sin(a1) * l1, by = ay + Math.cos(a1) * l1, cx = bx + Math.sin(a2) * l2, cy = by + Math.cos(a2) * l2;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy);
      if (foot) g.lineTo(cx + 3.6, cy + .4);
      if (rim) { g.strokeStyle = chalk(rim); g.lineWidth = w + 1.7; g.stroke(); }
      g.strokeStyle = col; g.lineWidth = w; g.stroke();
      return [cx, cy];
    }
    seg(-1, hy, p.tb, 13, p.tb - p.kb, 13, 5.2, far, 1);
    seg(sx - 1.5, sy + 1.5, p.ab, 11, p.ab + p.eb, 10, 4.2, bodyFar);
    if (o.bag) {
      g.save(); g.translate(Math.sin(p.lean) * 10 - 7.2, hy - Math.cos(p.lean) * 10 - p.sh * .5); g.rotate(p.lean);
      rr(g, -4.6, -9, 9.2, 16.5, 3.6); g.fillStyle = '#151A23'; g.fill(); g.strokeStyle = chalk(rim + .05); g.lineWidth = 1.2; g.stroke();
      g.restore();
    }
    g.beginPath(); g.moveTo(0, hy - 1); g.lineTo(sx, sy + 2.5);
    if (rim) { g.strokeStyle = chalk(rim); g.lineWidth = 12.8; g.stroke(); }
    g.strokeStyle = body; g.lineWidth = 11; g.stroke();
    g.beginPath(); g.moveTo(-2.7, hy - 1.5); g.lineTo(sx - 2.9, sy + 4); g.strokeStyle = bodyFar; g.lineWidth = 4.4; g.stroke();
    if (o.tie) { g.strokeStyle = '#151a22'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(sx + 3.6, sy + 3); g.lineTo(Math.sin(p.lean) * 7 + 4, hy - 7); g.stroke(); }
    seg(1, hy, p.tf, 13, p.tf - p.kf, 13, 5.6, limb, 1);
    var ha = p.lean + p.tilt, cx = sx + Math.sin(ha) * 7.6, cy = sy - Math.cos(ha) * 7.6 - .4;
    if (o.hood) { g.beginPath(); g.arc(cx - 2.6, cy + 1.6, 6.4, 0, TAU); g.fillStyle = bodyFar; g.fill(); }
    g.beginPath(); g.arc(cx, cy, 6.1, 0, TAU);
    if (rim) { g.strokeStyle = chalk(rim + .1); g.lineWidth = 1.6; g.stroke(); }
    g.fillStyle = o.head || '#1B2029'; g.fill();
    g.beginPath(); g.arc(cx - .8, cy - 1.2, 5.6, Math.PI * .95, Math.PI * 1.9); g.fillStyle = '#0B0E13'; g.fill();
    g.beginPath(); g.moveTo(cx + 5.3, cy - 1.6); g.lineTo(cx + 7.6, cy + .9); g.lineTo(cx + 5.2, cy + 1.9); g.closePath(); g.fillStyle = o.head || '#1B2029'; g.fill();
    var hand = seg(sx + 1, sy + 1.5, p.af, 11, p.af + p.ef, 10, 4.4, body);
    if (o.paper) { g.fillStyle = chalk(.72); g.fillRect(hand[0] - 1, hand[1] - 8, 7, 9); }
    g.restore();
  }

  /* ------------------------------------------------------------------ palette and moods */
  function palette(day) {
    return day
      ? { wall: '#29313B', ceil: '#161B22', floorA: '#222833', floorB: '#0E1218', end: '#151A21', door: '#323A46', ink: '#141921', floorRGB: '14,18,24' }
      : { wall: '#0B0F16', ceil: '#06080C', floorA: '#0E121A', floorB: '#05070A', end: '#04060A', door: '#121822', ink: '#05070A', floorRGB: '5,7,10' };
  }
  var MOOD = {
    high: { tube: 'warm', tubeCol: '255,236,204', i: 1, item: 1.12, vig: .48, dark: 0, fan: 7.5, refl: .26 },
    mid:  { tube: 'cool', tubeCol: '227,236,246', i: .85, item: 1, vig: .58, dark: .04, fan: 5.5, refl: .22 },
    low:  { tube: 'cool', tubeCol: '213,224,236', i: .7, item: .86, vig: .8, dark: .12, fan: 2.2, refl: .18 }
  };
  // how the wall looks where light falls on it
  function litStyle(pal, mood, day) {
    if (mood === 'high') return { base: day ? '#4A3F33' : '#3A2C1D', rgb: '255,228,190', mul: 4.6, ink: '#160F08' };
    if (mood === 'low') return { base: day ? '#34404D' : '#18202B', rgb: '200,214,232', mul: 3.2, ink: '#080B10' };
    return { base: day ? '#414B57' : '#222B36', rgb: '228,234,242', mul: 4, ink: '#0A0D12' };
  }
  // gentle flicker for low trust: about 2.6 Hz with a slower dip, never above 3 Hz
  function flick(t, i) {
    var a = .5 + .5 * Math.sin(t * TAU * 2.6 + i * 1.3), b = .5 + .5 * Math.sin(t * TAU * .7 + i * 2.1);
    return (.62 + .38 * a) * (b > .16 ? 1 : .45);
  }

  // one repeating stretch of wall, pre-rendered at device resolution: hostel brick or academic plaster.
  // Strokes are gathered by strength and drawn in a few calls, so a tile costs a few milliseconds at most.
  function wallTile(scene, sty, k) {
    var TW = 208, TH = -CEIL, c = canvasOf(TW * k, TH * k), g = c.getContext('2d'), r = rng(scene.academic ? 11 : 5), q, i;
    var B = {}, dark = [];
    function ck(a) { return 'rgba(' + sty.rgb + ',' + Math.min(1, a * sty.mul) + ')'; }
    function seg(a, lw, x1, y1, x2, y2) {
      var n = Math.round(a * 400), key = n + '|' + lw, bk = B[key] || (B[key] = { a: n / 400, lw: lw, s: [] });
      bk.s.push(x1, y1, x2, y2);
    }
    g.scale(k, k); g.fillStyle = sty.base; g.fillRect(0, 0, TW, TH); g.lineCap = 'round';
    if (!scene.academic) {
      var bw = 26, bh = 9.6, row = 0;
      for (var y = TH - 12; y > 10; y -= bh, row++) {
        seg(scene.day ? .085 : .07, .6, 0, y, TW, y);
        for (var x = (row % 2) * 13; x < TW; x += bw) {
          var a = r(), b = r(), hx = [];
          for (i = 2 + (r() * 4 | 0); i > 0; i--) hx.push(r());
          for (q = -1; q <= 1; q++) brick(seg, dark, x + q * TW, y, bw, Math.min(bh, y - 10), a, b, hx);
        }
      }
    } else {
      for (i = 0; i < 300; i++) {
        var px = r() * TW, py = 14 + r() * (TH - 64), len = 2 + r() * 7, al = .015 + r() * .035;
        for (q = -1; q <= 1; q++) seg(al, .6, px + q * TW, py, px + q * TW + len * .25, py + len);
      }
    }
    if (dark.length) {
      g.fillStyle = 'rgba(0,0,0,.26)'; g.beginPath();
      for (i = 0; i < dark.length; i += 4) g.rect(dark[i], dark[i + 1], dark[i + 2], dark[i + 3]);
      g.fill();
    }
    for (var key in B) {
      var bk = B[key], sg = bk.s;
      g.strokeStyle = ck(bk.a); g.lineWidth = bk.lw; g.beginPath();
      for (i = 0; i < sg.length; i += 4) { g.moveTo(sg[i], sg[i + 1]); g.lineTo(sg[i + 2], sg[i + 3]); }
      g.stroke();
    }
    if (scene.academic) {
      g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, TH - 46, TW, 34);
      g.strokeStyle = ck(.03); g.lineWidth = .6; g.beginPath();
      for (var yy = TH - 43; yy < TH - 13; yy += 3) { g.moveTo(0, yy); g.lineTo(TW, yy); }
      g.stroke();
      g.strokeStyle = ck(.24); g.lineWidth = 1; g.beginPath(); g.moveTo(0, TH - 46); g.lineTo(TW, TH - 46); g.stroke();
      g.strokeStyle = ck(.08); g.beginPath(); g.moveTo(0, TH - 49); g.lineTo(TW, TH - 49); g.stroke();
    }
    // cornice and a conduit along the top, skirting along the bottom
    g.fillStyle = sty.ink; g.fillRect(0, 0, TW, 8);
    g.strokeStyle = ck(.22); g.lineWidth = .9; g.beginPath(); g.moveTo(0, 8); g.lineTo(TW, 8); g.stroke();
    g.strokeStyle = ck(.16); g.lineWidth = 2.2; g.beginPath(); g.moveTo(0, 16); g.lineTo(TW, 16); g.stroke();
    g.strokeStyle = ck(.12); g.lineWidth = 1; g.beginPath();
    for (i = 0; i < TW; i += 52) { g.moveTo(i + 20, 13.5); g.lineTo(i + 20, 18.5); g.moveTo(i + 23, 13.5); g.lineTo(i + 23, 18.5); }
    g.stroke();
    g.fillStyle = sty.ink; g.fillRect(0, TH - 12, TW, 12);
    g.strokeStyle = ck(.22); g.lineWidth = .9; g.beginPath(); g.moveTo(0, TH - 12); g.lineTo(TW, TH - 12); g.stroke();
    g.strokeStyle = ck(.06); g.beginPath(); g.moveTo(0, TH - 9); g.lineTo(TW, TH - 9); g.stroke();
    return c;
  }
  function brick(seg, dark, x, y, bw, bh, a, b, hx) {
    seg(.05 + b * .05, .6, x, y, x, y - bh);
    if (a > .83) dark.push(x + .6, y - bh + .6, bw - 1.2, bh - 1.2);
    else if (a < .5) {
      var ha = .025 + b * .055;
      for (var j = 0; j < hx.length; j++) { var px = x + 3 + hx[j] * (bw - 8); seg(ha, .6, px, y - 1.6, px + 2.6, y - bh + 1.6); }
    }
    if (b > .9) seg(.12, .6, x + 1, y - bh + .8, x + bw - 1, y - bh + .8);
  }

  /* ------------------------------------------------------------------ caches shared by every view on the page.
     Tiles and vignettes are keyed by everything that shapes them, so a later week (or a prewarm) can reuse them. */
  var CACHE = {}, CACHE_KEYS = [];
  function cached(key, make) {
    var v = CACHE[key];
    if (v) return v;
    v = CACHE[key] = make(); CACHE_KEYS.push(key);
    if (CACHE_KEYS.length > 40) delete CACHE[CACHE_KEYS.shift()];
    return v;
  }
  function tileFor(scene, sty, k) {
    var key = 'tile|' + (scene.academic ? 'a' : 'h') + (scene.day ? 'd' : 'n') + '|' + sty.base + '|' + sty.rgb + '|' + sty.mul + '|' + sty.ink + '|' + k.toFixed(3);
    return cached(key, function () { return wallTile(scene, sty, k); });
  }
  function vignetteFor(w, h, a) { return cached('vig|' + w + 'x' + h + '|' + a, function () { return vignette(w, h, a); }); }
  var TW_MEMO = {}, TW_N = 0;
  // text width with the context's current font, remembered so labels are not measured on every frame
  function textW(g, s) {
    var key = g.font + '|' + s, v = TW_MEMO[key];
    if (v == null) { if (++TW_N > 400) { TW_MEMO = {}; TW_N = 1; } v = TW_MEMO[key] = g.measureText(s).width; }
    return v;
  }

  /* ------------------------------------------------------------------ the view: draws one frame of a scene */
  function View(canvas, scene, o) {
    this.c = canvas; this.g = canvas.getContext('2d');
    this.sc = scene; this.pal = palette(scene.day); this.fit = o.fit === 'live' ? 'live' : !!o.fit; this.reduced = !!o.reducedMotion;
    this.w = 0; this.h = 0; this.dpr = 1; this.s = 1; this.k = 1; this.fy = 0; this.cam = scene.width / 2;
    this.tubes = []; this.fans = []; this.motes = []; this.tile = null; this.lit = null; this.vig = null; this.fgrad = null;
    this.Lc = canvasOf(2, 2); this.Lg = this.Lc.getContext('2d'); this.Rc = canvasOf(2, 2); this.Rg = this.Rc.getContext('2d');
    for (var x = -260, i = 0; x < scene.width + 460; x += 200, i++) this.tubes.push({ x: x, I: 0, px: 0, i: i });
    for (x = -300, i = 0; x < scene.width + 600; x += 420, i++) this.fans.push({ x: x, a: i * 1.9 });
    var r = rng(hash(scene.id + 'motes'));
    for (i = 0; i < 34; i++) this.motes.push({ x: r(), y: r(), v: .4 + r() * .8, ph: r() * TAU, z: .7 + r() * .7 });
    this.mood = MOOD[o.mood] ? o.mood : 'mid';
    this.setMood(this.mood);
  }
  View.prototype.setMood = function (m) {
    this.mood = MOOD[m] ? m : 'mid'; this.M = MOOD[this.mood];
    var low = this.mood === 'low';
    for (var i = 0; i < this.tubes.length; i++) {
      var tb = this.tubes[i]; tb.on = !(low && i % 3 === 1); tb.flick = low && i % 3 === 2 && !this.reduced;
    }
    this.vig = null;
    if (this.k && this.w) this.makeTiles(false);
  };
  View.prototype.makeTiles = function (base) {
    if (base) {
      this.tile = tileFor(this.sc, { base: this.pal.wall, rgb: '217,212,199', mul: 1, ink: this.pal.ink }, this.k);
      this.basePat = this.g.createPattern(this.tile, 'repeat-x');
    }
    this.lit = tileFor(this.sc, litStyle(this.pal, this.mood, this.sc.day), this.k);
    this.litPat = this.Lg.createPattern(this.lit, 'repeat-x');
  };
  View.prototype.resize = function (w, h, sf) {
    if (!(w > 2 && h > 2)) return false;
    var d = clamp((root.devicePixelRatio || 1) * (sf || 1), .5, 2);
    if (w === this.w && h === this.h && d === this.dpr) return false;   // nothing changed: keep the canvas as it is
    this.w = w; this.h = h; this.dpr = d;
    this.c.width = Math.round(w * d); this.c.height = Math.round(h * d);
    if (this.fit === 'live') {
      // the live projector view keeps only the band that matters (ceiling edge to the front of the floor)
      this.s = Math.min(w / (this.sc.width + 16), h / LIVE_BAND);
      this.fy = Math.round(h / 2 + LIVE_MID * this.s); this.cam = this.sc.width / 2;
    } else if (this.fit) {
      this.s = Math.min(w / (this.sc.width + 24), h / 330);
      this.fy = Math.round(h / 2 + 62 * this.s); this.cam = this.sc.width / 2;
    } else {
      // keep the feet clear of the caption panel, which is reserved at the bottom
      var reserve = h < 460 ? 132 : Math.min(176, h * .3);
      this.s = clamp(Math.min(h / 430, w / 320), .7, 2.1);
      this.fy = Math.round(Math.min((h - reserve) / 2 + 74 * this.s, h - reserve - 26 * this.s));
    }
    this.k = this.s * d;
    var wh = Math.ceil(-CEIL * this.k) + 2;
    this.Lc.width = this.c.width; this.Lc.height = wh;
    this.makeTiles(true);
    // browsers without CanvasPattern.setTransform paint the lit wall through a strip canvas instead
    if (!(this.litPat && this.litPat.setTransform)) {
      if (!this.Sc) { this.Sc = canvasOf(2, 2); this.Sg = this.Sc.getContext('2d'); }
      this.Sc.width = this.c.width; this.Sc.height = wh;
    }
    this.Rc.width = Math.max(1, Math.ceil(this.c.width / 2)); this.Rc.height = Math.max(1, Math.ceil(wh / 2));
    this.vig = null; this.fgrad = null; this.ffade = null;
    return true;
  };
  View.prototype.toWorld = function (px, py) { return { x: (px - this.w / 2) / this.s + this.cam, y: (py - this.fy) / this.s }; };
  View.prototype.clampCam = function (x) {
    var half = this.w / 2 / this.s, W = this.sc.width;
    if (W <= half * 2 - 40) return W / 2;
    return clamp(x, half - 24, W - half + 24);
  };
  View.prototype.worldT = function (g) { g.setTransform(this.k, 0, 0, this.k, (this.w / 2 - this.cam * this.s) * this.dpr, this.fy * this.dpr); };

  function lightI(lt, it, t, M, reduced) {
    var I = lt.door ? lt.i + it.openE * .55 : lt.i;
    if (lt.pulse && !reduced) I *= .8 + .2 * Math.sin(t * 1.7 + it.seed % 7);
    if (lt.flick && !reduced) I *= .76 + .24 * Math.sin(t * 4.1 + Math.sin(t * 1.3) * 2);
    return I * (lt.c === 'red' ? 1 : M.item);
  }
  function tube(g, I, M) {
    g.strokeStyle = chalk(.22); g.lineWidth = .8;
    g.beginPath(); g.moveTo(-17, 0); g.lineTo(-17, 12); g.moveTo(17, 0); g.lineTo(17, 12); g.stroke();
    g.fillStyle = '#0A0D12'; g.fillRect(-27, 12, 54, 5); g.strokeStyle = chalk(.34); g.strokeRect(-27, 12, 54, 5);
    g.fillStyle = I > .02 ? 'rgba(' + M.tubeCol + ',' + (.3 + .7 * Math.min(1, I)) + ')' : chalk(.1);
    g.fillRect(-25, 17, 50, 2.6);
  }
  function fan(g, rot) {
    g.strokeStyle = chalk(.2); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 13); g.stroke();
    g.fillStyle = '#0B0E13'; g.beginPath(); g.ellipse(0, 15, 6, 2.8, 0, 0, TAU); g.fill();
    g.strokeStyle = chalk(.32); g.lineWidth = .8; g.stroke();
    g.lineCap = 'round';
    for (var j = 0; j < 3; j++) {
      var th = rot + j * TAU / 3, ex = Math.cos(th) * 31, ey = Math.sin(th) * 2.6;
      g.strokeStyle = chalk(Math.sin(th) > 0 ? .3 : .16); g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(ex * .2, 15 + ey * .2); g.lineTo(ex, 15.5 + ey); g.stroke();
    }
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function flagsAt(g, it, x, y, tms) {
    for (var j = 0; j < it.flags.length; j++) {
      var fl = it.flags[j], a = backOut((tms - fl.t0) / 420);
      if (a <= 0) continue;
      var fx = x + j * 14;
      g.strokeStyle = chalk(.75); g.lineWidth = 1.2; g.beginPath(); g.moveTo(fx, y); g.lineTo(fx, y - 21 * a); g.stroke();
      g.fillStyle = fl.color; g.beginPath(); g.moveTo(fx + .5, y - 21 * a); g.lineTo(fx + 13 * a, y - 17 * a); g.lineTo(fx + .5, y - 13 * a); g.closePath(); g.fill();
    }
  }
  // the letter sign hanging from the ceiling over each place
  function plaque(g, it, sel, near, tms, sp) {
    var op = it.option, txt = (op.letter || '?') + ' ' + suitSym(op.suit);
    g.font = '800 13px ' + SANS;
    var tw = textW(g, txt), pw = Math.round(tw + (sel ? 33 : 20)), ph = 20, y = PLAQUE_Y - ph / 2 + (near ? 1 : 0), x = -pw / 2;
    if (sel) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .34; g.drawImage(sp.red, -pw, y - 18, pw * 2, ph + 36); g.restore(); }
    g.strokeStyle = chalk(.3); g.lineWidth = .8;
    g.beginPath(); g.moveTo(x + 7, CEIL + 9); g.lineTo(x + 7, y); g.moveTo(-x - 7, CEIL + 9); g.lineTo(-x - 7, y); g.stroke();
    rr(g, x, y, pw, ph, 3); g.fillStyle = sel ? RED : 'rgba(9,12,18,.96)'; g.fill();
    g.strokeStyle = sel ? 'rgba(255,226,210,.65)' : chalk(near ? .95 : .55); g.lineWidth = near ? 1.4 : 1; g.stroke();
    g.fillStyle = sel ? '#FFF4EA' : chalk(near ? 1 : .9); g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillText(txt, x + 10, y + ph / 2 + .5);
    if (sel) {
      g.strokeStyle = '#FFF4EA'; g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-x - 18.5, y + 10); g.lineTo(-x - 15, y + 13.5); g.lineTo(-x - 9, y + 6.5); g.stroke();
    }
    flagsAt(g, it, x + 4, y, tms);
  }
  function vignette(w, h, a) {
    var c = canvasOf(w / 2, h / 2), g = c.getContext('2d'), cw = c.width, ch = c.height, m = Math.max(cw, ch);
    var gr = g.createRadialGradient(cw / 2, ch * .46, m * .2, cw / 2, ch * .46, m * .8);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.6, 'rgba(0,0,0,' + (a * .4) + ')'); gr.addColorStop(1, 'rgba(0,0,0,' + a + ')');
    g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
    var lg = g.createLinearGradient(0, 0, 0, ch);
    lg.addColorStop(0, 'rgba(0,0,0,' + (a * .5) + ')'); lg.addColorStop(.22, 'rgba(0,0,0,0)'); lg.addColorStop(.8, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,' + (a * .55) + ')');
    g.fillStyle = lg; g.fillRect(0, 0, cw, ch);
    return c;
  }
  // small things on the wall between places, so the corridor never looks empty
  function dressing(g, x, seed, v, room) {
    var r = rng(seed), kind = (seed >>> 3) % 6;
    g.save(); g.translate(x, 0);
    if (kind === 0) {
      box(g, -7, -70, 14, 20, '#0C1016', .38, .9); box(g, -4, -65, 3, 6, chalk(.4)); box(g, 1, -65, 3, 6, chalk(.4));
      sk(g, .14, 1.6); ln(g, 0, -70, 0, CEIL + 16);
    } else if (kind === 1 && room > 40) {
      paper(g, -12 + r() * 6, -112 + r() * 10, 18 + r() * 6, 24, -.06 + r() * .12, r);
    } else if (kind === 2 && room > 50) {
      sk(g, .2, 1.4); ln(g, -18, -76, 18, -76);
      for (var i = -1; i <= 1; i++) { g.fillStyle = '#10141B'; g.beginPath(); g.moveTo(i * 12 - 5, -74); g.lineTo(i * 12 + 5, -74); g.lineTo(i * 12 + 3.5, -60); g.lineTo(i * 12 - 3.5, -60); g.closePath(); g.fill(); sk(g, .4, .9); g.stroke(); }
    } else if (kind === 3) {
      g.fillStyle = '#0E1218'; g.beginPath(); g.moveTo(-7, -20); g.lineTo(7, -20); g.lineTo(5.5, 0); g.lineTo(-5.5, 0); g.closePath(); g.fill();
      sk(g, .4, 1); g.stroke(); ln(g, -8, -20, 8, -20);
    } else if (kind === 4) {
      sk(g, .16, 3.2); ln(g, 0, CEIL + 16, 0, -12);
      sk(g, .3, 1); for (var y = -150; y < -20; y += 34) ln(g, -3.5, y, 3.5, y);
    } else {
      box(g, -9, -104, 18, 12, '#0A0D12', .3, .8); g.fillStyle = chalk(.35); g.fillRect(-6, -100, 12, 1.2); g.fillRect(-6, -97, 8, 1.2);
    }
    g.restore();
  }

  // st: { focus, current, figs:[{x,y,p,o}], hook, hookItem, floorHook, floorItem, edge }
  View.prototype.draw = function (tms, st) {
    var g = this.g, sc = this.sc, s = this.s, d = this.dpr, w = this.w, h = this.h, pal = this.pal, M = this.M;
    if (!this.tile) return;
    var cam = this.cam, fy = this.fy, k = this.k, sp = sprites(), t = tms / 1000, items = sc.items, i, j, it, x, lt, I, tb;
    var half = w / 2 / s, L = cam - half - 160, R = cam + half + 160, yC = fy + CEIL * s, cw = this.c.width;
    var v = { t: t, tms: tms, M: M, mood: this.mood, day: sc.day, pal: pal, sp: sp, reduced: this.reduced, hook: null, near: false };
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = pal.ceil; g.fillRect(0, 0, cw, this.c.height);

    // ceiling: beams receding toward the viewer, fans and tube lights hanging nearer than the wall
    g.setTransform(d, 0, 0, d, 0, 0); g.lineWidth = 1;
    var u = yC / (110 * s);
    g.strokeStyle = chalk(.05); g.beginPath();
    for (x = Math.floor(L / 120) * 120; x < R; x += 120) {
      var ax = (x - cam) * s + w / 2, bx = (x - cam) * 1.55 * s + w / 2;
      g.moveTo(ax, yC); g.lineTo(ax + (bx - ax) * u, 0);
    }
    g.stroke();
    for (i = 1; i < 7; i++) {
      var yy = yC - (i * i * 4 + 4) * s; if (yy < 0) break;
      g.strokeStyle = chalk(.04); g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke();
    }
    var tubeY = yC - Math.min(54 * s, yC * .62), fanY = yC - Math.min(132 * s, yC * .95), kt = k * P_CEIL, kf = k * 1.5;
    for (i = 0; i < this.tubes.length; i++) {
      tb = this.tubes[i]; tb.px = (tb.x - cam) * P_CEIL * s + w / 2; tb.I = 0;
      if (tb.px < -200 * s || tb.px > w + 200 * s) continue;
      tb.I = tb.on ? M.i * (tb.flick ? flick(t, i) : 1) * (sc.day ? .6 : 1) : 0;
    }
    if (yC > 70 * s) for (i = 0; i < this.fans.length; i++) {
      var fn = this.fans[i], fx = (fn.x - cam) * 1.5 * s + w / 2;
      if (fx < -70 * s || fx > w + 70 * s) continue;
      g.setTransform(kf, 0, 0, kf, fx * d, fanY * d); fan(g, this.reduced ? fn.a : fn.a + t * M.fan);
    }
    g.setTransform(d, 0, 0, d, 0, 0); g.globalCompositeOperation = 'lighter';
    for (i = 0; i < this.tubes.length; i++) {
      tb = this.tubes[i]; if (tb.I <= 0) continue;
      g.globalAlpha = .22 * tb.I; g.drawImage(sp[M.tube], tb.px - 80 * s, tubeY - 20 * s, 160 * s, 80 * s);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    for (i = 0; i < this.tubes.length; i++) {
      tb = this.tubes[i]; if (tb.px < -200 * s || tb.px > w + 200 * s) continue;
      g.setTransform(kt, 0, 0, kt, tb.px * d, tubeY * d); tube(g, tb.I, M);
    }

    // the wall, then the same wall lit, revealed only where light falls (one pattern fill each)
    g.setTransform(1, 0, 0, 1, 0, 0);
    var tw = this.tile.width, x0 = Math.round(((0 - cam) * s + w / 2) * d), ty = Math.round(yC * d), th = this.tile.height;
    var tx0 = x0 - Math.ceil(x0 / tw) * tw, tx;
    if (this.basePat && this.basePat.setTransform) {
      this.basePat.setTransform(new root.DOMMatrix([1, 0, 0, 1, tx0, ty]));
      g.fillStyle = this.basePat; g.fillRect(0, ty, cw, th);
    } else for (tx = tx0; tx < cw; tx += tw) g.drawImage(this.tile, tx, ty);
    var lg = this.Lg, LH = this.Lc.height;
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1; lg.clearRect(0, 0, cw, LH);
    for (i = 0; i < this.tubes.length; i++) {
      tb = this.tubes[i]; if (tb.I <= 0) continue;
      lg.globalAlpha = Math.min(1, tb.I * 1.15); lg.drawImage(sp.white, (tb.px - 190 * s) * d, -110 * s * d, 380 * s * d, 360 * s * d);
    }
    for (i = 0; i < items.length; i++) {
      it = items[i]; if (!it.lights || it.x < L || it.x > R) continue;
      for (j = 0; j < it.lights.length; j++) {
        lt = it.lights[j]; I = lightI(lt, it, t, M, this.reduced); if (I <= .01) continue;
        var lx = ((it.x + lt.x - cam) * s + w / 2) * d, ly = (lt.y - CEIL) * s * d, lr = lt.r * 1.5 * s * d;
        lg.globalAlpha = Math.min(1, I * 1.7); lg.drawImage(sp[lt.c === 'red' ? 'red' : 'white'], lx - lr, ly - lr, lr * 2, lr * 2);
      }
    }
    lg.globalAlpha = 1; lg.globalCompositeOperation = 'source-in';
    if (this.litPat && this.litPat.setTransform) {
      this.litPat.setTransform(new root.DOMMatrix([1, 0, 0, 1, tx0, 0]));
      lg.fillStyle = this.litPat; lg.fillRect(0, 0, cw, LH);
    } else {
      var sg = this.Sg; sg.clearRect(0, 0, cw, LH);
      for (tx = tx0; tx < cw; tx += tw) sg.drawImage(this.lit, tx, 0);
      lg.drawImage(this.Sc, 0, 0);
    }
    lg.globalCompositeOperation = 'source-over';
    g.drawImage(this.Lc, 0, ty);

    // a soft bloom from places onto the wall
    this.worldT(g); g.globalCompositeOperation = 'lighter';
    for (i = 0; i < items.length; i++) {
      it = items[i]; if (!it.lights || it.x < L || it.x > R) continue;
      for (j = 0; j < it.lights.length; j++) {
        lt = it.lights[j]; I = lightI(lt, it, t, M, this.reduced); if (I <= .005) continue;
        g.globalAlpha = Math.min(1, I * .55); g.drawImage(sp[lt.c], it.x + lt.x - lt.r, lt.y - lt.r, lt.r * 2, lt.r * 2);
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

    // wall dressing, places, then their hanging signs
    for (i = 0; i + 1 < items.length; i++) {
      var a2 = items[i], b2 = items[i + 1], room = (b2.x - a2.x) - (KIND_W[a2.kind] + KIND_W[b2.kind]) / 2;
      x = (a2.x + b2.x) / 2;
      if (room > 26 && x > L && x < R) dressing(g, x + ((KIND_W[a2.kind] - KIND_W[b2.kind]) / 4), a2.seed, v, room);
    }
    for (i = 0; i < items.length; i++) {
      it = items[i]; if (it.x < L || it.x > R) continue;
      v.hook = st.hookItem === it ? st.hook : null; v.near = st.focus === it;
      g.save(); g.translate(it.x, 0); (KIND[it.kind] || KIND.door)(g, it, v); g.restore();
    }
    v.hook = null;
    for (i = 0; i < items.length; i++) {
      it = items[i]; if (it.x < L || it.x > R) continue;
      g.save(); g.translate(it.x, 0);
      if (it.type === 'option') plaque(g, it, st.current === it.id, st.focus === it, tms, sp);
      else if (it.type === 'exit') { if (st.current === 'leave') exitCheck(g); flagsAt(g, it, -15, -142, tms); }
      g.restore();
    }
    if (st.onWall) st.onWall(g, v);       // live view: who is inside each place, clue glints

    // floor: base, a mirror of the wall that fades with distance, seams, pools of light
    g.setTransform(d, 0, 0, d, 0, 0);
    if (!this.fgrad) {
      this.fgrad = g.createLinearGradient(0, fy, 0, h); this.fgrad.addColorStop(0, pal.floorA); this.fgrad.addColorStop(1, pal.floorB);
      this.ffade = g.createLinearGradient(0, fy, 0, fy + 170 * s);
      this.ffade.addColorStop(0, 'rgba(' + pal.floorRGB + ',.12)'); this.ffade.addColorStop(.55, 'rgba(' + pal.floorRGB + ',.78)'); this.ffade.addColorStop(1, 'rgba(' + pal.floorRGB + ',1)');
    }
    g.fillStyle = this.fgrad; g.fillRect(0, fy, w, h - fy);
    var rc = this.Rc, rg = this.Rg, wh = (fy - yC) * d;
    rg.setTransform(1, 0, 0, 1, 0, 0); rg.clearRect(0, 0, rc.width, rc.height);
    rg.drawImage(this.c, 0, Math.round(yC * d), cw, Math.round(wh), 0, 0, rc.width, rc.height);
    g.save(); g.setTransform(1, 0, 0, -1, 0, 2 * fy * d); g.globalAlpha = M.refl;
    g.drawImage(rc, 0, yC * d, cw, wh); g.restore();
    g.setTransform(d, 0, 0, d, 0, 0);
    g.fillStyle = this.ffade; g.fillRect(0, fy, w, Math.min(h - fy, 170 * s));
    var rows = [3, 9, 17, 28, 43, 63, 90, 125, 170, 230, 300];
    for (i = 0; i < rows.length; i++) {
      var ry = fy + rows[i] * s; if (ry > h) break;
      g.strokeStyle = chalk(.06 - i * .004); g.beginPath(); g.moveTo(0, ry); g.lineTo(w, ry); g.stroke();
    }
    var ub = (h - fy) / (90 * s);
    g.strokeStyle = chalk(.045); g.beginPath();
    for (x = Math.floor(L / 64) * 64; x < R; x += 64) {
      var a1 = (x - cam) * s + w / 2, b1 = (x - cam) * P_FRONT * s + w / 2;
      g.moveTo(a1, fy); g.lineTo(a1 + (b1 - a1) * ub, h);
    }
    g.stroke();
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, fy, w, 2.5 * s);
    g.globalCompositeOperation = 'lighter';
    for (i = 0; i < this.tubes.length; i++) {
      tb = this.tubes[i]; if (tb.I <= 0) continue;
      g.globalAlpha = .22 * tb.I; g.drawImage(sp[M.tube], tb.px - 120 * s, fy - 8 * s, 240 * s, 50 * s);
      g.globalAlpha = .13 * tb.I; g.drawImage(sp[M.tube], tb.px - 16 * s, fy + 10 * s, 32 * s, 200 * s);
    }
    this.worldT(g);
    for (i = 0; i < items.length; i++) {
      it = items[i]; if (!it.lights || it.x < L || it.x > R) continue;
      for (j = 0; j < it.lights.length; j++) {
        lt = it.lights[j]; I = lightI(lt, it, t, M, this.reduced); if (I <= .005) continue;
        var cx = it.x + lt.x;
        g.globalAlpha = Math.min(1, I * .6); g.drawImage(sp[lt.c], cx - lt.r * 1.15, -lt.r * .12, lt.r * 2.3, lt.r * .5);
        g.globalAlpha = Math.min(1, I * .3); g.drawImage(sp[lt.c], cx - lt.r * .2, 3, lt.r * .4, lt.r * 1.5);
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    for (i = 0; i < items.length; i++) {
      it = items[i]; if (!FLOOR[it.kind] || it.x < L || it.x > R) continue;
      v.hook = st.floorItem === it ? st.floorHook : null;
      g.save(); g.translate(it.x, 0); FLOOR[it.kind](g, it, v); g.restore();
    }
    v.hook = null;

    // the two ends of the corridor
    g.setTransform(d, 0, 0, d, 0, 0);
    this.endWall(g, 0, -1, yC, u, ub); this.endWall(g, sc.width, 1, yC, u, ub);

    // people, nearest last, each with a shadow and a faint reflection
    this.worldT(g);
    var figs = st.figs || [];
    figs.sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < figs.length; i++) {
      var f = figs[i]; if (f.hidden) continue;
      var fa = f.o.alpha == null ? 1 : f.o.alpha;
      g.save(); g.translate(0, 2 * f.y); g.scale(1, -1); g.globalAlpha = .14 * fa; figure(g, f.x, f.y, f.p, f.o); g.restore();
      g.globalAlpha = .6 * fa; g.drawImage(sp.shadow, f.x - 20, f.y - 5, 40, 10); g.globalAlpha = 1;
      figure(g, f.x, f.y, f.p, f.o);
    }
    if (st.people) { st.people(g, v); this.worldT(g); g.globalAlpha = 1; }   // live view: the crowd

    // dust in warm light, high trust only
    if (this.mood === 'high' && !this.reduced) {
      g.globalCompositeOperation = 'lighter'; g.fillStyle = '#FFE6C0';
      var span = R - L;
      for (i = 0; i < this.motes.length; i++) {
        var m = this.motes[i];
        var mx = L + ((m.x * span + t * 7 * m.v) % span + span) % span, my = CEIL + 30 + ((m.y * 150 - t * 5 * m.v) % 150 + 150) % 150;
        g.globalAlpha = .14 + .24 * (.5 + .5 * Math.sin(t * 1.4 + m.ph)); g.fillRect(mx, my, 1.3 * m.z, 1.3 * m.z);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }

    // mood darkness and vignette
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (M.dark) { g.fillStyle = 'rgba(0,0,0,' + M.dark + ')'; g.fillRect(0, 0, cw, this.c.height); }
    if (!this.vig) this.vig = vignetteFor(w, h, M.vig);
    g.drawImage(this.vig, 0, 0, cw, this.c.height);
    if (st.edge) this.edges(g, st);
  };
  View.prototype.endWall = function (g, wx, side, yC, u, ub) {
    var s = this.s, w = this.w, h = this.h, cam = this.cam, fy = this.fy, sx = (wx - this.cam) * s + w / 2;
    if ((side < 0 && sx <= -2) || (side > 0 && sx >= w + 2)) return;
    var tx = sx + ((wx - cam) * 1.55 * s + w / 2 - sx) * u, bx = sx + ((wx - cam) * P_FRONT * s + w / 2 - sx) * ub, e = side < 0 ? -4 : w + 4;
    g.beginPath(); g.moveTo(sx, yC); g.lineTo(tx, 0); g.lineTo(e, 0); g.lineTo(e, h); g.lineTo(bx, h); g.lineTo(sx, fy); g.closePath();
    g.fillStyle = this.pal.end; g.fill();
    g.strokeStyle = chalk(.24); g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(tx, 0); g.lineTo(sx, yC); g.lineTo(sx, fy); g.lineTo(bx, h); g.stroke();
  };
  // letters of places off the screen, at the foot of each edge
  View.prototype.edges = function (g, st) {
    var s = this.s, w = this.w, d = this.dpr, left = [], right = [], items = this.sc.items;
    for (var i = 0; i < items.length; i++) {
      var it = items[i]; if (it.type === 'clue') continue;
      var sx = (it.x - this.cam) * s + this.w / 2, tag = it.type === 'exit' ? 'EXIT' : (it.option.letter || '?') + ' ' + suitSym(it.option.suit);
      if (sx < 6) left.push(tag); else if (sx > w - 6) right.push(tag);
    }
    g.setTransform(d, 0, 0, d, 0, 0);
    g.font = '700 14px ' + MONO; g.textBaseline = 'middle';
    var y = Math.min(this.h - 18, this.fy + 26 * s);
    if (left.length) edgeTag(g, '‹ ' + left.join('  '), 8, y, 'left');
    if (right.length) edgeTag(g, right.join('  ') + ' ›', w - 8, y, 'right');
  };
  function edgeTag(g, txt, x, y, side) {
    var tw = textW(g, txt) + 14, bx = side === 'left' ? x : x - tw;
    rr(g, bx, y - 12, tw, 24, 12); g.fillStyle = 'rgba(7,9,13,.72)'; g.fill();
    g.strokeStyle = chalk(.22); g.lineWidth = 1; g.stroke();
    g.fillStyle = chalk(.86); g.textAlign = 'left'; g.fillText(txt, bx + 7, y + .5);
  }
  function exitCheck(g) {
    g.strokeStyle = '#FFF4EA'; g.lineWidth = 1.8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(22, -129); g.lineTo(25, -126); g.lineTo(30, -133); g.stroke();
  }

  /* ------------------------------------------------------------------ places. Local coordinates: x = 0 is the
     place's centre, y = 0 is the foot of the wall. v carries time, mood, palette and the avatar hook. */
  function sk(g, a, w) { g.strokeStyle = chalk(a); g.lineWidth = w || 1; }
  function ln(g, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  function box(g, x, y, w, h, fill, a, lw) {
    if (fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }
    if (a) { sk(g, a, lw); g.strokeRect(x, y, w, h); }
  }
  function glowAt(g, v, c, x, y, rx, ry, a) {
    if (!(a > .004)) return;
    var ga = g.globalAlpha, co = g.globalCompositeOperation;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = ga * Math.min(1, a);
    g.drawImage(v.sp[c], x - rx, y - ry, rx * 2, ry * 2);
    g.globalAlpha = ga; g.globalCompositeOperation = co;
  }
  function signPlate(g, text, y) {
    g.font = '700 8px ' + MONO;
    var tw = textW(g, text) + 10;
    box(g, -tw / 2, y - 6, tw, 12, '#06080C', .45, .8);
    g.fillStyle = chalk(.88); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, y + .5);
  }
  // a doorway; inner() paints the room behind it, the avatar hook draws someone standing in it
  function doorway(g, it, v, w, h, inner) {
    var o = it.openE || 0, x = -w / 2, pw = w * (1 - .8 * o);
    g.fillStyle = '#020305'; g.fillRect(x, -h, w, h);
    if (o > .01 && inner) { g.save(); g.beginPath(); g.rect(x, -h, w, h); g.clip(); inner(g, it, v, w, h, o); g.restore(); }
    if (v.hook) v.hook(g, it);
    g.fillStyle = v.pal.door; g.fillRect(x, -h, pw, h);
    if (o > .01) { g.fillStyle = 'rgba(0,0,0,' + (o * .5) + ')'; g.fillRect(x, -h, pw, h); }
    if (pw > 12) {
      sk(g, .045, .8); g.beginPath();
      for (var gx = x + 3.5; gx < x + pw - 2; gx += 4.6) { g.moveTo(gx, -h + 2); g.lineTo(gx, -2); }
      g.stroke();
      sk(g, .12, .7); g.strokeRect(x + 5, -h + 7, pw - 10, h * .38); g.strokeRect(x + 5, -h * .53, pw - 10, h * .45);
    }
    sk(g, .3 + .35 * o, 1); ln(g, x + pw, -h, x + pw, 0);
    if (pw > 16) { g.fillStyle = chalk(.78); g.beginPath(); g.arc(x + pw - 6, -h * .47, 1.7, 0, TAU); g.fill(); }
    sk(g, .5, 1.6); g.strokeRect(x - 2.5, -h - 2.5, w + 5, h + 2.5);
    sk(g, .13, .8); g.strokeRect(x - 5.5, -h - 5.5, w + 11, h + 5.5);
  }
  var PLAIN = { openE: 0, kind: 'door' };
  function warmIn(g, it, v, w, h) {
    g.fillStyle = '#2A1D10'; g.fillRect(-w / 2, -h, w, h);
    glowAt(g, v, 'amber', w * .15, -h * .55, w * .9, h * .6, .9);
    box(g, -w / 2, -38, w, 3, '#120C07', .25, .6);
    g.fillStyle = 'rgba(206,224,246,.55)'; g.fillRect(-4, -50, 13, 9); box(g, -6, -41, 17, 2, '#120C07');
    sk(g, .35, 1.2); ln(g, 16, -38, 13, -58); ln(g, 13, -58, 20, -62);
    glowAt(g, v, 'warm', 19, -56, 14, 10, .8);
  }
  function darkIn(g, it, v, w, h) {
    g.fillStyle = '#080B10'; g.fillRect(-w / 2, -h, w, h);
    box(g, -10, -86, 22, 28, '#0D1420', .25, .8); sk(g, .2, .7); ln(g, 1, -86, 1, -58); ln(g, -10, -72, 12, -72);
    glowAt(g, v, 'cool', 1, -72, 18, 18, .25);
  }
  function labIn(g, it, v, w, h) {
    g.fillStyle = '#08101B'; g.fillRect(-w / 2, -h, w, h);
    glowAt(g, v, 'cool', 0, -56, 40, 30, .55);
    for (var r = 0; r < 2; r++) for (var c = -2; c <= 2; c++) box(g, c * 10 - 4, -66 + r * 18, 8, 6, c === 0 && r === 0 ? 'rgba(236,238,241,.75)' : 'rgba(206,224,246,.42)');
    box(g, -w / 2, -50, w, 2, '#04070C'); box(g, -w / 2, -32, w, 2, '#04070C');
  }
  function outside(g, it, v, w, h) {
    var gr = g.createLinearGradient(0, -h, 0, 0); gr.addColorStop(0, '#0B1A2E'); gr.addColorStop(1, '#04080F');
    g.fillStyle = gr; g.fillRect(-w / 2, -h, w, h);
    g.fillStyle = chalk(.75); g.beginPath(); g.arc(8, -82, 4, 0, TAU); g.fill(); glowAt(g, v, 'cool', 8, -82, 18, 18, .4);
    sk(g, .22, 1); ln(g, -w / 2, -26, w / 2, -26);
    sk(g, .14, .8); for (var i = 0; i < 4; i++) ln(g, -18 + i * 9, -20 + i, -12 + i * 9, -20 + i);
    sk(g, .35, .9);
    for (i = 0; i < 9; i++) { var rx = -w / 2 + 3 + i * 5.4, sw = v.reduced ? 0 : Math.sin(v.t * .9 + i) * 1.2; ln(g, rx, 0, rx + 1 + sw, -12 - (i * 7 % 9)); }
  }
  function notes(g, t) {
    for (var i = 0; i < 3; i++) {
      var ph = (t * .32 + i / 3) % 1, x = -12 + i * 11 + Math.sin(ph * 6 + i) * 3, y = -6 - ph * 50;
      g.globalAlpha = Math.sin(ph * Math.PI) * .75;
      g.fillStyle = chalk(.9); g.beginPath(); g.ellipse(x, y, 2.2, 1.6, -.4, 0, TAU); g.fill();
      sk(g, .9, .8); ln(g, x + 2, y, x + 2, y - 7); ln(g, x + 2, y - 7, x + 5, y - 5);
    }
    g.globalAlpha = 1;
  }
  function bust(g, x, y, f) {
    g.fillStyle = '#0B0F15'; g.beginPath(); g.ellipse(x, y + 12, 10, 9, 0, Math.PI, TAU); g.fill();
    g.beginPath(); g.arc(x, y, 5.5, 0, TAU); g.fill();
    sk(g, .3, 1); g.beginPath(); g.arc(x, y, 5.5, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    g.beginPath(); g.ellipse(x, y + 12, 10, 9, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.fillStyle = 'rgba(206,224,246,.8)'; g.fillRect(x + f * 7, y + 4, 3, 4);
  }
  function glass(g, x, y, w, h, col) {
    if (w < 1) return;
    g.fillStyle = 'rgba(170,196,226,.06)'; g.fillRect(x, y, w, h * .58);
    g.fillStyle = col; g.fillRect(x, y + h * .58, w, h * .42);
    sk(g, .45, 1.2); g.strokeRect(x, y, w, h); ln(g, x, y + h * .58, x + w, y + h * .58);
    sk(g, .12, 2); ln(g, x + w * .2, y + h * .38, x + w * .6, y + h * .08);
  }
  function paper(g, x, y, w, h, a, r) {
    g.save(); g.translate(x, y); g.rotate(a);
    box(g, 0, 0, w, h, chalk(.16), .32, .6);
    sk(g, .3, .6); for (var i = 4; i < h - 2; i += 3.2) ln(g, 2.5, i, 2.5 + (w - 5) * (.5 + r() * .5), i);
    g.fillStyle = chalk(.85); g.fillRect(w / 2 - .8, 1, 1.6, 1.6);
    g.restore();
  }
  function chair(g, x, f) {
    sk(g, .38, 1.3); ln(g, x - 7 * f, -14, x + 8 * f, -14); ln(g, x - 7 * f, -14, x - 9 * f, -36);
    ln(g, x - 6 * f, -14, x - 7 * f, 0); ln(g, x + 7 * f, -14, x + 8 * f, 0);
  }
  function hand(g, a, len, w, y, al) { sk(g, al, w); ln(g, 0, y, Math.sin(a) * len, y - Math.cos(a) * len); }

  var KIND = {}, FLOOR = {};
  KIND.door = function (g, it, v) {
    var w = 50, h = 106, lit = it.lit || it.kind === 'room', i;
    if (it.sign) signPlate(g, it.sign, -h - 15);
    else {
      box(g, -w / 2, -h - 18, w, 12, lit ? '#6B4A22' : '#04060A', .42, 1);
      if (lit) glowAt(g, v, 'amber', 0, -h - 12, 32, 13, .7 * v.M.item);
      sk(g, .3, .8); for (i = 1; i < 5; i++) ln(g, -w / 2 + i * 10, -h - 18, -w / 2 + i * 10, -h - 6);
    }
    doorway(g, it, v, w, h, lit ? warmIn : darkIn);
    if (!it.sign && it.openE < .25) {
      box(g, -8, -h + 12, 16, 7, '#05070A', .35, .6); g.fillStyle = chalk(.42); g.fillRect(-5, -h + 15, 10, 1.2);
    }
    if (lit) glowAt(g, v, 'amber', 0, -1, 27, 3.2, .95 * v.M.item);
    if (it.glow) glowAt(g, v, 'cool', 0, -1, 25, 3, (.6 + (v.reduced ? 0 : .25 * Math.sin(v.t * 1.7 + it.seed % 7))) * v.M.item);
    if (it.id === 'music' && v.mood === 'high' && !v.reduced) notes(g, v.t);
  };
  KIND.room = KIND.door;
  KIND.common = function (g, it, v) {
    var w = 92, h = 104, o = it.openE || 0, fl = v.reduced ? .8 : .72 + .28 * Math.sin(v.t * 3.1) * Math.sin(v.t * 1.7 + 1);
    signPlate(g, 'COMMON ROOM', -h - 15);
    g.fillStyle = '#05080D'; g.fillRect(-w / 2, -h, w, h);
    glowAt(g, v, 'cool', 22, -68, 50, 42, .6 * fl * v.M.item);
    box(g, 10, -80, 26, 17, 'rgba(196,214,238,' + (.32 + .22 * fl) + ')', .35, .8);
    bust(g, -24, -54, 1); bust(g, -4, -57, -1); bust(g, 28, -52, 1);
    if (v.hook) v.hook(g, it);
    var pw = (w / 2) * (1 - .8 * o);
    glass(g, -w / 2, -h, pw, h, v.pal.door); glass(g, w / 2 - pw, -h, pw, h, v.pal.door);
    sk(g, .5, 1.6); g.strokeRect(-w / 2 - 2.5, -h - 2.5, w + 5, h + 2.5);
  };
  KIND.stairs = function (g, it, v) {
    var w = 92, h = 116, i;
    g.fillStyle = '#020304'; g.fillRect(-w / 2, -h, w, h);
    box(g, 14, -100, 18, 24, '#08101C', .2, .8); glowAt(g, v, v.day ? 'day' : 'cool', 23, -88, 22, 20, .22);
    sk(g, .4, 1.4); ln(g, -w / 2 + 2, -40, w / 2, -4);
    sk(g, .22, 1); for (i = 0; i < 5; i++) { var bx = -w / 2 + 10 + i * 19; ln(g, bx, -40 + (bx + w / 2 - 2) * 36 / (w - 2), bx, 0); }
    if (v.hook) v.hook(g, it);
    sk(g, .5, 1.6); g.strokeRect(-w / 2 - 2.5, -h - 2.5, w + 5, h + 2.5);
    rr(g, -18, -h - 25, 36, 14, 2); g.fillStyle = RED; g.fill();
    g.font = '800 9px ' + SANS; g.fillStyle = '#FFF1E6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', 0, -h - 17.5);
    glowAt(g, v, 'red', 0, -h - 18, 30, 16, .45);
    sk(g, .3, 1); ln(g, 0, -h - 11, 0, -h - 3);
  };
  // the stairwell drops away behind the walking lane; whoever goes down sinks behind its front lip
  FLOOR.stairs = function (g, it, v) {
    var w = 92, i;
    g.fillStyle = '#020304'; g.fillRect(-w / 2, 0, w, 12);
    for (i = 0; i < 3; i++) { sk(g, .3 - i * .08, 1); ln(g, -w / 2 + 10 + i * 24, 2.5 + i * 3.4, w / 2 - 2, 2.5 + i * 3.4); }
    if (v.hook) { g.save(); g.beginPath(); g.rect(-w / 2 - 70, -260, w + 140, 272); g.clip(); v.hook(g, it); g.restore(); }
    sk(g, .34, 1.2); ln(g, -w / 2, 12, w / 2, 12);
    sk(g, .18, 1); ln(g, -w / 2, 0, -w / 2, 12); ln(g, w / 2, 0, w / 2, 12);
  };
  KIND.terrace = function (g, it, v) {
    var w = 56, h = 112, i, st = [[6, 8], [14, 13], [20, 7], [9, 20], [18, 24]];
    signPlate(g, 'TERRACE', -h - 13);
    g.fillStyle = '#020304'; g.fillRect(-w / 2, -h, w, h);
    box(g, 2, -h + 3, 22, 28, '#071020'); glowAt(g, v, 'cool', 13, -h + 16, 22, 18, .3);
    g.fillStyle = chalk(.8);
    for (i = 0; i < st.length; i++) { g.globalAlpha = v.reduced ? 1 : .55 + .45 * Math.sin(v.t * 1.3 + i * 2); g.fillRect(st[i][0], -h + st[i][1], 1.2, 1.2); }
    g.globalAlpha = 1;
    sk(g, .45, 1.1); g.beginPath(); g.moveTo(-w / 2, 0);
    for (i = 0; i < 7; i++) { var sx = -w / 2 + i * 7.4; g.lineTo(sx, -(i + 1) * 12); g.lineTo(sx + 7.4, -(i + 1) * 12); }
    g.stroke();
    sk(g, .35, 1.3); ln(g, -w / 2 + 2, -28, w / 2 - 4, -108);
    if (v.hook) v.hook(g, it);
    sk(g, .5, 1.6); g.strokeRect(-w / 2 - 2.5, -h - 2.5, w + 5, h + 2.5);
  };
  KIND.board = function (g, it, v) {
    var r = rng(it.seed), m = v.mood, i;
    box(g, -35, -134, 70, 54, '#0E1218', .5, 1.2);
    g.fillStyle = chalk(.06); for (i = 0; i < 26; i++) g.fillRect(-33 + r() * 66, -132 + r() * 50, .9, .9);
    paper(g, -29, -128, 22, 28, -.05, r); paper(g, -4, -126, 26, 20, .04, r); paper(g, 6, -103, 22, 18, -.03, r);
    if (m === 'high') {
      g.save(); g.translate(-27, -98); sk(g, .4, .7);
      for (i = 0; i < 7; i++) { if (i === 2 || i === 5) box(g, i * 3, 0, 2.4, 9, chalk(.3)); else ln(g, i * 3, 0, i * 3 + 2.4, 0); }
      g.restore();
    } else if (m === 'low') {
      paper(g, -20, -112, 18, 22, .12, r);
      sk(g, .7, 1.2); ln(g, -2, -124, 20, -108); ln(g, 20, -124, -2, -108);
    } else box(g, -4, -126, 26, 4, chalk(.4));
  };
  KIND.clock = function (g, it, v) {
    var y = -150, R = 13, i, a;
    g.fillStyle = '#0D1117'; g.beginPath(); g.arc(0, y, R, 0, TAU); g.fill(); sk(g, .65, 1.5); g.stroke();
    sk(g, .45, .9);
    for (i = 0; i < 12; i++) { a = i / 12 * TAU; ln(g, Math.sin(a) * (R - 3.5), y - Math.cos(a) * (R - 3.5), Math.sin(a) * (R - 1.5), y - Math.cos(a) * (R - 1.5)); }
    g.lineCap = 'round';
    hand(g, (11 + 48 / 60) / 12 * TAU, 6.5, 1.8, y, .9); hand(g, 48 / 60 * TAU, 9.5, 1.3, y, .9);
    hand(g, (v.reduced ? 7 : Math.floor(v.t) % 60) / 60 * TAU, 10.5, .6, y, .55);
    g.fillStyle = chalk(.9); g.beginPath(); g.arc(0, y, 1.3, 0, TAU); g.fill();
    box(g, -6, -66, 12, 18, '#0B0E14', .35, .8); box(g, -3, -62, 2, 4, chalk(.4)); box(g, 1, -62, 2, 4, chalk(.4));
  };
  KIND.cooler = function (g, it, v) {
    box(g, -13, -66, 26, 66, '#10151D', .48, 1.1);
    sk(g, .07, .6); ln(g, -8, -64, -8, -2); ln(g, -4, -64, -4, -2);
    sk(g, .3, .7); for (var i = 0; i < 4; i++) ln(g, -9, -60 + i * 2.4, 9, -60 + i * 2.4);
    box(g, -9, -46, 6, 4, '#1C232D', .5, .8); box(g, -7, -42, 2, 3, chalk(.45));
    box(g, 3, -46, 6, 4, '#1C232D', .5, .8); box(g, 5, -42, 2, 3, 'rgba(140,184,232,.6)');
    box(g, -10, -31, 20, 3, '#090C11', .38, .7);
    if (v.mood !== 'low') glowAt(g, v, 'amber', 9, -52, 3, 3, .9);
    if (v.mood === 'high') {
      box(g, 16, -17, 7, 17, '#1A2029', .5, .8); box(g, 17, -20, 5, 3, '#1A2029', .45, .7);
      g.save(); g.translate(25, -10); g.rotate(.1); box(g, 0, 0, 9, 7, chalk(.4)); g.restore();
    }
  };
  KIND.trunk = function (g, it, v) {
    var o = it.openE || 0, i;
    if (o > .01) {
      glowAt(g, v, 'amber', 0, -32, 40, 26, .7 * o);
      g.fillStyle = '#1B2230'; g.beginPath(); g.moveTo(-27, -26); g.lineTo(27, -26); g.lineTo(25, -26 - 22 * o); g.lineTo(-25, -26 - 22 * o); g.closePath(); g.fill();
      sk(g, .45, 1); g.stroke();
      g.fillStyle = chalk(.75 * o); g.beginPath(); g.moveTo(-12, -27); g.lineTo(-7, -27); g.lineTo(-9.5, -31); g.closePath(); g.fill();
      box(g, -2, -30, 10, 4, chalk(.5 * o)); box(g, 11, -31, 8, 5, chalk(.35 * o));
    }
    box(g, -27, -26, 54, 26, '#141A24', .55, 1.2);
    sk(g, .32, .8); ln(g, -27, -20, 27, -20); ln(g, -18, -26, -18, 0); ln(g, 18, -26, 18, 0);
    box(g, -4, -23, 8, 6, '#0A0D12', .6, .8);
    g.fillStyle = chalk(.5); for (i = -1; i <= 1; i += 2) { g.fillRect(i * 24 - .7, -16, 1.4, 1.4); g.fillRect(i * 24 - .7, -6, 1.4, 1.4); }
    g.save(); g.translate(-12, -14); g.rotate(-.12); box(g, 0, 0, 9, 6, chalk(.2), .3, .5); g.restore();
    g.save(); g.translate(6, -12); g.rotate(.09); box(g, 0, 0, 7, 5, chalk(.14), .25, .5); g.restore();
  };
  KIND.vending = function (g, it, v) {
    var low = v.mood === 'low', fl = low && !v.reduced ? .72 + .28 * Math.sin(v.t * TAU * 1.8) : 1, r, c;
    box(g, -21, -96, 42, 96, '#0F141C', .5, 1.2);
    box(g, -17, -90, 26, 60, 'rgba(190,212,240,' + (.07 * fl) + ')', .35, .8);
    glowAt(g, v, 'cool', -4, -62, 20, 32, .32 * fl);
    for (r = 0; r < 5; r++) {
      sk(g, .18, .6); ln(g, -16, -78 + r * 11, 8, -78 + r * 11);
      for (c = 0; c < 3; c++) box(g, -15 + c * 8, -86 + r * 11, 5.5, 7, chalk(.1 + ((r * 3 + c) % 4) * .05));
    }
    g.fillStyle = chalk(.45); for (r = 0; r < 4; r++) for (c = 0; c < 2; c++) g.fillRect(12 + c * 3.4, -82 + r * 4, 1.6, 1.6);
    box(g, 12, -62, 5, 8, '#06080B', .4, .6); box(g, -17, -24, 26, 10, '#06080B', .35, .8);
    if (v.mood === 'high') { g.save(); g.translate(10, -44); g.rotate(-.1); box(g, 0, 0, 9, 7, 'rgba(255,217,160,.5)'); g.restore(); }
    if (low) {
      g.save(); g.translate(-4, -64); g.rotate(-.08); box(g, -12, -8, 24, 16, chalk(.72));
      g.strokeStyle = 'rgba(11,15,22,.85)'; g.lineWidth = 1.1; ln(g, -9, -3, 8, -3); ln(g, -9, 1, 5, 1); ln(g, -9, 5, 9, 5);
      box(g, -14, -10, 6, 3, chalk(.35)); box(g, 8, -10, 6, 3, chalk(.35)); g.restore();
    }
  };
  KIND.whiteboard = function (g, it, v) {
    var N = [[-46, -111], [-22, -124], [-22, -98], [2, -130], [2, -118], [2, -104], [2, -92]], E = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]], i;
    g.save(); g.translate(0, 8);
    box(g, -56, -138, 112, 62, 'rgba(217,212,199,.12)', .55, 1.3);
    sk(g, .06, 7); ln(g, -40, -80, -10, -136);
    sk(g, .55, .9); for (i = 0; i < E.length; i++) { var a = N[E[i][0]], b = N[E[i][1]]; ln(g, a[0] + 12, a[1] + 3, b[0], b[1] + 3); }
    for (i = 0; i < N.length; i++) box(g, N[i][0], N[i][1], 12, 6, 'rgba(217,212,199,.08)', .75, .9);
    sk(g, .4, .8); for (i = 0; i < 4; i++) ln(g, 22, -126 + i * 9, 40 + (i % 2) * 8, -126 + i * 9);
    box(g, -42, -76, 84, 3, '#0A0D12', .5, .8);
    box(g, -30, -78.5, 9, 2.5, chalk(.5)); box(g, -18, -78.5, 9, 2.5, 'rgba(255,217,160,.55)');
    g.restore();
  };
  KIND.table = function (g, it, v) {
    var t = v.t, red = v.reduced, i, p, cols = ['#3A4150', '#2E3542', '#4A4438', '#353B47'];
    for (i = 0; i < 4; i++) {
      p = pose('sit'); p.tilt = .08 + (red ? 0 : .07 * Math.sin(t * .9 + i * 1.9)); p.lean = -.03 + (red ? 0 : .015 * Math.sin(t * 1.5 + i));
      if (i === 2 && !red) {
        var ph = (t % 8) / 8;
        if (ph < .16) { var y2 = Math.sin(ph / .16 * Math.PI); p.af = lerp(.55, 2.9, y2); p.ab = lerp(.38, 2.7, y2); p.ef = lerp(.8, .3, y2); p.eb = lerp(.9, .3, y2); p.tilt = lerp(p.tilt, -.35, y2); }
      }
      figure(g, -45 + i * 30, -1, p, { face: i % 2 ? -1 : 1, body: cols[i], rim: .28, sc: .94 });
    }
    box(g, -64, -37, 128, 4, '#171D27', .55, 1);
    sk(g, .4, 1.4); ln(g, -58, -33, -58, 0); ln(g, 58, -33, 58, 0); sk(g, .2, 1.2); ln(g, -40, -33, -40, -2); ln(g, 40, -33, 40, -2);
    for (i = 0; i < 3; i++) { var lx = -36 + i * 30; box(g, lx, -47, 11, 9, 'rgba(206,224,246,.3)', .3, .6); glowAt(g, v, 'cool', lx + 5.5, -43, 12, 9, .4); }
    sk(g, .45, .8); ln(g, 18, -38, 28, -38.5); ln(g, -12, -38, -4, -38);
    chair(g, -80, 1); chair(g, 80, -1);
    p = pose('sit'); p.tilt = .1 + (red ? 0 : .05 * Math.sin(t * 1.1));
    figure(g, -80, 0, p, { face: 1, body: '#3D4452', rim: .32 });
    p = pose('sit'); p.tilt = .05 + (red ? 0 : .05 * Math.sin(t * .8 + 2)); p.af = .9; p.ef = 1.2;
    figure(g, 80, 0, p, { face: -1, body: '#433E35', rim: .32 });
  };
  KIND.pile = function (g, it, v) {
    var S = [[-34, -5, 24, 5], [-33, -10, 22, 5], [-35, -14, 24, 4], [-32, -19, 21, 5], [-34, -23, 23, 4], [-31, -27, 19, 4], [-10, -6, 18, 6], [-9, -11, 16, 5]];
    g.save(); g.translate(18, 0); doorway(g, PLAIN, v, 46, 104, null); g.restore();
    for (var i = 0; i < S.length; i++) box(g, S[i][0], S[i][1], S[i][2], S[i][3], i % 3 ? '#1A202A' : chalk(.22), .45, .7);
    g.save(); g.translate(-48, -1.5); g.rotate(-.05); box(g, 0, 0, 10, 1.5, chalk(.45)); g.restore();
    g.save(); g.translate(-4, -1.2); g.rotate(.08); box(g, 0, 0, 11, 1.2, chalk(.4)); g.restore();
    rr(g, 32, -20, 13, 20, 4); g.fillStyle = '#121822'; g.fill(); sk(g, .38, 1); g.stroke(); ln(g, 34, -12, 43, -12);
  };
  KIND.window = function (g, it, v) {
    var x = -34, y = -132, w = 68, h = 58, i;
    if (v.day) {
      var gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#DCE7F3'); gr.addColorStop(1, '#AFC2D6');
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      g.fillStyle = '#4A5A4E'; g.beginPath(); g.ellipse(x + 44, y + 28, 30, 18, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(x + 18, y + 34, 20, 12, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(40,50,44,.9)'; g.lineWidth = 1; for (i = 0; i < 7; i++) ln(g, x + 12 + i * 7, y + 40, x + 13 + i * 7, y + h);
      g.fillStyle = '#3A463E'; g.fillRect(x + 40, y + 36, 6, h - 36);
    } else {
      g.fillStyle = '#05090F'; g.fillRect(x, y, w, h);
      g.fillStyle = '#0A0F17'; g.fillRect(x, y + h * .55, w, h * .45);
      g.fillStyle = chalk(.6); g.beginPath(); g.arc(x + 50, y + 13, 3.6, 0, TAU); g.fill();
      glowAt(g, v, 'cool', x + 50, y + 13, 12, 12, .35);
      sk(g, .1, 1); g.beginPath();
      for (i = 0; i < 6; i++) { var lx = x + 4 + ((i * 13 + (v.reduced ? 0 : v.t * 3)) % (w - 12)); g.moveTo(lx, y + h * .62 + i * 3.6); g.lineTo(lx + 7, y + h * .62 + i * 3.6); }
      g.stroke();
      sk(g, .3, 1); ln(g, x + 47, y + h * .62, x + 53, y + h * .62); ln(g, x + 48, y + h * .72, x + 52, y + h * .72);
      g.fillStyle = '#020407'; for (i = 0; i < 5; i++) { g.beginPath(); g.ellipse(x + 6 + i * 15, y + h * .55, 9, 4, 0, Math.PI, TAU); g.fill(); }
    }
    sk(g, v.day ? .3 : .38, 1.1); for (i = 1; i < 8; i++) ln(g, x + i * 8.5, y, x + i * 8.5, y + h);
    ln(g, x, y + h / 2, x + w, y + h / 2);
    sk(g, .55, 1.6); g.strokeRect(x, y, w, h);
    box(g, x - 4, y + h, w + 8, 3, '#0B0E14', .5, 1);
    if (v.day) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(228,238,252,.05)';
      g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w, y + h); g.lineTo(x + w + 36, 0); g.lineTo(x + 36, 0); g.closePath(); g.fill(); g.restore();
    }
  };
  KIND.lab = function (g, it, v) {
    signPlate(g, 'COMPUTER LAB', -121);
    doorway(g, it, v, 52, 106, labIn);
    if ((it.openE || 0) < .25) {
      box(g, -18, -90, 16, 24, '#0A1322', .45, 1);
      g.fillStyle = 'rgba(206,224,246,.55)'; g.fillRect(-15, -84, 5, 4); g.fillRect(-9, -80, 5, 4); glowAt(g, v, 'cool', -10, -80, 10, 10, .5);
    }
    glowAt(g, v, 'cool', 0, -1, 26, 3, .7 * v.M.item);
  };
  KIND.backdoor = function (g, it, v) {
    var w = 50, h = 104, o = it.openE || 0, pw = w * (1 - .8 * o);
    doorway(g, it, v, w, h, outside);
    if (pw > 14) { sk(g, .55, 1.6); ln(g, -w / 2 + 4, -50, -w / 2 + pw - 4, -50); box(g, -w / 2 + 7, -92, Math.min(14, pw - 12), 18, '#0A1322', .4, .8); }
    glowAt(g, v, 'cool', -w / 2 + pw + 2, -50, 4, 46, .25 + o * .3);
  };
  KIND.glassdoor = function (g, it, v) {
    var w = 60, h = 106, t = v.t, i, p = pose('sit');
    g.fillStyle = v.day ? '#28313D' : '#121924'; g.fillRect(-w / 2, -h, w, h);
    glowAt(g, v, v.day ? 'day' : 'white', 4, -74, 40, 40, .4);
    p.tilt = .12 + (v.reduced ? 0 : .04 * Math.sin(t * .7)); p.af = .9; p.ef = 1.1;
    figure(g, 16, -2, p, { face: -1, body: '#3E4757', rim: .3, sc: .92 });
    box(g, -14, -40, 30, 4, '#0B0F15', .5, 1); sk(g, .35, 1.2); ln(g, -11, -36, -11, -2); ln(g, 13, -36, 13, -2);
    box(g, -8, -47, 5, 7, chalk(.55));
    if (!v.reduced) {
      sk(g, .3, .8);
      for (i = 0; i < 2; i++) {
        var ph = (t * .5 + i * .5) % 1; g.globalAlpha = Math.sin(ph * Math.PI);
        g.beginPath(); g.moveTo(-6 + i * 2, -48 - ph * 10); g.quadraticCurveTo(-3 + i * 2, -52 - ph * 10, -6 + i * 2, -56 - ph * 10); g.stroke();
      }
      g.globalAlpha = 1;
    }
    for (i = 0; i < 4; i++) box(g, 0, -42.5 - i * 1.6, 10, 1.4, chalk(.45 + i * .08));
    if (v.hook) v.hook(g, it);
    g.fillStyle = 'rgba(170,196,226,.07)'; g.fillRect(-w / 2, -h, w, h);
    sk(g, .14, 2.4); ln(g, -w / 2 + 6, -40, -w / 2 + 26, -96); sk(g, .08, 5); ln(g, -w / 2 + 18, -30, -w / 2 + 40, -90);
    sk(g, .6, 1.4); ln(g, -w / 2 + 6, -64, -w / 2 + 6, -46);
    sk(g, .5, 1.6); g.strokeRect(-w / 2 - 2.5, -h - 2.5, w + 5, h + 2.5);
    signPlate(g, 'MOCK ROOM', -h - 15);
  };
  KIND.chairs = function (g, it, v) {
    for (var i = 0; i < 5; i++) {
      var x = -62 + i * 31; chair(g, x, 1);
      if (i < 4) {
        var p = pose('sit'), m = v.reduced ? 0 : Math.sin(v.t * 6 + i * 2.1) * Math.max(0, Math.sin(v.t * .8 + i));
        p.tilt = .1 + .05 * m; p.lean = -.03 + (v.reduced ? 0 : .015 * Math.sin(v.t * 1.2 + i));
        figure(g, x, 0, p, { face: 1, body: '#C3BEB2', bodyFar: '#8F8B82', limb: '#141923', rim: .26, tie: 1, paper: 1 });
      }
    }
  };
  KIND.sheet = function (g, it, v) {
    g.save(); g.translate(0, -104); g.rotate(-.025);
    box(g, -16, -24, 32, 46, 'rgba(217,212,199,.2)', .5, .9);
    box(g, -12, -20, 24, 4, chalk(.5));
    for (var i = 0; i < 11; i++) {
      var y = -12 + i * 3.1; sk(g, .2, .5); ln(g, -13, y, 13, y);
      if (i < 3) { sk(g, .65, .8); ln(g, -11, y - 1.2, -2 + (i * 5) % 9, y - 1.4); }
    }
    box(g, -18, -26, 6, 3, chalk(.35)); box(g, 12, -26, 6, 3, chalk(.35));
    g.restore();
    sk(g, .3, .7); ln(g, 15, -84, 19, -54); box(g, 17.5, -55, 3, 10, chalk(.55));
  };
  KIND.person = function (g, it, v) {
    var p = pose('knees'), red = v.reduced, cyc = red ? 0 : (v.t % 9) / 9;
    if (!red) p.lean += .02 * Math.sin(v.t * 1.3);
    if (cyc > .8) { var q = Math.sin((cyc - .8) / .2 * Math.PI); p.tilt = lerp(.45, -.12, q); p.lean = lerp(p.lean, .18, q); }
    g.globalAlpha = .5; g.drawImage(v.sp.shadow, -30, -3, 50, 7); g.globalAlpha = 1;
    figure(g, -8, -1, p, { face: 1, body: '#2B313C', rim: .45 });
    box(g, 14, -2.6, 9, 2.4, '#0A0D12', .45, .6);
    glowAt(g, v, 'cool', 18.5, -.4, 8, 1.8, .55);
  };

  /* ------------------------------------------------------------------ going in: shared by the phone and the replay */
  function spec(it) { return ENTER[it.kind] || { inside: 1 }; }
  function approachX(it) { var e = spec(it); return e.path === 'down' ? it.x - 30 : e.path === 'up' ? it.x - 20 : it.x + (e.dx || 0); }
  // where to stand to look at a place: beside floor-level things, in front of everything else
  function standX(it) { return it.type === 'clue' ? it.x + ((ENTER[it.kind] || {}).dx || 0) : approachX(it); }
  // where someone is at progress k (0 = in the lane at fromX, 1 = all the way in)
  function enterGeom(it, k, fromX) {
    var e = spec(it), r = { x: fromX, y: LANE, sc: 1, a: 1, via: null, pose: null, face: 0, dim: false, walk: 0 }, q;
    if (e.path === 'down') {
      if (k <= .3) { q = k / .3; r.x = lerp(fromX, it.x - 14, q); r.y = lerp(LANE, 6, q); }
      else { q = (k - .3) / .7; r.x = lerp(it.x - 14, it.x + 30, q); r.y = 6 + 60 * q; r.a = lerp(1, .3, q); r.via = 'floor'; }
      r.walk = k < 1 ? .85 : 0; r.face = 1;
    } else if (e.path === 'up') {
      if (k <= .2) { q = k / .2; r.y = lerp(LANE, 0, q); }
      else { q = (k - .2) / .8; r.x = lerp(it.x - 20, it.x + 16, q); r.y = lerp(0, -88, q); r.sc = lerp(1, .86, q); r.a = lerp(1, .3, q); r.via = 'wall'; }
      r.walk = k < 1 ? .85 : 0; r.face = 1;
    } else if (e.inside) {
      r.x = lerp(fromX, it.x, k); r.y = lerp(LANE, 1, k); r.sc = lerp(1, .93, k); r.dim = k > .5;
      r.via = k > .55 ? 'wall' : null; r.walk = Math.sin(k * Math.PI) * .8;
    } else {
      r.x = lerp(fromX, it.x + (e.dx || 0), k); r.y = lerp(LANE, e.y == null ? LANE : e.y, k);
      r.pose = e.pose || 'stand'; r.face = e.face || 0;
    }
    return r;
  }
  var STAND = pose('stand');
  function avatarStyle(color, g, extra) {
    var c = color || '#BFB8A8', o = { face: g.face, body: g.dim ? shade(c, .72) : c, bodyFar: shade(c, g.dim ? .45 : .62), hood: true, bag: true, rim: g.dim ? .56 : .5, sc: g.sc, alpha: g.a };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }

  /* ------------------------------------------------------------------ position in layout units.
     u = k exactly at the centre of layout item k (0-based, exit included), linear between items and beyond
     the ends, so a door on the phone and the same door on the projector share one number whatever the spacing. */
  function uOfX(scene, x) { return (x - scene.items[0].x) / scene.gap; }
  function xOfU(scene, u) { return scene.items[0].x + u * scene.gap; }

  /* ------------------------------------------------------------------ a speech bubble with one glyph, popping in */
  var EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",' + SANS, EMOTE_MS = 1600;
  // t: ms since the emote began; the tail points at (x, y) in world units. Returns false once it is over.
  function bubble(g, x, y, glyph, t, sc) {
    if (!(t >= 0) || t > EMOTE_MS) return false;
    var p = backOut(Math.min(1, t / 220)), out = t > EMOTE_MS - 320 ? (t - EMOTE_MS + 320) / 320 : 0, s = (sc || 1) * (.35 + .65 * p);
    g.save(); g.translate(x, y - out * 8); g.scale(s, s); g.globalAlpha = 1 - out;
    g.font = '22px ' + EMOJI; g.textAlign = 'center'; g.textBaseline = 'middle';
    var w = Math.max(34, textW(g, glyph) + 16);
    rr(g, -w / 2, -34, w, 29, 10); g.fillStyle = '#F2EEE6'; g.fill();
    g.beginPath(); g.moveTo(-6, -6); g.lineTo(0, 1); g.lineTo(6, -6); g.closePath(); g.fill();
    g.fillStyle = '#0B0F16'; g.fillText(glyph, 0, -19);
    g.restore();
    return true;
  }
  function glyphOf(x) { return String(x == null ? '' : x).slice(0, 8); }

  /* ------------------------------------------------------------------ DOM */
  var CSS = [
    '.dzw{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:260px;overflow:hidden;background:#07090D;color:#ECEEF1;font-family:' + SANS + ';-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;text-align:left}',
    '.dzw *{box-sizing:border-box}',
    '.dzw-stage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden}',
    '.dzw-cv{position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:none;outline:none}',
    '.dzw-chip{position:absolute;top:10px;max-width:calc(100% - 128px);padding:7px 10px;font:600 14px/1.15 ' + MONO + ';letter-spacing:.03em;color:#D9D4C7;background:rgba(7,9,13,.82);border:1px solid rgba(217,212,199,.18);border-radius:4px;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.dzw-place{left:10px;text-transform:uppercase}',
    '.dzw-voted{right:10px;max-width:110px}',
    '.dzw-voted b{font-weight:800;color:#FFF4EA;margin-left:2px}',
    '.dzw-panel{position:absolute;left:10px;right:10px;bottom:10px;max-width:560px;margin:0 auto;padding:11px 14px 12px;background:rgba(7,9,13,.9);border:1px solid rgba(217,212,199,.16);border-radius:6px;pointer-events:none}',
    '.dzw-panel.dzw-in{animation:dzwIn .2s ease-out}',
    '@keyframes dzwIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    '.dzw-head{display:flex;align-items:baseline;gap:10px;font:700 17px/1.25 ' + SANS + ';color:#F3EEE4}',
    '.dzw-tag{flex:none;font:800 15px/1 ' + MONO + ';color:#D9D4C7;padding:4px 6px 3px;border:1px solid rgba(217,212,199,.38);border-radius:3px;position:relative;top:-1px}',
    '.dzw-vis{margin-top:5px;font:500 14px/1.35 ' + MONO + ';color:rgba(236,238,241,.72)}',
    '.dzw-cap{margin-top:6px;font:italic 400 15px/1.42 ' + SERIF + ';color:rgba(236,238,241,.84)}',
    '.dzw-clue .dzw-cap{margin-top:0;font-size:16px}',
    '.dzw-hint{margin-top:8px;font:600 14px/1.3 ' + MONO + ';color:#FFD9A0;letter-spacing:.02em}',
    '.dzw-hint.dzw-wait{color:rgba(236,238,241,.62)}',
    '.dzw-hint.dzw-here{color:#F3EEE4}',
    '.dzw-hint.dzw-flash{animation:dzwFlash .7s ease}',
    '@keyframes dzwFlash{0%,100%{opacity:1;transform:none}20%{opacity:.35;transform:translateX(-4px)}45%{opacity:1;transform:translateX(4px)}70%{transform:translateX(-2px)}}',
    '.dzw-ctrl{flex:none;display:flex;gap:8px;padding:8px 10px;padding-bottom:max(8px,env(safe-area-inset-bottom));background:#07090D;border-top:1px solid rgba(255,255,255,.08)}',
    '.dzw-btn{flex:1 1 0;min-width:48px;min-height:52px;display:flex;align-items:center;justify-content:center;gap:6px;margin:0;padding:0 10px;font:700 15px/1 ' + MONO + ';letter-spacing:.08em;color:#D9D4C7;background:#0E121A;border:1px solid rgba(217,212,199,.22);border-radius:6px;cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-appearance:none;appearance:none}',
    '.dzw-btn:active,.dzw-btn.dzw-on{background:#171C26;border-color:rgba(217,212,199,.45)}',
    '.dzw-btn:focus-visible{outline:2px solid #D9D4C7;outline-offset:2px}',
    '.dzw-go{flex:1.8 1 0}',
    '.dzw-go.dzw-ready{color:#0B0F16;background:#FFD9A0;border-color:#FFD9A0}',
    '.dzw-go.dzw-dim{opacity:.5}',
    '.dzw-btn[disabled]{opacity:.32;cursor:default}',
    '.dzw-btn svg{width:22px;height:22px;display:block}',
    '.dzw-veil{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(3,4,7,.76);opacity:0;visibility:hidden;transition:opacity .2s ease,visibility 0s linear .2s}',
    '.dzw-veil.dzw-show{opacity:1;visibility:visible;transition:opacity .2s ease}',
    '.dzw-card{width:100%;max-width:340px;padding:18px 18px 16px;background:#0B0F16;border:1px solid rgba(217,212,199,.24);border-radius:8px}',
    '.dzw-card p{margin:0 0 16px;font:400 17px/1.45 ' + SERIF + ';color:#ECEEF1}',
    '.dzw-row{display:flex;gap:10px}',
    '.dzw-out{color:#0B0F16;background:#D9D4C7;border-color:#D9D4C7}',
    '.dzw-lockmsg{display:flex;flex-direction:column;align-items:center;gap:12px;max-width:300px;font:600 16px/1.45 ' + MONO + ';color:#ECEEF1;text-align:center;letter-spacing:.02em}',
    '.dzw-lockmsg svg{width:30px;height:30px;color:#D9D4C7}',
    '.dzw-cap{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}',
    '.dzw-compact .dzw-panel{left:8px;right:8px;bottom:8px;padding:8px 12px 9px}',
    '.dzw-compact .dzw-head{font-size:16px;line-height:1.22}',
    '.dzw-compact .dzw-tag{font-size:14px}',
    '.dzw-compact .dzw-vis{margin-top:3px}',
    '.dzw-compact .dzw-cap{margin-top:4px;font-size:14px;line-height:1.38;-webkit-line-clamp:3}',
    '.dzw-compact .dzw-clue .dzw-cap{font-size:15px;-webkit-line-clamp:4}',
    '.dzw-tiny .dzw-place{display:none}',
    '.dzw-tiny .dzw-cap{-webkit-line-clamp:2}',
    '.dzw-tiny .dzw-clue .dzw-cap{-webkit-line-clamp:3}',
    '.dzw-compact .dzw-hint{margin-top:5px}',
    '.dzw-compact .dzw-go-hint{display:none}',
    '.dzw-compact .dzw-btn{min-height:48px}',
    '.dzw-compact .dzw-ctrl{padding-top:6px;padding-bottom:max(6px,env(safe-area-inset-bottom))}',
    '@media (prefers-reduced-motion:reduce){.dzw-panel.dzw-in,.dzw-hint.dzw-flash{animation:none}.dzw-veil{transition:none}}'
  ].join('\n');
  var ICON_L = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_R = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  function injectCSS() {
    if (!doc || doc.getElementById('dzw-style')) return;
    var s = el('style'); s.id = 'dzw-style'; s.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(s);
  }
  function measure(stageEl) {
    var lw = stageEl.clientWidth, lh = stageEl.clientHeight, r = stageEl.getBoundingClientRect();
    return { w: lw, h: lh, sf: lw ? r.width / lw : 1, r: r };
  }
  function vibrate(ms) {
    try {
      var n = root.navigator;
      if (!n || !n.vibrate) return;
      if (n.userActivation && !n.userActivation.hasBeenActive) return;
      n.vibrate(ms);
    } catch (e) { /* not supported */ }
  }
  function call(fn, arg) { if (typeof fn !== 'function') return; try { fn(arg); } catch (e) { if (root.console) root.console.error(e); } }

  /* ------------------------------------------------------------------ the phone: walk, look, go in */
  function mount(container, opts) {
    if (!container || !doc) return null;
    injectCSS();
    var o = opts || {}, C = root.DZContent || {}, WT = C.walk || {};
    var lines = {
      leaveConfirm: WT.leaveConfirm || 'Leave the process?', lockedLine: WT.lockedLine || 'Votes locked.',
      waitLine: WT.waitLine || 'The doors open when voting starts.', enterHint: WT.enterHint || 'Tap or press W to go in'
    };
    var scene = buildScene(o, 196, 132), items = scene.items, byId = {};
    items.forEach(function (it) { byId[it.id] = it; });
    var friend = o.friendName ? String(o.friendName).replace(/^Team\s+/i, '') : '';
    var st = { open: !!o.open, locked: !!o.locked, current: o.current || null, mood: MOOD[o.mood] ? o.mood : 'mid', reduced: !!o.reducedMotion };

    var wrap = el('div', 'dzw', container), stage = el('div', 'dzw-stage', wrap), cv = el('canvas', 'dzw-cv', stage);
    cv.setAttribute('aria-hidden', 'true');
    el('div', 'dzw-chip dzw-place', stage, scene.place);
    var chipVote = el('div', 'dzw-chip dzw-voted', stage);
    var panel = el('div', 'dzw-panel', stage); panel.setAttribute('aria-live', 'polite');
    var veil = el('div', 'dzw-veil', stage), card = el('div', 'dzw-card', veil);
    card.setAttribute('role', 'dialog'); el('p', '', card, lines.leaveConfirm);
    var row = el('div', 'dzw-row', card), bOut = el('button', 'dzw-btn dzw-out', row, 'Walk out'), bStay = el('button', 'dzw-btn', row, 'Stay');
    var lockV = el('div', 'dzw-veil', stage), lockBox = el('div', 'dzw-lockmsg', lockV);
    lockBox.innerHTML = ICON_LOCK; el('div', '', lockBox, lines.lockedLine);
    var ctrl = el('div', 'dzw-ctrl', wrap), bL = el('button', 'dzw-btn', ctrl), bGo = el('button', 'dzw-btn dzw-go', ctrl, 'GO IN'), bR = el('button', 'dzw-btn', ctrl);
    bL.innerHTML = ICON_L; bR.innerHTML = ICON_R;
    bL.setAttribute('aria-label', 'Walk left'); bR.setAttribute('aria-label', 'Walk right');
    [bL, bGo, bR, bOut, bStay].forEach(function (b) { b.type = 'button'; });

    var view = new View(cv, scene, { mood: st.mood, reducedMotion: st.reduced });
    var P = { x: items[scene.spawn].x + 40, vx: 0, face: 1, ph: 0, amp: 0, mode: 'free', k: 0, item: null, fromX: 0, dur: ENTER_MS };
    var target = null, enterOnArrive = null, tapItem = null, keys = { l: false, r: false }, hold = 0, ptr = null, holdTimer = 0;
    var runFor = null, runV = 0; // a tapped target is reached in about 1.4 s whatever the distance (the character runs)
    var near = null, panelKey = '', confirmOpen = false, raf = 0, alive = true, lastSim = 0, lastDraw = 0, moving = true;
    var stats = { costs: [], frames: [] }, walkP = {}, mixP = {}, ro = null, roPending = 0;
    var mv = { last: null, at: 0, timer: 0 }, emo = null, headX = 0, headY = 0;

    if (st.current && byId[st.current]) {   // restore after a refresh: already inside the place you voted for
      var cur = byId[st.current];
      P.item = cur; P.mode = 'inside'; P.k = 1; P.fromX = approachX(cur); P.x = P.fromX;
      cur.open = cur.openE = 1;
    }
    view.cam = P.x;

    function nearestTo(x) {
      var best = null, bd = 1e9;
      for (var i = 0; i < items.length; i++) { var d = Math.abs(items[i].x - x); if (d < bd) { bd = d; best = items[i]; } }
      return best;
    }
    function publicItem(it) {
      return it && { type: it.type, id: it.id, kind: it.kind, optionId: it.type === 'option' ? it.id : it.type === 'exit' ? 'leave' : null,
        letter: it.option ? it.option.letter : null, label: it.option ? it.option.label : it.type === 'exit' ? scene.leave.label : null,
        caption: captionOf(it, st.mood, friend) };
    }
    function flashWait() {
      panelKey = ''; panelUpdate(false);
      var h = panel.querySelector('.dzw-hint');
      if (h) { h.classList.remove('dzw-flash'); void h.offsetWidth; h.classList.add('dzw-flash'); }
    }
    function panelUpdate(swap) {
      var it = near; if (!it) return;
      var inside = P.mode === 'inside' && P.item === it;
      var key = [it.id, st.open, st.locked, st.current, st.mood, inside, P.mode === 'inside'].join('|');
      if (key !== panelKey) {
        panelKey = key; panel.textContent = '';
        panel.className = 'dzw-panel' + (it.type === 'clue' ? ' dzw-clue' : '');
        var cap = captionOf(it, st.mood, friend);
        if (it.type === 'clue') el('div', 'dzw-cap', panel, cap);
        else {
          var head = el('div', 'dzw-head', panel), op = it.option;
          if (op) el('span', 'dzw-tag', head, (op.letter || '?') + ' ' + suitSym(op.suit));
          el('span', 'dzw-label', head, op ? op.label : (scene.leave.label || 'Leave the process'));
          var vis = op ? op.visible : scene.leave.visible;
          if (vis) el('div', 'dzw-vis', panel, vis);
          if (cap) el('div', 'dzw-cap', panel, cap);
          var here = st.current === it.id;
          var hint = st.locked ? '' : !st.open ? lines.waitLine : here ? (it.type === 'exit' ? 'You walked out' : 'Your vote is here') : lines.enterHint;
          if (hint) el('div', 'dzw-hint' + (!st.open ? ' dzw-wait' : here ? ' dzw-here' : ' dzw-go-hint'), panel, hint);
        }
        if (swap && !st.reduced) { panel.classList.remove('dzw-in'); void panel.offsetWidth; panel.classList.add('dzw-in'); }
      }
      var enterable = it.type !== 'clue';
      bGo.textContent = P.mode === 'inside' ? 'STEP OUT' : 'GO IN';
      bGo.classList.toggle('dzw-ready', P.mode !== 'inside' && enterable && st.open && !st.locked && st.current !== it.id);
      bGo.classList.toggle('dzw-dim', P.mode !== 'inside' && !(enterable && st.open));
    }
    function refreshHud() {
      var c = st.current, it = c && byId[c];
      chipVote.textContent = '';
      if (c) {
        el('span', '', chipVote, 'Voted: ');
        el('b', '', chipVote, c === 'leave' ? 'Leave' : it && it.option ? (it.option.letter || '?') : String(c));
        chipVote.style.display = '';
      } else chipVote.style.display = 'none';
      lockV.classList.toggle('dzw-show', st.locked);
      bL.disabled = bR.disabled = bGo.disabled = st.locked;
      panelKey = ''; panelUpdate(false);
    }

    function startEnter(it) {
      P.mode = 'entering'; P.item = it; P.k = 0; P.fromX = P.x; P.dur = it.type === 'exit' ? LEAVE_MS : ENTER_MS;
      target = null; enterOnArrive = null; moving = true; kick();
    }
    function tryEnter(it) {
      if (!it || st.locked || confirmOpen || it.type === 'clue') return false;
      if (!st.open) { flashWait(); return false; }
      if (P.mode === 'inside') { if (P.item === it) return true; stepOut(); target = approachX(it); enterOnArrive = it; kick(); return true; }
      if (P.mode !== 'free') return false;
      var ax = approachX(it);
      if (Math.abs(P.x - ax) > 3) { target = ax; enterOnArrive = it; tapItem = it; kick(); return true; }
      if (it.type === 'exit') { openConfirm(); return true; }
      startEnter(it); return true;
    }
    function arrive() {
      var it = P.item; P.mode = 'inside'; P.k = 1;
      var id = it.type === 'exit' ? 'leave' : it.type === 'option' ? it.id : null;
      if (id && st.current !== id) { st.current = id; vibrate(25); refreshHud(); call(o.onChoose, id); }
      else refreshHud();
    }
    function stepOut() {
      if (P.mode !== 'inside' || st.locked) return;
      P.mode = 'exiting'; P.k = 0; moving = true; panelKey = ''; kick();
    }
    function openConfirm() {
      confirmOpen = true; keys.l = keys.r = false; hold = 0; target = null; enterOnArrive = null;
      veil.classList.add('dzw-show');
      setTimeout(function () { try { bStay.focus({ preventScroll: true }); } catch (e) { bStay.focus(); } }, 30);
      kick();
    }
    function closeConfirm(go) {
      confirmOpen = false; veil.classList.remove('dzw-show');
      if (doc.activeElement && veil.contains(doc.activeElement)) doc.activeElement.blur();
      if (go && st.open && !st.locked && byId.leave) startEnter(byId.leave);
      kick();
    }
    bOut.addEventListener('click', function () { closeConfirm(true); });
    bStay.addEventListener('click', function () { closeConfirm(false); });

    function step(dt) {
      var dir = 0, i, it;
      if (!st.locked && !confirmOpen) dir = (keys.r || hold > 0 ? 1 : 0) - (keys.l || hold < 0 ? 1 : 0);
      if (dir && P.mode === 'inside') stepOut();
      moving = !!dir || target != null;
      if (P.mode === 'entering' || P.mode === 'exiting') {
        moving = true;
        var dur = P.mode === 'entering' ? P.dur : P.item && P.item.type === 'exit' ? 600 : EXIT_MS;
        P.k += dt * 1000 / dur; P.ph += dt * 9;
        if (P.k >= 1) {
          if (P.mode === 'entering') arrive();
          else { P.mode = 'free'; P.x = P.fromX; P.item = null; P.vx = 0; P.k = 0; panelKey = ''; panelUpdate(false); }
        }
      } else if (P.mode === 'free') {
        var want = 0;
        if (dir) { want = dir * SPEED; target = null; enterOnArrive = null; }
        else if (target != null) {
          if (target !== runFor) { runFor = target; runV = clamp(Math.abs(target - P.x) / 1.4, SPEED * 1.12, SPEED * 5); }
          var dx = target - P.x;
          if (Math.abs(dx) < 1.5) {
            P.x = target; target = null; P.vx = 0;
            if (enterOnArrive) { var e2 = enterOnArrive; enterOnArrive = null; tryEnter(e2); }
          } else want = (dx > 0 ? 1 : -1) * Math.min(runV, Math.abs(dx) * 5 + 60);
        }
        P.vx = damp(P.vx, want, 12, dt);
        if (!want && Math.abs(P.vx) < 3) P.vx = 0;
        P.x = clamp(P.x + P.vx * dt, 26, scene.width - 26);
        if (Math.abs(P.vx) > 4) P.face = P.vx > 0 ? 1 : -1;
        P.amp = damp(P.amp, clamp(Math.abs(P.vx) / SPEED, 0, 1), 10, dt);
        P.ph += P.vx * dt * TAU / 46;
        if (P.vx || P.amp > .01) moving = true;
      }
      var camT = view.clampCam(P.x + (P.mode === 'free' ? P.face * 26 * P.amp : 0));
      if (Math.abs(view.cam - camT) > .3) { view.cam = damp(view.cam, camT, 5, dt); moving = true; } else view.cam = camT;
      var n = nearestTo(P.mode === 'free' ? P.x : P.item ? P.item.x : P.x);
      if (n !== near) { near = n; panelUpdate(true); call(o.onNear, publicItem(n)); }
      else if (P.mode === 'inside' || P.mode === 'free') panelUpdate(false);
      for (i = 0; i < items.length; i++) {
        it = items[i];
        var tg = AJAR[it.kind] || 0;
        if (P.item === it && P.mode !== 'free') tg = P.mode === 'exiting' ? .2 : 1;
        else if (st.current === it.id && spec(it).inside) tg = Math.max(tg, .22);
        if (Math.abs(it.open - tg) > .002) { it.open = damp(it.open, tg, 10, dt); moving = true; } else it.open = tg;
        it.openE = it.open;
      }
      reportMove();
    }

    /* where the player is, for the projector: at most every 250 ms while moving, at once on a change of mode,
       once more when movement stops, and never when nothing changed */
    function moveState() {
      return { u: Math.round(uOfX(scene, P.x) * 1000) / 1000, mode: P.mode === 'exiting' ? 'leaving' : P.mode,
        item: P.mode !== 'free' && P.item ? P.item.id : null, near: near ? near.id : null, face: P.face < 0 ? -1 : 1 };
    }
    function sameMove(a, b) { return !!a && !!b && a.u === b.u && a.mode === b.mode && a.item === b.item && a.near === b.near && a.face === b.face; }
    function sendMove(p) {
      mv.last = p; mv.at = now();
      if (mv.timer) { clearTimeout(mv.timer); mv.timer = 0; }
      call(o.onMove, p);
    }
    function reportMove() {
      if (typeof o.onMove !== 'function' || !alive) return;
      var p = moveState(), l = mv.last;
      if (sameMove(p, l)) return;
      if (!l || p.mode !== l.mode || p.item !== l.item) { sendMove(p); return; }
      var wait = 250 - (now() - mv.at);
      if (wait <= 0) { sendMove(p); return; }
      if (!mv.timer) mv.timer = setTimeout(function () {
        mv.timer = 0;
        if (!alive) return;
        var q = moveState();
        if (!sameMove(q, mv.last)) sendMove(q);
      }, Math.ceil(wait));
    }
    function emote(glyph) {
      if (!alive) return;
      emo = { g: glyphOf(glyph), t0: now() };
      if (!raf) drawOnce();
      kick();
    }
    function render(ts) {
      var figs = [], hook = null, hookItem = null, floorHook = null, floorItem = null, p, gm;
      if (P.mode === 'free' || !P.item) {
        gm = { x: P.x, y: LANE, sc: 1, a: 1, face: P.face, dim: false };
        p = walkPose(P.ph, P.amp, walkP);
      } else {
        var k = P.mode === 'entering' ? ease(P.k) : P.mode === 'exiting' ? 1 - ease(P.k) : 1;
        gm = enterGeom(P.item, k, P.fromX);
        if (!gm.face) gm.face = P.face;
        if (gm.pose) {
          p = blend(walkPose(P.ph, 0, walkP), POSE[gm.pose] || STAND, k, mixP);
          if (P.mode === 'inside' && !st.reduced) p.lean += .012 * Math.sin(ts / 700);
        } else p = walkPose(P.ph, gm.walk, walkP);
      }
      var fig = { x: gm.x, y: gm.y, p: p, o: avatarStyle(o.teamColor, gm) };
      headX = gm.x; headY = gm.y - 66 * (gm.sc || 1);
      if (gm.via) {
        var it = P.item, f = function (g) { figure(g, fig.x - it.x, fig.y, fig.p, fig.o); };
        if (gm.via === 'floor') { floorHook = f; floorItem = it; } else { hook = f; hookItem = it; }
      } else figs.push(fig);
      var c0 = now();
      view.draw(ts, { focus: near, current: st.current, figs: figs, hook: hook, hookItem: hookItem, floorHook: floorHook, floorItem: floorItem, edge: true });
      if (emo) { view.worldT(view.g); if (!bubble(view.g, headX, headY, emo.g, now() - emo.t0, 1)) emo = null; }
      var cost = now() - c0;
      stats.costs.push(cost); if (lastDraw) stats.frames.push(ts - lastDraw);
      if (stats.costs.length > 900) { stats.costs.splice(0, 300); stats.frames.splice(0, 300); }
      lastDraw = ts;
    }
    function frame(ts) {
      raf = 0;
      if (!alive || st.locked || doc.hidden) return;
      raf = root.requestAnimationFrame(frame);
      if (!view.w || ts === sizedTs) return;                    // the frame that sized the canvas does not also draw
      var busy = moving || keys.l || keys.r || hold || ptr || confirmOpen || !!emo;
      if (!busy && lastDraw && ts - lastDraw < 30) return;       // idle: about 30 fps
      var dt = lastSim ? Math.min(.05, (ts - lastSim) / 1000) : 1 / 60;
      lastSim = ts;
      step(dt); render(ts);
    }
    function kick() {
      if (!raf && alive && !st.locked && !doc.hidden) { lastSim = 0; raf = root.requestAnimationFrame(frame); }
    }
    function drawOnce() { if (alive && view.w) { step(0); render(now()); } }   // also used as a rAF callback

    // keyboard
    function keyName(e) {
      var k = e.key;
      if (k === 'a' || k === 'A' || k === 'ArrowLeft' || k === 'Left') return 'l';
      if (k === 'd' || k === 'D' || k === 'ArrowRight' || k === 'Right') return 'r';
      if (k === 'w' || k === 'W' || k === 'ArrowUp' || k === 'Up' || k === 'Enter' || k === ' ' || k === 'Spacebar') return 'in';
      if (k === 's' || k === 'S' || k === 'ArrowDown' || k === 'Down') return 'out';
      if (k === 'Escape' || k === 'Esc') return 'esc';
      return null;
    }
    function onKeyDown(e) {
      if (!alive || e.ctrlKey || e.metaKey || e.altKey) return;
      var tg = e.target, k = keyName(e);
      if (!k) return;
      if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || ''))) return;
      if (!wrap.isConnected || !wrap.getClientRects().length) return;
      if (confirmOpen) {
        if (k === 'esc' || k === 'out') { e.preventDefault(); closeConfirm(false); }
        else if (k === 'l' || k === 'r') { e.preventDefault(); (k === 'l' ? bOut : bStay).focus(); }
        else if (k === 'in' && tg !== bOut && tg !== bStay) e.preventDefault();
        return;
      }
      if (k === 'in' && tg === bGo && (e.key === 'Enter' || e.key === ' ')) return;   // the button handles it
      e.preventDefault();
      if (st.locked) return;
      if (k === 'l') keys.l = true;
      else if (k === 'r') keys.r = true;
      else if (k === 'in' && !e.repeat) { if (P.mode !== 'inside') tryEnter(near); }
      else if (k === 'out' && !e.repeat) stepOut();
      kick();
    }
    function onKeyUp(e) { var k = keyName(e); if (k === 'l') keys.l = false; else if (k === 'r') keys.r = false; }
    function onBlur() { keys.l = keys.r = false; hold = 0; }
    function onVis() { if (!doc.hidden) kick(); }
    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('keyup', onKeyUp);
    root.addEventListener('blur', onBlur);
    doc.addEventListener('visibilitychange', onVis);

    // touch and mouse on the corridor
    function local(e) { var m = measure(stage); return { x: (e.clientX - m.r.left) / (m.sf || 1), y: (e.clientY - m.r.top) / (m.sf || 1), w: m.w }; }
    function tap(px, py) {
      if (st.locked || confirmOpen) return;
      var wp = view.toWorld(px, py), hit = null, best = 1e9, i;
      for (i = 0; i < items.length; i++) {
        var it = items[i], dx = Math.abs(wp.x - it.x);
        if (dx < Math.max(KIND_W[it.kind] / 2, 46) && wp.y > -190 && wp.y < 80 && dx < best) { best = dx; hit = it; }
      }
      if (!hit) { if (P.mode === 'inside') stepOut(); target = clamp(wp.x, 26, scene.width - 26); enterOnArrive = null; tapItem = null; kick(); return; }
      if (P.mode === 'inside' && P.item === hit) return;
      var spot = standX(hit);
      if (P.mode === 'free' && target == null && near === hit && Math.abs(P.x - spot) < 40) { tryEnter(hit); return; }
      if (target != null && tapItem === hit) { if (hit.type !== 'clue') tryEnter(hit); return; }
      if (P.mode === 'inside') stepOut();
      target = spot; tapItem = hit; enterOnArrive = null; kick();
    }
    function onDown(e) {
      if (st.locked || confirmOpen) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      var q = local(e);
      ptr = { id: e.pointerId, x: q.x, y: q.y, t: now(), held: false, zone: q.x < q.w / 3 ? -1 : q.x > q.w * 2 / 3 ? 1 : 0 };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      clearTimeout(holdTimer);
      if (ptr.zone) holdTimer = setTimeout(function () {
        if (ptr && !st.locked) { ptr.held = true; hold = ptr.zone; target = null; enterOnArrive = null; if (P.mode === 'inside') stepOut(); kick(); }
      }, 180);
      kick();
    }
    function onUp(e) {
      if (!ptr || e.pointerId !== ptr.id) return;
      clearTimeout(holdTimer);
      var was = ptr, q = local(e); ptr = null;
      if (was.held) hold = 0;
      else if (e.type === 'pointerup' && Math.abs(q.x - was.x) < 20 && Math.abs(q.y - was.y) < 20 && now() - was.t < 650) tap(q.x, q.y);
      kick();
    }
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // the three buttons under the corridor
    function holdButton(b, d) {
      function up(e) { if (hold === d) hold = 0; b.classList.remove('dzw-on'); if (e && e.pointerId != null) { try { b.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ } } }
      b.addEventListener('pointerdown', function (e) {
        if (st.locked || confirmOpen) return;
        e.preventDefault(); hold = d; target = null; enterOnArrive = null; b.classList.add('dzw-on');
        try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        if (P.mode === 'inside') stepOut();
        kick();
      });
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
    holdButton(bL, -1); holdButton(bR, 1);
    bGo.addEventListener('click', function () {
      if (st.locked) return;
      if (P.mode === 'inside') stepOut(); else tryEnter(near);
      kick();
    });

    var sizedTs = -1;
    function doResize(ts) {
      roPending = 0;
      if (!alive) return;
      var m = measure(stage), first = !view.w;
      wrap.classList.toggle('dzw-compact', m.h > 0 && m.h < 460);
      wrap.classList.toggle('dzw-tiny', m.h > 0 && m.h < 330);    // small phones: shorter captions keep the feet visible
      if (!view.resize(m.w, m.h, m.sf)) return;
      view.cam = view.clampCam(view.cam);
      if (first) {
        // the first size and the first drawing go to two different frames, so neither frame runs long
        sizedTs = typeof ts === 'number' ? ts : -1;
        if (!raf) root.requestAnimationFrame(drawOnce);
      } else drawOnce();                                        // a resize clears the canvas: repaint at once
    }
    if (root.ResizeObserver) {
      ro = new root.ResizeObserver(function () { if (!roPending) roPending = root.requestAnimationFrame(doResize); });
      ro.observe(stage);
    } else root.addEventListener('resize', doResize);
    near = nearestTo(P.mode === 'free' ? P.x : P.item.x);
    refreshHud();
    // mount() itself measures and draws nothing; the canvas is sized on the next frame and drawn on the one after
    roPending = root.requestAnimationFrame(doResize);
    if (!st.locked) kick();
    setTimeout(function () { if (alive && typeof o.onMove === 'function' && !mv.last) sendMove(moveState()); }, 0);

    function destroy() {
      if (!alive) return;
      alive = false;
      if (raf) root.cancelAnimationFrame(raf);
      if (roPending) root.cancelAnimationFrame(roPending);
      raf = 0; clearTimeout(holdTimer); clearTimeout(mv.timer);
      root.removeEventListener('keydown', onKeyDown); root.removeEventListener('keyup', onKeyUp);
      root.removeEventListener('blur', onBlur); doc.removeEventListener('visibilitychange', onVis);
      if (ro) ro.disconnect(); else root.removeEventListener('resize', doResize);
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }

    return {
      update: function (u) {
        if (!alive || !u) return;
        if ('open' in u) st.open = !!u.open;
        if ('mood' in u && MOOD[u.mood] && u.mood !== st.mood) { st.mood = u.mood; view.setMood(u.mood); }
        if ('current' in u) st.current = u.current || null;
        if ('locked' in u && !!u.locked !== st.locked) {
          st.locked = !!u.locked;
          if (st.locked) { keys.l = keys.r = false; hold = 0; target = null; enterOnArrive = null; if (confirmOpen) closeConfirm(false); }
        }
        refreshHud();
        if (st.locked) { if (raf) { root.cancelAnimationFrame(raf); raf = 0; } drawOnce(); }
        else { moving = true; kick(); }
      },
      goTo: function (id, opt) {
        var it = byId[id];
        if (!alive || !it || st.locked) return false;
        var enter = !!(opt && opt.enter) && it.type !== 'clue';
        if (P.mode === 'inside' && P.item === it) return true;
        if (P.mode === 'inside') stepOut();
        if (enter && !st.open) { target = standX(it); enterOnArrive = null; kick(); flashWait(); return false; }
        target = standX(it); enterOnArrive = enter ? it : null; tapItem = it;
        kick(); return true;
      },
      destroy: destroy,
      emote: emote,
      // for tests and debugging
      state: function () {
        return { x: P.x, u: uOfX(scene, P.x), mode: P.mode, current: st.current, near: near && near.id, open: st.open, locked: st.locked,
          running: !!raf, moving: target != null || Math.abs(P.vx) > 0, confirm: confirmOpen, cam: view.cam, scale: view.s,
          items: items.map(function (it) { return { id: it.id, type: it.type, kind: it.kind, x: it.x }; }) };
      },
      screenOf: function (id) {
        var it = byId[id]; if (!it) return null;
        var m = measure(stage);
        return { x: m.r.left + ((it.x - view.cam) * view.s + view.w / 2) * m.sf, y: m.r.top + (view.fy - 60 * view.s) * m.sf };
      },
      stats: function () { return { costs: stats.costs.slice(), frames: stats.frames.slice() }; },
      resetStats: function () { stats.costs.length = 0; stats.frames.length = 0; },
      el: wrap
    };
  }

  /* ------------------------------------------------------------------ the projector: every team walks to its choice */
  function nameTag(g, f) {
    var a = f.o.alpha == null ? 1 : clamp(f.o.alpha, 0, 1);
    if (a <= .02) return;
    g.save(); g.globalAlpha = a;
    g.font = '800 15px ' + SANS; g.textAlign = 'center'; g.textBaseline = 'middle';
    var lw = textW(g, f.label) + 14, ly = 60 + (f.stack || 0) * 25;
    if (ly - 11 > f.y + 6) { g.strokeStyle = hexA(f.color, .45); g.lineWidth = 1; g.beginPath(); g.moveTo(f.x, f.y + 5); g.lineTo(f.x, ly - 11); g.stroke(); }
    rr(g, f.x - lw / 2, ly - 11, lw, 22, 4); g.fillStyle = 'rgba(7,9,13,.8)'; g.fill();
    g.strokeStyle = hexA(f.color, .6); g.lineWidth = 1; g.stroke();
    g.fillStyle = f.color; g.fillText(f.label, f.x, ly + .5);
    g.restore();
  }
  function replay(container, opts) {
    if (!container || !doc) return null;
    injectCSS();
    var o = opts || {}, scene = buildScene(o, 164, 96), items = scene.items, byId = {};
    items.forEach(function (it) { byId[it.id] = it; });
    var wrap = el('div', 'dzw dzw-replay', container), stage = el('div', 'dzw-stage', wrap), cv = el('canvas', 'dzw-cv', stage);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Where each team went this week');
    var view = new View(cv, scene, { mood: o.mood, reducedMotion: o.reducedMotion, fit: true });
    var D = Math.max(1500, +o.duration || 4500), si = scene.spawn, nb = items[si + 1] || items[si - 1];
    // everyone starts on a bare stretch of wall beside the spawn, so a team that never moves is not mistaken for a choice
    var startX = nb ? (items[si].x + nb.x) / 2 : items[si].x, TM = (o.teams || []).slice(0, 8);
    var lanes = [12, 24, 16, 28, 10, 26, 18, 30], walkers = [], groups = {}, counts = {};
    TM.forEach(function (tm, i) {
      var dest = tm.optionId === 'leave' ? byId.leave : tm.optionId && tm.optionId !== 'drift' ? byId[tm.optionId] || null : null;
      var key = dest ? dest.id : '';
      if (dest) counts[key] = (counts[key] || 0) + 1;
      walkers.push({ tm: { name: (tm.name || tm.id || '') + (dest ? '' : ' ?'), color: tm.color || '#D9D4C7' }, i: i, dest: dest, key: key,
        x: startX + (i - (TM.length - 1) / 2) * 24, y: dest && dest.type === 'exit' ? LANE : lanes[i % lanes.length],
        ph: i * 1.7, amp: 0, face: 1, state: 'wait', delay: i * 240, tArr: 0, k: 0, row: 0 });
    });
    var maxDist = 1, maxDelay = 0;
    walkers.forEach(function (w) {
      if (!w.dest) return;
      var n = counts[w.key], slot = groups[w.key] = (groups[w.key] || 0) + 1;
      w.tx = w.dest.type === 'exit' ? approachX(w.dest) : w.dest.x + (slot - 1 - (n - 1) / 2) * 28;
      maxDist = Math.max(maxDist, Math.abs(w.tx - w.x)); maxDelay = Math.max(maxDelay, w.delay);
    });
    var speed = clamp(maxDist / Math.max(.6, (D * .68 - maxDelay) / 1000), 110, 640), stride = 46 * clamp(speed / SPEED, 1, 2.3);
    // name tags get rows from where each team ends up, so tags never sit on top of each other at the end
    (function () {
      var g = view.g, placed = [];
      g.font = '800 15px ' + SANS;
      walkers.slice().sort(function (a, b) { return (a.dest ? a.tx : a.x) - (b.dest ? b.tx : b.x); }).forEach(function (w) {
        var fx = w.dest ? w.tx : w.x, lw = textW(g, w.tm.name) + 14, r = 0;
        while (placed.some(function (q) { return q.r === r && Math.abs(q.x - fx) < (q.w + lw) / 2 + 8; })) r++;
        placed.push({ r: r, x: fx, w: lw }); w.row = r;
      });
    })();
    var raf = 0, alive = true, t0 = 0, lastTs = 0, lastDraw = 0, done = false, ro = null, roPending = 0, P0 = {};

    function update(ts, dt) {
      var t = ts - t0, settled = true;
      for (var i = 0; i < walkers.length; i++) {
        var w = walkers[i];
        if (w.state === 'wait' && t >= w.delay) w.state = w.dest ? 'walk' : 'drift';
        if (w.state === 'walk') {
          var dx = w.tx - w.x, sv = speed * dt;
          w.amp = damp(w.amp, 1, 10, dt); w.face = dx >= 0 ? 1 : -1; w.ph += sv * TAU / stride;
          if (Math.abs(dx) <= sv) {
            w.x = w.tx; w.tArr = ts;
            w.dest.flags.push({ color: w.tm.color, t0: ts });
            if (w.dest.type === 'exit') { w.state = 'leave'; w.fromX = w.x; }
            else { w.state = 'there'; w.face = w.dest.x >= w.x ? 1 : -1; if (Math.abs(w.dest.x - w.x) < 4) w.face = 1; }
          } else w.x += (dx > 0 ? 1 : -1) * sv;
        } else w.amp = damp(w.amp, 0, 9, dt);
        if (w.state === 'leave') { w.k = clamp((ts - w.tArr) / (LEAVE_MS * 1.25), 0, 1); w.ph += dt * 7; }
        if (w.state === 'wait' || w.state === 'walk') settled = false;
        else if (w.state === 'leave' && w.k < 1) settled = false;
        else if (w.state === 'there' && ts - w.tArr < 500) settled = false;
        else if (w.state === 'drift' && t < D * .45 + 1500) settled = false;
      }
      for (i = 0; i < items.length; i++) {
        var it = items[i], tg = AJAR[it.kind] || 0;
        for (var j = 0; j < walkers.length; j++) if (walkers[j].state === 'there' && walkers[j].dest === it && spec(it).inside) tg = .85;
        it.open = damp(it.open, tg, 8, dt); it.openE = it.open;
      }
      if (!done && settled && t >= D) { done = true; call(o.onDone); }
    }
    function render(ts) {
      var figs = [], sinking = [], t = ts - t0;
      for (var i = 0; i < walkers.length; i++) {
        var w = walkers[i], p, gm, f;
        if (w.state === 'leave') {
          gm = enterGeom(w.dest, ease(w.k), w.fromX);
          p = walkPose(w.ph, gm.walk, {});
        } else {
          gm = { x: w.x, y: w.y, sc: 1, a: 1, face: w.face, dim: false };
          p = walkPose(w.ph, w.amp, {});
          if (w.state === 'drift' || (w.state === 'wait' && !w.dest)) {
            var q = (t - D * .45) / 1400;
            if (q > 0 && q < 1) {
              var b = Math.sin(q * Math.PI); p = blend(p, POSE.shrug, Math.min(1, b * 1.6), {});
              gm.face = q < .33 || q > .66 ? 1 : -1;
            }
          }
        }
        if (!gm.face) gm.face = w.face;
        f = { x: gm.x, y: gm.y, p: p, o: avatarStyle(w.tm.color, gm), label: w.tm.name, color: w.tm.color, stack: w.row };
        if (gm.via === 'floor') sinking.push(f); else figs.push(f);
      }
      var floorHook = sinking.length ? function (g) {
        for (var j = 0; j < sinking.length; j++) {
          var s2 = sinking[j], ex = byId.leave.x;
          figure(g, s2.x - ex, s2.y, s2.p, s2.o);
        }
      } : null;
      view.draw(ts, { focus: null, current: null, figs: figs, floorHook: floorHook, floorItem: byId.leave, edge: false });
      var g = view.g; view.worldT(g);
      for (i = 0; i < figs.length; i++) nameTag(g, figs[i]);
      for (i = 0; i < sinking.length; i++) nameTag(g, sinking[i]);
      lastDraw = ts;
    }
    function frame(ts) {
      raf = 0;
      if (!alive || doc.hidden) return;
      raf = root.requestAnimationFrame(frame);
      if (!view.w || ts === sizedTs) return;
      if (!t0) t0 = ts;
      if (done && ts - lastDraw < 30) return;
      var dt = lastTs ? Math.min(.05, (ts - lastTs) / 1000) : 1 / 60;
      lastTs = ts;
      update(ts, dt); render(ts);
    }
    function kick() { if (!raf && alive && !doc.hidden) { lastTs = 0; raf = root.requestAnimationFrame(frame); } }
    function onVis() { if (!doc.hidden) kick(); }
    var sizedTs = -1;
    function doResize(ts) {
      roPending = 0; if (!alive) return;
      var m = measure(stage), first = !view.w;
      if (!view.resize(m.w, m.h, m.sf)) return;
      if (first) sizedTs = typeof ts === 'number' ? ts : -1;   // the walk starts drawing on the frame after this one
      else if (t0) render(now());                              // a resize clears the canvas: repaint at once
    }
    doc.addEventListener('visibilitychange', onVis);
    if (root.ResizeObserver) {
      ro = new root.ResizeObserver(function () { if (!roPending) roPending = root.requestAnimationFrame(doResize); });
      ro.observe(stage);
    } else root.addEventListener('resize', doResize);
    // replay() itself measures and draws nothing: the canvas is sized on the next frame and the walk starts after it
    roPending = root.requestAnimationFrame(doResize); kick();
    return {
      destroy: function () {
        if (!alive) return;
        alive = false;
        if (raf) root.cancelAnimationFrame(raf);
        if (roPending) root.cancelAnimationFrame(roPending);
        doc.removeEventListener('visibilitychange', onVis);
        if (ro) ro.disconnect(); else root.removeEventListener('resize', doResize);
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      state: function () {
        return { done: done, t: lastDraw - t0, walkers: walkers.map(function (w) { return { name: w.tm.name, state: w.state, x: w.x }; }) };
      },
      el: wrap
    };
  }

  /* ------------------------------------------------------------------ crowd sprites. A team's walk cycle is drawn
     once into a strip (8 steps and a standing frame), so sixty people cost sixty image copies a frame. */
  var CELL_W = 62, CELL_H = 82, CELL_AX = 31, CELL_AY = 74, STRIP = 9;
  function stripFor(color, k) {
    var kq = Math.max(.25, Math.round(k * 40) / 40);
    return cached('strip|' + color + '|' + kq, function () {
      var cw = Math.ceil(CELL_W * kq), ch = Math.ceil(CELL_H * kq), c = canvasOf(cw * STRIP, ch), g = c.getContext('2d'), p = {};
      var o = avatarStyle(color, { face: 1, sc: 1, a: 1, dim: false });
      for (var i = 0; i < STRIP; i++) {
        g.setTransform(kq, 0, 0, kq, i * cw + CELL_AX * kq, CELL_AY * kq);
        figure(g, 0, 0, i < 8 ? walkPose(i * TAU / 8, 1, p) : walkPose(0, 0, p), o);
      }
      return { c: c, cw: cw, ch: ch };
    });
  }
  function stepFrame(ph) { return Math.floor((((ph % TAU) + TAU) % TAU) / TAU * 8) % 8; }

  /* ------------------------------------------------------------------ the projector while phones vote: everyone,
     live, in team colours. Phones report u (layout units, see uOfX); this view walks each person there. */
  function liveScene(o) {
    var scene = buildScene(o, LIVE_GAP, LIVE_MARGIN), items = scene.items, gap = LIVE_GAP, i;
    for (i = 0; i + 1 < items.length; i++) gap = Math.max(gap, (KIND_W[items[i].kind] + KIND_W[items[i + 1].kind]) / 2 + 10);
    for (i = 0; i < items.length; i++) items[i].x = LIVE_MARGIN + i * gap;
    scene.gap = gap; scene.width = LIVE_MARGIN * 2 + (items.length - 1) * gap;
    return scene;
  }
  function live(container, opts) {
    if (!container || !doc) return null;
    injectCSS();
    var o = opts || {}, scene = liveScene(o), items = scene.items, byId = {};
    items.forEach(function (it) { byId[it.id] = it; it.glint = 0; it.busyDoor = 0; it.nearN = 0; });
    var teamIdx = {}, teamCol = {}, DEF = '#BFB8A8';
    (o.teams || []).forEach(function (tm, i) { if (tm && tm.id != null) { teamIdx[tm.id] = i; teamCol[tm.id] = tm.color || DEF; } });
    var wrap = el('div', 'dzw dzw-replay dzw-live', container), stage = el('div', 'dzw-stage', wrap), cv = el('canvas', 'dzw-cv', stage);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Everyone in the corridor, live');
    var view = new View(cv, scene, { mood: o.mood, reducedMotion: o.reducedMotion, fit: 'live' });
    var open = o.open !== false, locked = false, alive = true, raf = 0, ro = null, roPending = 0, sizedTs = -1;
    var A = {}, list = [], order = [], pipsBy = {}, lastTs = 0, lastDraw = 0, busy = true, stats = { costs: [], frames: [] };
    var spawnU = scene.spawn + 40 / 196, WALK = SPEED / 196 * scene.gap, RUN = WALK * 2.8, Q = {}, Q2 = {};

    function avatar(cid) {
      var h = hash('cid:' + cid);
      return { cid: cid, team: null, color: DEF, lane: 10 + (h % 1000) / 1000 * 34, dx: (((h >>> 10) % 1000) / 1000 - .5) * 42,
        x: xOfU(scene, spawnU), vx: 0, face: 1, tface: 1, ph: (h % 628) / 100, amp: 0, tu: spawnU, tmode: 'free', titem: null, near: null,
        phase: 'pop', k: 0, inItem: null, inAt: 0, emo: null, gone: 0, alpha: 1, pipX: 0, pipY: 0 };
    }
    function doorX(it, a) { return it.type === 'exit' ? it.x - 16 + a.dx * .2 : it.x + a.dx * .25; }
    function byLane(a, b) { return a.lane - b.lane; }
    function byTeam(a, b) {
      var ta = teamIdx[a.team], tb = teamIdx[b.team];
      return (ta == null ? 99 : ta) - (tb == null ? 99 : tb) || a.inAt - b.inAt;
    }

    function step(dt, t) {
      var moving = false, i, a, it;
      for (i = 0; i < items.length; i++) { items[i].busyDoor = 0; items[i].nearN = 0; }
      for (i = list.length - 1; i >= 0; i--) {
        a = list[i];
        if (a.gone) {
          a.alpha = 1 - (t - a.gone) / 400; moving = true;
          if (a.alpha <= 0) { list.splice(i, 1); delete A[a.cid]; continue; }
        }
        if (a.emo) { if (t - a.emo.t0 > EMOTE_MS) a.emo = null; else moving = true; }
        it = a.titem ? byId[a.titem] : null;
        var wantIn = !!it && it.type !== 'clue' && (a.tmode === 'entering' || a.tmode === 'inside');
        if (a.phase === 'pop') { a.k += dt * 1000 / 320; moving = true; if (a.k >= 1) { a.k = 1; a.phase = 'walk'; } }
        if (a.phase === 'in') {
          if (wantIn && it === a.inItem) continue;
          a.phase = 'exit'; a.k = 0; a.x = doorX(a.inItem, a);
        }
        if (a.phase === 'enter') {
          moving = true; a.inItem.busyDoor = 1;
          if (!wantIn || it !== a.inItem) { a.phase = 'exit'; a.k = 1 - a.k; }
          else {
            a.k += dt * 1000 / LIVE_ENTER; a.ph += dt * 8;
            if (a.k >= 1) { a.k = 1; a.phase = 'in'; a.inAt = t; }
            continue;
          }
        }
        if (a.phase === 'exit') {
          moving = true; a.inItem.busyDoor = 1;
          a.k += dt * 1000 / LIVE_EXIT; a.ph += dt * 8;
          if (a.k < 1) continue;
          a.phase = 'walk'; a.k = 0; a.inItem = null;
        }
        // walk (or run, when far behind) toward the latest position, or to the door about to be used
        var tx = wantIn ? doorX(it, a) : clamp(xOfU(scene, a.tu) + a.dx, 18, scene.width - 18);
        var d = tx - a.x;
        a.vx = damp(a.vx, clamp(d * 3.2, -RUN, RUN), 9, dt);
        if (Math.abs(d) < 1.5 && Math.abs(a.vx) < 10) { a.vx = 0; a.x = tx; } else { a.x += a.vx * dt; moving = true; }
        a.face = Math.abs(a.vx) > 14 ? (a.vx > 0 ? 1 : -1) : a.tface;
        a.amp = damp(a.amp, clamp(Math.abs(a.vx) / WALK, 0, 1), 10, dt);
        if (a.amp > .01) moving = true;
        a.ph += Math.abs(a.vx) * dt * TAU / 52;
        if (wantIn && a.phase === 'walk' && Math.abs(d) < 3) { a.phase = 'enter'; a.k = 0; a.inItem = it; it.busyDoor = 1; moving = true; }
        if (a.near && a.phase === 'walk' && byId[a.near] && byId[a.near].type === 'clue') byId[a.near].nearN++;
      }
      for (i = 0; i < items.length; i++) {
        it = items[i];
        var tg = it.busyDoor ? .85 : open ? AJAR[it.kind] || 0 : 0;
        if (Math.abs(it.open - tg) > .002) { it.open = damp(it.open, tg, 9, dt); moving = true; } else it.open = tg;
        it.openE = it.open;
        var gt = it.nearN ? 1 : 0;
        if (Math.abs(it.glint - gt) > .004) { it.glint = damp(it.glint, gt, 4, dt); moving = true; } else it.glint = gt;
      }
      return moving;
    }

    // where to draw one person: position, size, opacity, which frame of the strip
    function geo(a, q) {
      var sc = LIVE_AV * (.92 + (a.lane - 10) / 34 * .16), y = a.lane, al = a.gone ? clamp(a.alpha, 0, 1) : 1;
      if (a.phase === 'pop') sc *= Math.max(.02, backOut(a.k));
      if (a.phase === 'enter' || a.phase === 'exit') {
        var kk = a.phase === 'enter' ? ease(a.k) : 1 - ease(a.k), down = a.inItem && a.inItem.type === 'exit';
        y = a.lane + (3 - a.lane) * kk + (down ? 30 * kk : 0); sc *= 1 - .14 * kk; al *= 1 - kk;
        q.fr = stepFrame(a.ph);
      } else q.fr = a.amp > .22 ? stepFrame(a.ph) : 8;
      q.x = a.x; q.y = y; q.sc = sc; q.a = al; q.face = a.face;
      return q;
    }
    function blit(g, S, q, mirror) {
      var k = view.k, ox = (view.w / 2 - view.cam * view.s) * view.dpr, oy = view.fy * view.dpr, fx = q.face < 0 ? -1 : 1, fy = mirror ? -1 : 1;
      g.setTransform(k * fx, 0, 0, k * fy, ox + (fx < 0 ? 2 * q.x * k : 0), oy + (fy < 0 ? 2 * q.y * k : 0));
      g.drawImage(S.c, q.fr * S.cw, 0, S.cw, S.ch, q.x - CELL_AX * q.sc, q.y - CELL_AY * q.sc, CELL_W * q.sc, CELL_H * q.sc);
    }
    function drawPeople(g, v) {
      var i, a, q, S, kS = view.k * LIVE_AV * 1.08;
      order.length = 0;
      for (i = 0; i < list.length; i++) if (list[i].phase !== 'in') order.push(list[i]);
      order.sort(byLane);
      for (i = 0; i < order.length; i++) {         // faint reflections on the polished floor
        a = order[i]; q = geo(a, Q); if (q.a <= .01) continue;
        g.globalAlpha = .13 * q.a; blit(g, stripFor(a.color, kS), q, true);
      }
      view.worldT(g);
      for (i = 0; i < order.length; i++) {
        a = order[i]; q = geo(a, Q); if (q.a <= .01) continue;
        g.globalAlpha = .55 * q.a; g.drawImage(v.sp.shadow, q.x - 19 * q.sc, q.y - 4.5 * q.sc, 38 * q.sc, 9 * q.sc);
      }
      for (i = 0; i < order.length; i++) {
        a = order[i]; q = geo(a, Q); if (q.a <= .01) continue;
        S = stripFor(a.color, kS); g.globalAlpha = q.a; blit(g, S, q, false);
      }
      g.globalAlpha = 1;
    }
    // people inside a place: team-colour pips stacked on its door, grouped by team
    function drawPips(g, it, ps, t) {
      var ex = it.type === 'exit', cols = ex ? 5 : 6, maxRows = ex ? 3 : 4, shown = Math.min(ps.length, cols * maxRows);
      var rows = Math.ceil(shown / cols), P = 13, w = Math.min(ps.length, cols) * P + 4, h = rows * P + 4, x0 = it.x - w / 2, yb = -86;
      rr(g, x0, yb - h, w, h, 5); g.fillStyle = 'rgba(7,9,13,.8)'; g.fill();
      g.strokeStyle = chalk(.24); g.lineWidth = 1; g.stroke();
      for (var j = 0; j < shown; j++) {
        var a = ps[j], px = x0 + 2 + P / 2 + (j % cols) * P, py = yb - 2 - P / 2 - Math.floor(j / cols) * P;
        var r = 5.2 * backOut(clamp((t - a.inAt) / 300, 0, 1)) * (a.gone ? clamp(a.alpha, 0, 1) : 1);
        a.pipX = px; a.pipY = py - 7;
        if (r <= .05) continue;
        g.beginPath(); g.arc(px, py, r, 0, TAU); g.fillStyle = a.color; g.fill();
      }
      for (j = shown; j < ps.length; j++) { ps[j].pipX = it.x + w / 2 + 12; ps[j].pipY = yb - h + 2; }
      if (ps.length > shown) {
        g.font = '800 12px ' + MONO; g.fillStyle = chalk(.95); g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText('+' + (ps.length - shown), x0 + w + 3, yb - h + 8);
      }
    }
    function drawGlint(g, it, v) {
      var a = it.glint, tw = v.reduced ? 1 : .62 + .38 * Math.sin(v.t * 3.1 + it.seed % 5), w = KIND_W[it.kind] || 50;
      glowAt(g, v, 'amber', it.x, -64, w * .7, 46, .2 * a);
      g.save(); g.translate(it.x + w * .34, -98); g.globalAlpha = a * tw; g.fillStyle = '#FFE9C4';
      g.beginPath(); g.moveTo(0, -7); g.lineTo(1.4, -1.4); g.lineTo(7, 0); g.lineTo(1.4, 1.4); g.lineTo(0, 7); g.lineTo(-1.4, 1.4); g.lineTo(-7, 0); g.lineTo(-1.4, -1.4);
      g.closePath(); g.fill(); g.restore();
    }
    function drawWall(g, v) {
      for (var i = 0; i < items.length; i++) {
        var it = items[i], ps = pipsBy[it.id];
        if (it.glint > .01) drawGlint(g, it, v);
        if (ps && ps.length) drawPips(g, it, ps, v.tms);
      }
    }
    function render(ts, c0) {
      var i, a, id;
      if (c0 == null) c0 = now();
      pipsBy = {};
      for (i = 0; i < list.length; i++) { a = list[i]; if (a.phase === 'in' && a.inItem) (pipsBy[a.inItem.id] || (pipsBy[a.inItem.id] = [])).push(a); }
      for (id in pipsBy) pipsBy[id].sort(byTeam);
      view.draw(ts, { focus: null, current: null, figs: [], edge: false, onWall: drawWall, people: drawPeople });
      var g = view.g;
      view.worldT(g);
      for (i = 0; i < list.length; i++) {
        a = list[i]; if (!a.emo) continue;
        if (a.phase === 'in') bubble(g, a.pipX, a.pipY, a.emo.g, ts - a.emo.t0, 1.05);
        else { var q = geo(a, Q2); bubble(g, q.x, q.y - 70 * q.sc, a.emo.g, ts - a.emo.t0, 1.25); }
      }
      if (locked) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(0, 0, view.c.width, view.c.height); }
      var cost = now() - c0;
      stats.costs.push(cost); if (lastDraw) stats.frames.push(ts - lastDraw);
      if (stats.costs.length > 900) { stats.costs.splice(0, 300); stats.frames.splice(0, 300); }
      lastDraw = ts;
    }
    function frame(ts) {
      raf = 0;
      if (!alive || locked || doc.hidden) return;
      raf = root.requestAnimationFrame(frame);
      if (!view.w || ts === sizedTs) return;
      if (!busy && lastDraw && ts - lastDraw < 30) return;         // nobody moving: about 30 fps
      var c0 = now(), dt = lastTs ? Math.min(.05, (ts - lastTs) / 1000) : 1 / 60;
      lastTs = ts;
      busy = step(dt, ts);
      render(ts, c0);
    }
    function kick() { busy = true; if (!raf && alive && !locked && !doc.hidden) { lastTs = 0; raf = root.requestAnimationFrame(frame); } }
    function onVis() { if (!doc.hidden) kick(); }
    function prepStrips() {
      var kS = view.k * LIVE_AV * 1.08;
      for (var id in teamCol) stripFor(teamCol[id], kS);
      stripFor(DEF, kS);
    }
    function doResize(ts) {
      roPending = 0; if (!alive) return;
      var m = measure(stage), first = !view.w;
      if (!view.resize(m.w, m.h, m.sf)) return;
      prepStrips();                                                // the first drawn frame then only copies sprites
      if (first) sizedTs = typeof ts === 'number' ? ts : -1;
      if (!first || locked) render(now());                        // a resize clears the canvas: repaint at once
    }
    doc.addEventListener('visibilitychange', onVis);
    if (root.ResizeObserver) {
      ro = new root.ResizeObserver(function () { if (!roPending) roPending = root.requestAnimationFrame(doResize); });
      ro.observe(stage);
    } else root.addEventListener('resize', doResize);
    roPending = root.requestAnimationFrame(doResize); kick();

    return {
      // p: { team, u, mode: 'free'|'entering'|'inside'|'leaving', item, near, face }, as sent by the phone's onMove
      set: function (cid, p) {
        if (!alive || cid == null || !p) return;
        var a = A[cid], fresh = !a;
        if (fresh) { a = A[cid] = avatar(cid); list.push(a); }
        if (a.gone) { a.gone = 0; a.alpha = 1; }
        if (p.team != null && p.team !== a.team) { a.team = p.team; a.color = teamCol[p.team] || DEF; }
        // the position: u, or p.u, or (from a phone running map.js) the item or near place it reported
        var pu = typeof p.u === 'number' ? p.u : p.p && typeof p.p.u === 'number' ? p.p.u : typeof p.p === 'number' ? p.p : NaN;
        if (!isFinite(pu)) { var at = byId[p.item] || byId[p.near]; if (at) pu = uOfX(scene, doorX(at, a)); }
        if (isFinite(pu)) a.tu = pu;
        var md = p.mode === 'entering' || p.mode === 'inside' || p.mode === 'leaving' ? p.mode : 'free';
        a.tmode = md; a.titem = p.item != null && byId[p.item] ? String(p.item) : null;
        a.near = p.near != null ? String(p.near) : null;
        if (p.face === -1 || p.face === 1) a.tface = p.face;
        if (fresh && (md === 'inside' || md === 'entering') && a.titem && byId[a.titem].type !== 'clue') {
          a.phase = 'in'; a.inItem = byId[a.titem]; a.inAt = now(); a.x = doorX(a.inItem, a);   // already inside: just the pip
        }
        kick();
      },
      remove: function (cid) { var a = A[cid]; if (alive && a && !a.gone) { a.gone = now(); a.alpha = 1; kick(); } },
      emote: function (cid, glyph) { var a = A[cid]; if (alive && a) { a.emo = { g: glyphOf(glyph), t0: now() }; kick(); } },
      setOpen: function (b) { open = !!b; kick(); },
      setMood: function (m) { if (alive && MOOD[m]) { view.setMood(m); kick(); if (locked && view.w) render(now()); } },
      lock: function () {
        if (!alive || locked) return;
        locked = true;
        if (raf) { root.cancelAnimationFrame(raf); raf = 0; }
        if (view.w) render(now());
      },
      destroy: function () {
        if (!alive) return;
        alive = false;
        if (raf) root.cancelAnimationFrame(raf);
        if (roPending) root.cancelAnimationFrame(roPending);
        doc.removeEventListener('visibilitychange', onVis);
        if (ro) ro.disconnect(); else root.removeEventListener('resize', doResize);
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      stats: function () {
        var inside = 0;
        for (var i = 0; i < list.length; i++) if (list[i].phase === 'in') inside++;
        return { avatars: list.length, inside: inside, costs: stats.costs.slice(), frames: stats.frames.slice() };
      },
      resetStats: function () { stats.costs.length = 0; stats.frames.length = 0; },
      // for tests and debugging
      state: function () {
        return { running: !!raf, locked: locked, open: open, scale: view.s, width: scene.width,
          items: items.map(function (it) { return { id: it.id, type: it.type, idx: it.idx, x: it.x }; }),
          avatars: list.map(function (a) { return { cid: a.cid, team: a.team, x: a.x, u: uOfX(scene, a.x), phase: a.phase, item: a.inItem ? a.inItem.id : null, gone: !!a.gone }; }) };
      },
      el: wrap
    };
  }

  /* ------------------------------------------------------------------ warm-up.
     The first frame a page ever draws with this file compiles every drawing function, uploads the sprites and
     builds the wall tiles: a long frame. Warming pays that early, one small slice at a time while the page idles. */
  var WARM = { pending: 0, done: 0, errors: 0 }, WARMED = {};
  function idleSlice(fn) {
    if (root.requestIdleCallback) root.requestIdleCallback(fn, { timeout: 600 });
    else root.setTimeout(fn, 40);
  }
  function runJobs(jobs) {
    WARM.pending += jobs.length;
    (function next() {
      idleSlice(function () {
        var j = jobs.shift();
        WARM.pending--;
        try { if (j) { j(); WARM.done++; } } catch (e) { WARM.errors++; }
        if (jobs.length) next();
      });
    })();
  }
  function warmOptions(sceneId) {
    var C = root.DZContent, r = C && C.rounds ? C.rounds.filter(function (x) { return x && x.id === sceneId; })[0] : null;
    var ops = r && r.options && r.options.length ? r.options : [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    return {
      sceneId: sceneId,
      options: ops.slice(0, 4).map(function (op, i) {
        return { id: op.id, letter: 'ABCD'.charAt(i), suit: op.suit || ['diamond', 'heart', 'spade', 'club'][i], label: op.label || 'Option', visible: '+1 shortlist' };
      }),
      leave: { id: 'leave', label: 'Leave the process' }
    };
  }
  // draws one frame of a scene on a detached canvas: compiles the code and fills the caches for that size
  function warmView(sceneId, w, h, fit, mood, sf, colors) {
    var scene = fit === 'live' ? liveScene(warmOptions(sceneId)) : buildScene(warmOptions(sceneId), fit ? 164 : 196, fit ? 96 : 132), items = scene.items;
    var view = new View(doc.createElement('canvas'), scene, { mood: mood, fit: fit });
    if (!view.resize(w, h, sf)) return;
    if (!fit) view.cam = view.clampCam(items[0].x);
    var opt = null, inside = null, i, it;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (!opt && it.type === 'option') opt = it;
      if (!inside && it.type === 'option' && spec(it).inside) { inside = it; it.open = it.openE = .85; }
    }
    var gm = { x: items[0].x + 40, y: LANE, sc: 1, a: 1, face: 1, dim: false };
    var fig = { x: gm.x, y: gm.y, p: walkPose(.8, 1, {}), o: avatarStyle('#2EA8FF', gm), label: 'Warm', color: '#2EA8FF', stack: 0 };
    var hook = inside ? function (g) { figure(g, 0, LANE, POSE.sit || fig.p, avatarStyle('#2EA8FF', { face: 1, sc: .9, a: 1, dim: true })); } : null;
    if (opt) opt.flags.push({ color: '#2EA8FF', t0: 0 });
    view.draw(now(), { focus: opt, current: opt ? opt.id : null, figs: [fig], hook: hook, hookItem: inside, edge: !fit });
    view.worldT(view.g);
    if (fit) nameTag(view.g, fig);
    bubble(view.g, fig.x, -80, '?', 400, 1);
    if (fit === 'live') (colors || []).concat(['#BFB8A8']).forEach(function (c) { stripFor(c, view.k * LIVE_AV * 1.08); });
  }
  function teamColors() {
    var C = root.DZContent;
    return C && C.teams ? C.teams.map(function (t) { return t.color; }).filter(Boolean) : [];
  }
  function warmUp() {
    if (!doc || WARMED.auto) return;
    WARMED.auto = 1;
    var C = root.DZContent, ids = C && C.walk && C.walk.scenes ? Object.keys(C.walk.scenes) : [];
    var jobs = [function () { injectCSS(); sprites(); }];
    ids.concat(['']).forEach(function (id) {
      jobs.push(function () { warmView(id, 320, 180, true, 'mid', 1); });
      jobs.push(function () { warmView(id, 240, 300, false, 'low', 1); });
    });
    jobs.push(function () { warmView(ids[0] || '', 320, 180, 'live', 'mid', 1, teamColors().slice(0, 1)); });
    runJobs(jobs);
  }
  /* prewarm(sceneId, width, height, opts): build everything the next replay (or live view, or phone corridor)
     of this scene needs at this size, in idle slices, so that it starts without a long frame.
     width, height: the CSS pixel size of the element that will hold it. opts: { live: true for DZWalk.live,
     replay: true (false for the phone corridor), mood: 'high' | 'mid' | 'low' (all three if left out),
     scale: CSS transform scale of the element, default 1, colors: team colours for the live crowd (default:
     the teams in content.js) }. Returns true when work was queued (or already done), false when it cannot run. */
  function prewarm(sceneId, width, height, opts) {
    if (!doc || typeof doc.createElement !== 'function') return false;
    var o = opts || {}, fit = o.live ? 'live' : o.replay !== false, w = Math.round(+width || 0), h = Math.round(+height || 0), sf = +o.scale || 1;
    if (!(w > 2 && h > 2)) return false;
    var moods = MOOD[o.mood] ? [o.mood] : ['mid', 'high', 'low'], key = [sceneId, w, h, fit, moods.join(','), sf].join('|');
    warmUp();
    if (WARMED[key]) return true;
    WARMED[key] = 1;
    var cols = fit === 'live' ? (o.colors && o.colors.length ? o.colors : teamColors()) : null;
    runJobs(moods.map(function (m) { return function () { warmView(String(sceneId || ''), w, h, fit, m, sf, cols); }; }));
    return true;
  }
  if (doc && root.addEventListener) {
    if (doc.readyState === 'complete') idleSlice(warmUp);
    else root.addEventListener('load', function () { idleSlice(warmUp); });
  }

  root.DZWalk = {
    mount: mount, replay: replay, live: live, prewarm: prewarm, version: '1.2.0', buildScene: buildScene,
    warmState: function () { return { pending: WARM.pending, done: WARM.done, errors: WARM.errors }; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
