/* DAY ZERO: map.js
   Each week as a top-down branching map of the Joka campus. Same API shape as walk.js (DZWalk):
     DZMap.mount(el, opts)   phone: walk the paths, go into a place to vote
     DZMap.live(el, opts)    projector while voting: every phone's character, live
     DZMap.replay(el, opts)  projector at resolving: each team walks to what it decided
     DZMap.prewarm(sceneId, width, height, opts)
   Positions are map units in a fixed 1000 x 1000 space, identical on phone and projector:
   onMove(p) gives { p: {x, y}, mode, item, near, face } and live.set(cid, { team, p, mode, item, near, face })
   takes the same object back. Classic script, no dependencies. */
(function (root) {
  'use strict';
  var doc = root.document;
  var TAU = Math.PI * 2, RED = '#D94A2B', CHALK = '217,212,199';
  var SANS = '"SF Pro Display",-apple-system,BlinkMacSystemFont,system-ui,"Helvetica Neue",Roboto,Arial,sans-serif';
  var SERIF = '"New York",ui-serif,Georgia,"Times New Roman",serif';
  var MONO = '"SF Mono",ui-monospace,Menlo,Consolas,"Roboto Mono",monospace';
  var EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",' + SANS;
  var SUIT = { diamond: '♦', spade: '♠', heart: '♥', club: '♣' };   // the fallback when content has no suits
  // a suit's symbol: the content's own (emoji since round 5), else the card suits above
  function suitSym(su) { var S = (root.DZContent || {}).suits, x = S && su && S[su]; return (x && x.symbol) || SUIT[su] || ''; }
  var SPEED = 175, ENTER_MS = 440, EXIT_MS = 360, LEAVE_MS = 900, EMOTE_MS = 1600;
  var CARD = 150, SIGN = 34, LIFT = 18, SPRITE_H = 58, PLAZA_R = 80;   // card picture, its sign strip, gap above the path end
  var BASE = '';
  try { if (doc && doc.currentScript && doc.currentScript.src) BASE = doc.currentScript.src.replace(/[^\/]*$/, ''); } catch (e) { /* inline */ }

  /* ------------------------------------------------------------------ small helpers */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function backOut(t) { t = clamp(t, 0, 1); var s = 1.7; t -= 1; return Math.max(0, t * t * ((s + 1) * t + s) + 1); }
  function damp(a, b, k, dt) { return b + (a - b) * Math.exp(-k * dt); }
  function now() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hash(s) { s = String(s); for (var h = 2166136261, i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
  function chalk(a) { return 'rgba(' + CHALK + ',' + a + ')'; }
  function hexA(hex, a) {
    var h = String(hex || '#BFB8A8').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&');
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function canvasOf(w, h) { var c = doc.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function el(tag, cls, parent, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; }
  function call(fn, a) { if (typeof fn === 'function') { try { fn(a); } catch (e) { setTimeout(function () { throw e; }, 0); } } }
  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  var TW = {}, TWN = 0;
  function textW(g, s) { var k = g.font + '|' + s, v = TW[k]; if (v == null) { if (++TWN > 500) { TW = {}; TWN = 1; } v = TW[k] = g.measureText(s).width; } return v; }
  var CACHE = {}, CKEYS = [];
  function cached(key, make) { var v = CACHE[key]; if (v) return v; v = CACHE[key] = make(); CKEYS.push(key); if (CKEYS.length > 48) delete CACHE[CKEYS.shift()]; return v; }
  function textOf(c, mood) { if (c && typeof c === 'object') c = c[mood] || c.mid || c.high || c.low || ''; return String(c == null ? '' : c); }
  function fillFriend(s, friend) {
    s = String(s || '');
    if (friend) return s.replace(/\{friend\}/g, friend);
    return s.replace(/Team \{friend\}/g, 'your friend').replace(/\{friend\}/g, 'your friend').replace(/([Yy]our friend) from your friend/g, '$1');
  }
  function glyphOf(x) { return String(x == null ? '' : x).slice(0, 8); }
  function teamsOf() { var C = root.DZContent; return C && C.teams ? C.teams : []; }
  function teamById(id) { var t = teamsOf(); for (var i = 0; i < t.length; i++) if (t[i] && t[i].id === id) return t[i]; return null; }

  /* ------------------------------------------------------------------ images: option pictures and team characters */
  var IMG = {}, onImage = [];
  function resolve(src) { return /^(https?:|data:|blob:|file:|\/)/.test(src) ? src : BASE + src; }
  function image(src) {
    if (!src || !doc || !root.Image) return null;
    var e = IMG[src];
    if (!e) {
      e = IMG[src] = { img: new root.Image(), ok: false, bad: false };
      e.img.onload = function () { e.ok = true; for (var i = 0; i < onImage.length; i++) onImage[i](); };
      e.img.onerror = function () { e.bad = true; };
      e.img.src = resolve(src);
    }
    return e.ok ? e.img : null;
  }
  function artOf(kind, id) { var C = root.DZContent, A = C && C.art; return A && A[kind] && A[kind][id] ? A[kind][id] : null; }
  function optionPicture(id) { return image(artOf('options', id)); }
  function teamPicture(id) { return image(artOf('teams', id)); }

  /* ------------------------------------------------------------------ sprites that never change */
  var SPR = null;
  function glowSprite(rgb, hard) {
    var c = canvasOf(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(hard ? .5 : .22, 'rgba(' + rgb + ',' + (hard ? .75 : .45) + ')');
    gr.addColorStop(.65, 'rgba(' + rgb + ',.12)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return c;
  }
  function sprites() {
    return SPR || (SPR = { warm: glowSprite('255,214,150'), cool: glowSprite('214,228,246'), red: glowSprite('217,74,43'),
      shadow: glowSprite('0,0,0', 1), white: glowSprite('240,240,236') });
  }
  // a soft team-colour ring for under the feet
  function ringFor(color) {
    return cached('ring|' + color, function () {
      var c = canvasOf(96, 48), g = c.getContext('2d');
      g.translate(48, 24); g.scale(1, .5);
      var sh = g.createRadialGradient(0, 0, 0, 0, 0, 30);
      sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
      var gr = g.createRadialGradient(0, 0, 22, 0, 0, 46);
      gr.addColorStop(0, hexA(color, 0)); gr.addColorStop(.5, hexA(color, .78)); gr.addColorStop(.72, hexA(color, .4)); gr.addColorStop(1, hexA(color, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 46, 0, TAU); g.fill();
      return c;
    });
  }
  // the stand-in character until the team's picture has loaded: a token with the team's emoji or initial
  function tokenFor(team, k) {
    var t = team || {}, color = t.color || '#BFB8A8', mark = t.emoji || (t.name || '?').replace(/^Team\s+/i, '').charAt(0), kq = Math.max(.5, Math.round(k * 8) / 8);
    return cached('token|' + color + '|' + mark + '|' + kq, function () {
      var S = 64 * kq, c = canvasOf(S, S * 1.25), g = c.getContext('2d');
      g.scale(kq, kq); g.translate(32, 44);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, 30, 20, 6, 0, 0, TAU); g.fill();
      g.fillStyle = color; g.beginPath(); g.arc(0, 0, 24, 0, TAU); g.fill();
      g.lineWidth = 3; g.strokeStyle = 'rgba(7,9,13,.85)'; g.stroke();
      g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(0, 0, 21, Math.PI * 1.1, Math.PI * 1.7); g.stroke();
      g.font = (t.emoji ? '26px ' + EMOJI : '800 24px ' + SANS); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = t.emoji ? '#000' : 'rgba(7,9,13,.9)'; g.fillText(mark, 0, 1.5);
      return c;
    });
  }

  /* ------------------------------------------------------------------ the map data. DZContent.maps[sceneId] when it exists, else one
     made from the corridor layout of walk.js, so a scene without a map still plays */
  var KIND_PLACE = { room: 'Your room', trunk: 'Hostel room', door: 'Hostel corridor', lab: 'Computer lab', common: 'Common room',
    terrace: 'Terrace', glassdoor: 'Mock room', window: 'Window', backdoor: 'Back door', vending: 'Vending machine' };
  // any option by id: from the weekly rounds, or the day options (which carry who: placed | unplaced)
  function optionById(id) {
    var C = root.DZContent || {}, R = C.rounds || [], i, j;
    for (i = 0; i < R.length; i++) for (j = 0; R[i] && R[i].options && j < R[i].options.length; j++) if (R[i].options[j].id === id) return R[i].options[j];
    var D = C.dayOptions || {};
    for (var who in D) if (D[who] && D[who].length) for (j = 0; j < D[who].length; j++) if (D[who][j] && D[who][j].id === id) {
      var op = D[who][j]; if (!op.who) op = Object.assign({ who: who }, op); return op;
    }
    return null;
  }
  function roundOf(id) {
    var C = root.DZContent, R = C && C.rounds;
    if (R) for (var i = 0; i < R.length; i++) if (R[i] && R[i].id === id) return R[i];
    return null;
  }
  function mapData(sceneId, o) {
    var C = root.DZContent || {}, M = C.maps && C.maps[sceneId];
    if (M && M.branches && M.branches.length) return M;
    var W = (C.walk && C.walk.scenes && C.walk.scenes[sceneId]) || null, r = roundOf(sceneId);
    var ops = r && r.options && r.options.length ? r.options : (o.options || []), clues = [], byOpt = {};
    if (W && W.layout) W.layout.forEach(function (it) {
      if (!it) return;
      if (it.option != null) byOpt[it.option] = it;
      else if (!it.exit) clues.push({ clue: it.clue || 'clue', kind: it.kind, place: it.sign || '', caption: it.caption });
    });
    var n = ops.length, nb = n <= 2 ? Math.max(1, n) : 3, sizes = [], i, j, k = 0, branches = [];
    for (i = 0; i < nb; i++) sizes.push(Math.floor(n / nb) + (i < n % nb ? 1 : 0));
    if (nb === 3 && n === 4) sizes = [1, 2, 1];
    for (i = 0; i < nb; i++) {
      var list = [];
      if (clues[i]) list.push(clues[i]);
      for (j = 0; j < sizes[i]; j++, k++) {
        var L = byOpt[ops[k].id] || {};
        list.push({ option: ops[k].id, place: L.sign || KIND_PLACE[L.kind] || '', caption: L.caption || '' });
      }
      branches.push({ label: '', items: list });
    }
    return { place: (W && W.place) || 'Campus', time: W && W.time === 'day' ? 'day' : 'night', hub: { label: 'Tuck shop', caption: '' },
      branches: branches, exit: { place: 'Main gate', caption: '' } };
  }

  /* ------------------------------------------------------------------ geometry: a hub at the bottom, two or three branch paths up to
     junctions, and a spur from each junction to each of its places. The cards stand in a row along the top; the exit path runs from
     the hub off the right edge to the Main gate. Everything depends only on the map data, so a phone and the projector agree. */
  function bez(a, b, c, d, n) {
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t, w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
      pts.push(w0 * a[0] + w1 * b[0] + w2 * c[0] + w3 * d[0], w0 * a[1] + w1 * b[1] + w2 * c[1] + w3 * d[1]);
    }
    return pts;
  }
  function cumOf(pts) {
    var cum = [0];
    for (var i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
    return cum;
  }
  // cut a polyline at arc lengths (sorted), returning the pieces
  function cutAt(pts, ls) {
    var cum = cumOf(pts), out = [], cur = [pts[0], pts[1]], j = 0, i;
    for (i = 1; i < cum.length; i++) {
      while (j < ls.length && ls[j] <= cum[i]) {
        var f = (ls[j] - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
        var x = lerp(pts[i * 2 - 2], pts[i * 2], f), y = lerp(pts[i * 2 - 1], pts[i * 2 + 1], f);
        cur.push(x, y); out.push(cur); cur = [x, y]; j++;
      }
      cur.push(pts[i * 2], pts[i * 2 + 1]);
    }
    out.push(cur);
    return out;
  }
  function buildMap(o) {
    o = o || {};
    var sceneId = String(o.sceneId || ''), M = mapData(sceneId, o), C = root.DZContent || {};
    var given = {}, any = false, r = roundOf(sceneId), roundOps = {};
    (o.options || []).forEach(function (op) { if (op && op.id != null) { given[op.id] = op; any = true; } });
    if (r && r.options) r.options.forEach(function (op) { if (op) roundOps[op.id] = op; });
    var leave = o.leave || C.leave || { id: 'leave', label: 'Leave the process', visible: '' };
    var items = [], byId = {}, branches = [], cards = [];
    function add(it) { items.push(it); byId[it.id] = it; return it; }
    function card(id, src, bi) {
      var op = given[id] || roundOps[id] || optionById(id) || { id: id, label: id };
      var it = add({ type: 'option', id: id, option: op, place: src.place || '', caption: src.caption || '', who: op.who || src.who || null,
        activity: src.activity || op.activity || null, locked: any && !given[id], branch: bi });
      branches[bi].cards.push(it); cards.push(it);
    }
    (M.branches || []).forEach(function (b, bi) {
      branches.push({ label: (b && b.label) || '', cards: [], clues: [], idx: bi });
      ((b && b.items) || []).forEach(function (src) {
        if (!src) return;
        if (src.option != null) { if (!byId[String(src.option)]) card(String(src.option), src, bi); return; }
        var cid = String(src.clue || 'clue');
        while (byId[cid]) cid += '_';
        branches[bi].clues.push(add({ type: 'clue', id: cid, kind: src.kind || 'note', place: src.place || '', caption: src.caption || '', branch: bi }));
      });
    });
    if (!branches.length) branches.push({ label: '', cards: [], clues: [], idx: 0 });
    // options the engine sent that the map does not place: onto the branch with the fewest places
    Object.keys(given).forEach(function (id) {
      if (byId[id] || id === 'leave') return;
      var bi = 0;
      branches.forEach(function (b, i) { if (b.cards.length < branches[bi].cards.length) bi = i; });
      card(id, {}, bi);
    });
    var hubSrc = M.hub || {}, exSrc = M.exit === null ? null : M.exit || {};
    var hub = add({ type: 'hub', id: 'hub', place: hubSrc.label || 'Tuck shop', caption: hubSrc.caption || '' });
    var exit = exSrc ? add({ type: 'exit', id: 'leave', place: exSrc.place || 'Main gate', caption: exSrc.caption || '', option: leave }) : null;

    // the cards go left to right in letter order: the letters are shuffled every round, so where a card stands says
    // nothing about its move. On days the placed teams' four (A-D) come first, then the four for teams still
    // interviewing (E-H). A card this screen has no letter for keeps its content order, after the lettered ones of its group.
    var LETS = 'ABCDEFGH';
    cards.forEach(function (it, i) { var l = it.option && it.option.letter; it.ord = i; it.li = l ? LETS.indexOf(String(l).toUpperCase()) : -1; });
    cards.sort(function (a, b) {
      var ga = a.who === 'unplaced' ? 1 : 0, gb = b.who === 'unplaced' ? 1 : 0;
      if (ga !== gb) return ga - gb;
      if ((a.li < 0) !== (b.li < 0)) return a.li < 0 ? 1 : -1;
      return a.li >= 0 ? a.li - b.li : a.ord - b.ord;
    });
    // one path per card, out of the plaza; the content's clues go to the paths of the cards they stood with
    if (cards.length) {
      var oldB = branches;
      branches = cards.map(function (c, i) { c.branch = i; return { label: '', cards: [c], clues: [], idx: i }; });
      oldB.forEach(function (b, bi) {
        var to = b.cards.length ? b.cards.map(function (c) { return c.branch; }) : [Math.round(bi * (branches.length - 1) / Math.max(1, oldB.length - 1))];
        b.clues.forEach(function (cl, j) { var k = to[j % to.length]; cl.branch = k; branches[k].clues.push(cl); });
      });
    }

    // cards in a row (two staggered rows past six), close to the plaza: about 40% nearer than the first layout
    var N = cards.length, rows = N > 6 ? 2 : 1;
    var sp = N > 1 ? (rows === 1 ? Math.min(165, 600 / (N - 1)) : Math.min(96, 680 / (N - 1))) : 0;
    var size = rows === 1 ? clamp(sp - 40, 100, 140) : clamp(2 * sp - 66, 96, 134);
    if (N <= 1) size = 150;
    var rowY = rows === 1 ? [210] : [190, 190 + size + 60];
    cards.forEach(function (it, i) {
      it.x = 500 + (i - (N - 1) / 2) * sp; it.y = rowY[i % rows]; it.size = size;
      it.doorY = it.y + size / 2 + SIGN + 52;
    });
    var lowDoor = cards.reduce(function (m, it) { return Math.max(m, it.doorY); }, 300);
    var JY = lowDoor + (rows > 1 ? 40 : 64), HY = JY + (rows > 1 ? 60 : 96), H = { x: 500, y: HY }, GAP = HY - JY;
    var nodes = [], edges = [];
    function node(x, y, kind, item) { var n = { i: nodes.length, x: x, y: y, kind: kind, item: item || null, edges: [] }; nodes.push(n); if (item) item.node = n; return n; }
    function edge(a, b, pts, kind) {
      pts[0] = a.x; pts[1] = a.y; pts[pts.length - 2] = b.x; pts[pts.length - 1] = b.y;
      var cum = cumOf(pts), e = { i: edges.length, a: a, b: b, pts: pts, cum: cum, len: cum[cum.length - 1], kind: kind || 'path' };
      edges.push(e); a.edges.push(e); b.edges.push(e);
      return e;
    }
    var hubN = node(H.x, H.y, 'hub', hub); hub.x = H.x; hub.y = H.y;
    branches.forEach(function (b, bi) {
      var xs = b.cards.map(function (c) { return c.x; }), jx;
      if (xs.length) jx = xs.reduce(function (s, x) { return s + x; }, 0) / xs.length;
      else jx = 500 + (bi - (branches.length - 1) / 2) * 260;
      var J = node(jx, JY, 'junction'); b.node = J;
      var main = bez([H.x, H.y], [H.x + (jx - H.x) * .3, H.y - GAP * .6], [jx + (H.x - jx) * .25, JY + GAP * .45], [jx, JY], 28);
      b.main = { pts: main, cum: cumOf(main) }; b.main.len = b.main.cum[b.main.cum.length - 1];
      var k = b.clues.length, cuts = [], cum = cumOf(main), L = cum[cum.length - 1];
      for (var j = 0; j < Math.min(k, 3); j++) cuts.push(L * (k === 1 ? .5 : .3 + .4 * j / Math.max(1, Math.min(k, 3) - 1)));
      var pieces = cutAt(main, cuts), prev = hubN;
      pieces.forEach(function (pc, pi) {
        var end = pi < pieces.length - 1 ? node(pc[pc.length - 2], pc[pc.length - 1], 'clue', b.clues[pi]) : J;
        var ed = edge(prev, end, pc, 'branch');
        if (!pi) b.first = ed;
        if (end.item) {
          var cl = end.item, n = pc.length, tx = pc[n - 2] - pc[n - 4], ty = pc[n - 1] - pc[n - 3], tl = Math.hypot(tx, ty) || 1, side = (bi + pi) % 2 ? 1 : -1;
          cl.x = end.x - ty / tl * 40 * side; cl.y = end.y + tx / tl * 40 * side;
        }
        prev = end;
      });
      b.cards.forEach(function (c) {
        var D = node(c.x, c.doorY, 'door', c), front = rows > 1 && c.y < rowY[1];
        if (Math.abs(c.x - jx) < 1) {          // the card's own path: straight up from its junction to the door
          var sp2 = [jx, JY];
          for (var yy2 = JY - 24; yy2 > c.doorY; yy2 -= 24) sp2.push(c.x, yy2);
          sp2.push(c.x, c.doorY);
          edge(J, D, sp2, 'spur');
        } else if (front) {
          var mid = rowY[1] + size / 2 + SIGN + 30, pts = bez([jx, JY], [jx + (c.x - jx) * .45, JY - 40], [c.x, mid + 50], [c.x, mid], 14);
          for (var yy = mid - 24; yy > c.doorY; yy -= 24) pts.push(c.x, yy);
          pts.push(c.x, c.doorY);
          edge(J, D, pts, 'spur');
        } else edge(J, D, bez([jx, JY], [jx + (c.x - jx) * .45, JY - 50], [c.x, c.doorY + 66], [c.x, c.doorY], 18), 'spur');
      });
      // clues past the third go half way along a spur
      for (j = 3; j < k; j++) {
        var c2 = b.clues[j], tgt = b.cards[(j - 3) % Math.max(1, b.cards.length)];
        c2.x = (jx + (tgt ? tgt.x : jx)) / 2 + 46; c2.y = (JY + (tgt ? tgt.doorY : JY - 120)) / 2;
        c2.node = J;
      }
    });
    if (exit) {
      var gate = node(938, HY + 64, 'gate', exit); exit.x = 938; exit.y = HY + 64;
      edge(hubN, gate, bez([H.x, H.y], [H.x + 150, H.y + 38], [gate.x - 190, gate.y + 4], [gate.x, gate.y], 24), 'exit');
    }
    var y0 = Math.min.apply(null, cards.map(function (c) { return c.y - c.size / 2 - 30; }).concat([H.y - 200])), y1 = exit ? exit.y + 70 : H.y + 112;
    var day = M.time === 'day';
    items.forEach(function (it, i) { it.idx = i; it.seed = hash(sceneId + ':' + it.id); });
    return {
      id: sceneId || 'generic', place: M.place || 'Campus', day: day, items: items, byId: byId, cards: cards, branches: branches,
      hub: hub, exit: exit, nodes: nodes, edges: edges, leave: leave, size: size,
      out: exit ? { x: 1075, y: exit.y + 8 } : null,    // where a leaver walks to, past the gate and off the map
      box: { x0: 0, y0: Math.floor(y0), x1: 1000, y1: Math.ceil(y1) }
    };
  }

  /* ------------------------------------------------------------------ moving along the paths. A position is { e: edge, s: arc length } */
  function pointAt(e, s, out) {
    out = out || {};
    var cum = e.cum, pts = e.pts, n = cum.length, lo = 0, hi = n - 1;
    s = clamp(s, 0, e.len);
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
    var f = (s - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]), x0 = pts[lo * 2], y0 = pts[lo * 2 + 1], x1 = pts[hi * 2], y1 = pts[hi * 2 + 1];
    var tl = Math.hypot(x1 - x0, y1 - y0) || 1;
    out.x = x0 + (x1 - x0) * f; out.y = y0 + (y1 - y0) * f; out.tx = (x1 - x0) / tl; out.ty = (y1 - y0) / tl;
    return out;
  }
  function atNode(map, n) {          // a position sitting on node n
    var e = n.edges[0];
    return e ? { e: e, s: e.a === n ? 0 : e.len } : { e: map.edges[0], s: 0 };
  }
  function nodeOf(pos) { return pos.s <= .5 ? pos.e.a : pos.s >= pos.e.len - .5 ? pos.e.b : null; }
  // the closest point on any path to (x, y)
  function project(map, x, y) {
    var best = null, bd = 1e18;
    for (var k = 0; k < map.edges.length; k++) {
      var e = map.edges[k], p = e.pts;
      for (var i = 0; i + 3 < p.length; i += 2) {
        var ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-6;
        var t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), qx = ax + dx * t, qy = ay + dy * t, d = (qx - x) * (qx - x) + (qy - y) * (qy - y);
        if (d < bd) { bd = d; best = { e: e, s: e.cum[i / 2] + (e.cum[i / 2 + 1] - e.cum[i / 2]) * t }; }
      }
    }
    return best;
  }
  // the way from one position to another along the paths, as segments { e, s0, s1 }
  function route(map, from, to) {
    if (from.e === to.e) return Math.abs(from.s - to.s) < .01 ? [] : [{ e: from.e, s0: from.s, s1: to.s }];
    var nodes = map.nodes, dist = [], prev = [], via = [], done = [], i;
    for (i = 0; i < nodes.length; i++) { dist.push(1e18); prev.push(null); via.push(null); done.push(false); }
    dist[from.e.a.i] = from.s; dist[from.e.b.i] = from.e.len - from.s;
    for (;;) {
      var u = -1, bd = 1e18;
      for (i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; u = i; }
      if (u < 0) break;
      done[u] = true;
      var nu = nodes[u];
      for (var j = 0; j < nu.edges.length; j++) {
        var e = nu.edges[j], v = e.a === nu ? e.b : e.a, nd = dist[u] + e.len;
        if (nd < dist[v.i]) { dist[v.i] = nd; prev[v.i] = u; via[v.i] = e; }
      }
    }
    var ea = dist[to.e.a.i] + to.s, eb = dist[to.e.b.i] + to.e.len - to.s, endN = ea <= eb ? to.e.a : to.e.b, chain = [], n = endN;
    while (n && via[n.i] && !(prev[n.i] == null)) { chain.unshift({ e: via[n.i], to: n }); n = nodes[prev[n.i]]; }
    var segs = [], startN = n;
    if (startN) segs.push({ e: from.e, s0: from.s, s1: startN === from.e.a ? 0 : from.e.len });
    chain.forEach(function (c) { segs.push({ e: c.e, s0: c.to === c.e.a ? c.e.len : 0, s1: c.to === c.e.a ? 0 : c.e.len }); });
    segs.push({ e: to.e, s0: endN === to.e.a ? 0 : to.e.len, s1: to.s });
    return segs.filter(function (g) { return Math.abs(g.s1 - g.s0) > .01; });
  }
  function routeLen(segs) { var l = 0; for (var i = 0; i < segs.length; i++) l += Math.abs(segs[i].s1 - segs[i].s0); return l; }
  // move pos along segs by d; returns the distance left over (0 unless the route ran out)
  function follow(pos, segs, d) {
    while (d > 0 && segs.length) {
      var g = segs[0];
      if (pos.e !== g.e) { pos.e = g.e; pos.s = g.s0; }
      var left = Math.abs(g.s1 - pos.s);
      if (d >= left) { pos.s = g.s1; d -= left; segs.shift(); }
      else { pos.s += (g.s1 > pos.s ? 1 : -1) * d; d = 0; }
    }
    return d;
  }
  // free movement with a direction (keys or the stick): along the path that best matches it, choosing at junctions
  function steer(pos, dx, dy, d, wasDir) {
    var P = pointAt(pos.e, pos.s), dot = dx * P.tx + dy * P.ty, n = nodeOf(pos), guard = 0;
    while (d > 0 && guard++ < 6) {
      if (n) {
        var best = null, bv = .1;
        for (var i = 0; i < n.edges.length; i++) {
          var e = n.edges[i], fromA = e.a === n, q = pointAt(e, fromA ? 0 : e.len), v = (fromA ? 1 : -1) * (dx * q.tx + dy * q.ty);
          if (e === pos.e && ((fromA && pos.s <= .5) || (!fromA && pos.s >= e.len - .5))) v += .01;
          if (v > bv) { bv = v; best = { e: e, dir: fromA ? 1 : -1 }; }
        }
        if (!best) return 0;
        pos.e = best.e; pos.s = best.dir > 0 ? 0 : best.e.len; dot = best.dir;
      }
      var dir = Math.abs(dot) > (wasDir ? .04 : .2) ? (dot > 0 ? 1 : -1) : 0;
      if (!dir) return 0;
      var room = dir > 0 ? pos.e.len - pos.s : pos.s;
      if (d < room) { pos.s += dir * d; return dir; }
      pos.s = dir > 0 ? pos.e.len : 0; d -= room;
      n = dir > 0 ? pos.e.b : pos.e.a;
      if (n.edges.length < 2) return dir;      // the end of a spur: a door, the gate
    }
    return 1;
  }

  /* ------------------------------------------------------------------ looks: day and night, and the mood of the class (trust band) */
  var MOOD = { high: 1, mid: 1, low: 1 };
  function palette(day) {
    return day ? {
      ground: '#5B7646', ground2: '#536D40', path: '#CEC4AC', edge: '#9F957D', joint: 'rgba(120,108,84,.38)', plaza: '#D8CFB8',
      tree: '#2E5530', treeHi: '#4F7F44', treeLo: '#223F24', shadow: 'rgba(16,26,8,.30)', water: '#3C7896', water2: '#5B98B4',
      ink: '#14181F', plate: 'rgba(16,20,26,.88)', plateText: '#F1ECE0', lamp: 0, rim: 'rgba(255,255,255,.55)'
    } : {
      ground: '#0D1812', ground2: '#101E16', path: '#34322D', edge: '#1B1A17', joint: 'rgba(0,0,0,.42)', plaza: '#3A3832',
      tree: '#10291B', treeHi: '#1D3E2A', treeLo: '#0A1D13', shadow: 'rgba(0,0,0,.42)', water: '#0A1F2E', water2: '#123247',
      ink: '#07090D', plate: 'rgba(7,9,13,.9)', plateText: '#E9E4D8', lamp: 1, rim: 'rgba(217,212,199,.55)'
    };
  }
  function moodLook(day, mood) {
    if (day) return mood === 'high' ? { tint: 'rgba(255,196,110,.10)', op: 'soft-light', lamp: 0, vig: .22, off: 0 } :
      mood === 'low' ? { tint: 'rgba(70,82,104,.34)', op: 'source-over', lamp: 0, vig: .42, off: 0 } : { tint: '', lamp: 0, vig: .28, off: 0 };
    return mood === 'high' ? { tint: 'rgba(255,170,90,.05)', op: 'source-over', lamp: 1, vig: .34, off: 0 } :
      mood === 'low' ? { tint: 'rgba(24,36,70,.30)', op: 'source-over', lamp: .55, vig: .56, off: 3 } : { tint: 'rgba(16,26,46,.12)', op: 'source-over', lamp: .82, vig: .44, off: 0 };
  }
  var SUIT_COL = { diamond: '#E0A33A', heart: '#D9534F', spade: '#6F8FB8', club: '#4FA36B' };

  // things that stay put on one map: lamps, trees, the lake. Seeded by the scene, so every screen draws the same campus.
  var DRESS = {}, DRESSN = 0;
  function dressing(map) {
    if (map.dress) return map.dress;
    var dkey = map.id + '|' + map.cards.map(function (c) { return c.id; }).join(',') + '|' + (map.exit ? 1 : 0);
    if (DRESS[dkey]) return (map.dress = DRESS[dkey]);
    var R = rng(hash(map.id + ':dress')), E = map.edges, lamps = [], trees = [], i, k;
    var bbs = E.map(function (e) {
      var b = [1e9, 1e9, -1e9, -1e9];
      for (var j = 0; j < e.pts.length; j += 2) { b[0] = Math.min(b[0], e.pts[j]); b[1] = Math.min(b[1], e.pts[j + 1]); b[2] = Math.max(b[2], e.pts[j]); b[3] = Math.max(b[3], e.pts[j + 1]); }
      return [b[0] - 64, b[1] - 64, b[2] + 64, b[3] + 64];
    });
    function distPath(x, y) {
      var bd = 1e9;
      for (var a = 0; a < E.length; a++) {
        var bb = bbs[a];
        if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) continue;     // too far from this path to matter
        var p = E[a].pts;
        for (var j = 0; j + 3 < p.length; j += 2) {
          var ax = p[j], ay = p[j + 1], dx = p[j + 2] - ax, dy = p[j + 3] - ay, l2 = dx * dx + dy * dy || 1e-6;
          var t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), qx = ax + dx * t - x, qy = ay + dy * t - y, d = qx * qx + qy * qy;
          if (d < bd) bd = d;
        }
      }
      var g = map.out, ex = map.exit; // the stretch past the gate
      if (ex && g) {
        var dx2 = g.x - ex.x, dy2 = g.y - ex.y, l22 = dx2 * dx2 + dy2 * dy2, t2 = clamp(((x - ex.x) * dx2 + (y - ex.y) * dy2) / l22, 0, 1);
        bd = Math.min(bd, Math.pow(ex.x + dx2 * t2 - x, 2) + Math.pow(ex.y + dy2 * t2 - y, 2));
      }
      return Math.sqrt(bd);
    }
    function inCard(x, y, m) {
      for (var c = 0; c < map.cards.length; c++) {
        var it = map.cards[c], h = it.size / 2;
        if (x > it.x - h - m && x < it.x + h + m && y > it.y - h - 22 - m && y < it.doorY + m) return true;
      }
      return false;
    }
    var hub = map.hub, lake = { x: 165, y: hub.y + 34, rx: 128, ry: 58 };
    if (distPath(lake.x, lake.y) < lake.ry + 40 || distPath(lake.x + lake.rx * .7, lake.y) < 50) lake = null;
    var bx = map.box;
    for (var gy = bx.y0 - 200; gy < bx.y1 + 210; gy += 44) for (var gx = -330; gx < 1330; gx += 44) {
      var x = gx + (R() - .5) * 34, y = gy + (R() - .5) * 34, r = 13 + R() * 15;
      if (R() < .2) continue;
      if (distPath(x, y) < r + 26) continue;
      if (inCard(x, y, r + 10)) continue;
      if (Math.hypot(x - hub.x, y - hub.y) < 96 + r) continue;
      if (map.exit && Math.hypot(x - map.exit.x, y - map.exit.y) < 64 + r) continue;
      if (lake && Math.pow((x - lake.x) / (lake.rx + r + 8), 2) + Math.pow((y - lake.y) / (lake.ry + r + 8), 2) < 1) continue;
      var clueHit = false;
      for (k = 0; k < map.items.length; k++) { var cl = map.items[k]; if (cl.type === 'clue' && Math.hypot(x - cl.x, y - cl.y) < r + 30) clueHit = true; }
      if (clueHit) continue;
      trees.push({ x: x, y: y, r: r, s: R() });
    }
    trees.sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < E.length; i++) {
      var e = E[i], step = e.kind === 'spur' ? 120 : 112, n = Math.floor(e.len / step);
      for (k = 1; k <= n; k++) {
        var s = e.len * k / (n + 1), q = pointAt(e, s), side = (i + k) % 2 ? 1 : -1, w = e.kind === 'spur' ? 22 : 26;
        var lx = q.x - q.ty * w * side, ly = q.y + q.tx * w * side;
        if (inCard(lx, ly, 6)) continue;
        lamps.push({ x: lx, y: ly, s: R(), i: lamps.length });
      }
    }
    map.dress = { lamps: lamps, trees: trees, lake: lake };
    if (++DRESSN > 24) { DRESS = {}; DRESSN = 1; }
    DRESS[dkey] = map.dress;
    return map.dress;
  }
  function treeSprite(r, pal, day, k) {
    var kq = Math.round(k * 8) / 8 || .125, rq = Math.round(r / 2) * 2;
    return cached('tree|' + day + '|' + rq + '|' + kq, function () {
      var S = Math.ceil((rq * 2 + 8) * kq), c = canvasOf(S, S), g = c.getContext('2d'), m = S / 2;
      g.translate(m, m); g.scale(kq, kq);
      var gr = g.createRadialGradient(-rq * .3, -rq * .35, rq * .1, 0, 0, rq);
      gr.addColorStop(0, pal.treeHi); gr.addColorStop(.7, pal.tree); gr.addColorStop(1, pal.treeLo);
      g.fillStyle = gr;
      g.beginPath();
      for (var a = 0; a <= 12; a++) {
        var ang = a / 12 * TAU, rr2 = rq * (.86 + .14 * Math.sin(a * 2.7 + rq));
        if (a === 0) g.moveTo(Math.cos(ang) * rr2, Math.sin(ang) * rr2); else g.lineTo(Math.cos(ang) * rr2, Math.sin(ang) * rr2);
      }
      g.closePath(); g.fill();
      g.strokeStyle = day ? 'rgba(20,40,16,.5)' : 'rgba(0,0,0,.5)'; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = day ? 'rgba(255,255,220,.10)' : 'rgba(200,230,210,.05)';
      g.beginPath(); g.arc(-rq * .28, -rq * .3, rq * .38, 0, TAU); g.fill();
      return c;
    });
  }
  function fitText(g, s, maxW, px, weight, fam) {
    var size = px;
    g.font = weight + ' ' + size + 'px ' + fam;
    while (size > 7 && textW(g, s) > maxW) { size -= 1; g.font = weight + ' ' + size + 'px ' + fam; }
    return size;
  }
  // text running clockwise round a circle, centred on the top, letters upright to the ring
  function ringText(g, txt, cx, cy, r, px, color) {
    g.save(); g.font = '700 ' + px + 'px ' + SERIF; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    var n = txt.length, step = TAU / n;
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (i + .5) * step;
      g.save(); g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.rotate(a + Math.PI / 2); g.fillText(txt[i], 0, 0); g.restore();
    }
    g.restore();
  }
  function plate(g, txt, x, y, px, pal, o) {
    o = o || {};
    g.font = (o.weight || '800') + ' ' + px + 'px ' + (o.fam || MONO);
    var w = textW(g, txt) + px * 1.1, h = px * 1.75;
    g.fillStyle = o.bg || pal.plate; rr(g, x - w / 2, y - h / 2, w, h, px * .3); g.fill();
    if (o.line !== false) { g.strokeStyle = o.line || 'rgba(217,212,199,.28)'; g.lineWidth = Math.max(1, px * .08); g.stroke(); }
    g.fillStyle = o.color || pal.plateText; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, x, y + px * .06);
    return w;
  }
  // a picture for an option with no art yet: its suit, big, on a tinted tile
  function pictogram(g, x, y, size, it) {
    var op = it.option || {}, col = SUIT_COL[op.suit] || '#8A8F99', h = size / 2;
    var gr = g.createLinearGradient(x - h, y - h, x + h, y + h);
    gr.addColorStop(0, hexA(col, .55)); gr.addColorStop(1, 'rgba(14,18,26,.95)');
    g.fillStyle = '#141922'; g.fillRect(x - h, y - h, size, size);
    g.fillStyle = gr; g.fillRect(x - h, y - h, size, size);
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = size * .012;
    for (var i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(x - h + (i + 4) * size / 8, y - h); g.lineTo(x - h, y - h + (i + 4) * size / 8); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.88)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 ' + Math.round(size * .42) + 'px ' + SANS; g.fillText(suitSym(op.suit) || '?', x, y - size * .02);
  }
  function drawPicture(g, x, y, size, it) {
    var img = it.type === 'option' ? optionPicture(it.id) : null, h = size / 2, vg = it.type === 'option' ? vignetteOf(it.activity) : null;
    g.save(); rr(g, x - h, y - h, size, size, size * .06); g.clip();
    if (vg) {
      // whole pixels: the scene's height a whole number of device pixels per pixel, cropped at the sides
      var tf = g.getTransform ? g.getTransform() : null, kd = tf ? Math.abs(tf.a) || 1 : 1, n = Math.max(1, Math.ceil(size * kd / vg.height));
      var vh = vg.height * n / kd, vw = vg.width * n / kd, sm = g.imageSmoothingEnabled;
      g.imageSmoothingEnabled = false; g.drawImage(vg, x - vw / 2, y - vh / 2, vw, vh); g.imageSmoothingEnabled = sm;
    } else if (img) {
      var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, sc = Math.max(size / iw, size / ih);
      g.drawImage(img, x - iw * sc / 2, y - ih * sc / 2, iw * sc, ih * sc);
    } else pictogram(g, x, y, size, it);
    g.restore();
    return !!img;
  }
  function whoTag(it) { return it.who === 'placed' ? 'for placed teams' : it.who === 'unplaced' ? 'still interviewing' : 'not for your team'; }
  function whoLines(it) { return it.who === 'placed' ? ['for placed', 'teams'] : it.who === 'unplaced' ? ['still', 'interviewing'] : ['not for', 'your team']; }
  // lab: the least label size in map units (0: as designed); signMax: how wide the place sign may run. Returns the
  // smallest label size it used (the place name, or the tag on a locked card), in map units.
  function drawCard(g, it, pal, day, look, lab, signMax) {
    var x = it.x, y = it.y, size = it.size, h = size / 2, sy = y + h + 4, op = it.option || {}, used = Infinity;
    lab = lab || 0;
    // the landing in front of the door, and its light
    g.fillStyle = pal.plaza; g.beginPath(); g.ellipse(x, it.doorY - 4, 30, 14, 0, 0, TAU); g.fill();
    g.strokeStyle = pal.edge; g.lineWidth = 1.5; g.stroke();
    if (!day && !it.locked) {
      var sp = sprites().warm; g.globalAlpha = .34 * (look.lamp || .6); g.globalCompositeOperation = 'lighter';
      g.drawImage(sp, x - 70, y + h - 6, 140, 74); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    // the place sign: as designed, or for a phone larger, running wider than the card or onto a second line if it must
    var place = String(it.place || '').toUpperCase(), fs = Math.max(Math.round(SIGN * .46), lab), sw = size, sh = SIGN, lines = place ? [place] : [];
    if (place && lab) {
      var maxW = Math.max(size, signMax || size);
      g.font = '800 ' + fs + 'px ' + MONO;
      if (textW(g, place) + 22 > maxW && place.indexOf(' ') > 0) {
        var best = null;
        for (var ci = 1; ci < place.length - 1; ci++) if (place.charAt(ci) === ' ') {
          var l1 = place.slice(0, ci), l2 = place.slice(ci + 1), ww = Math.max(textW(g, l1), textW(g, l2));
          if (!best || ww < best.w) best = { a: l1, b: l2, w: ww };
        }
        lines = [best.a, best.b]; sh = Math.max(SIGN, Math.round(fs * 2.25 + 6)); sw = clamp(best.w + 22, size, maxW);
      } else sw = clamp(textW(g, place) + 22, size, maxW);
    }
    // shadow, picture, frame
    g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 16; g.shadowOffsetY = 7;
    g.fillStyle = '#0B0F16'; rr(g, x - h - 4, y - h - 4, size + 8, size + SIGN + 12, 9); g.fill();
    if (sw > size || sh > SIGN) { rr(g, x - sw / 2 - 2, sy - 2, sw + 4, sh + 4, 6); g.fill(); }
    g.restore();
    drawPicture(g, x, y, size, it);
    g.strokeStyle = 'rgba(236,232,222,.85)'; g.lineWidth = 2.2; rr(g, x - h, y - h, size, size, size * .06); g.stroke();
    // place sign
    g.fillStyle = '#0E121A'; rr(g, x - sw / 2, sy, sw, sh, 4); g.fill();
    g.strokeStyle = 'rgba(217,212,199,.22)'; g.lineWidth = 1; g.stroke();
    for (var pl = 0; pl < lines.length; pl++) {
      used = Math.min(used, fitText(g, lines[pl], sw - 12, fs, '800', MONO));
      g.fillStyle = '#E9E4D8'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(lines[pl], x, lines.length > 1 ? sy + sh / 2 + (pl - .5) * fs * 1.08 + 1 : sy + sh / 2 + 1);
    }
    // letter and suit plaque
    var tag = (op.letter ? op.letter + ' ' : '') + suitSym(op.suit), pz = Math.max(17, lab + 1);
    if (tag) plate(g, tag, x - h + 10 + pz, y - h - 2, pz, pal, { bg: '#0B0F16', line: 'rgba(236,232,222,.6)' });
    if (it.locked) {
      g.fillStyle = 'rgba(12,14,18,.66)'; rr(g, x - h, y - h, size, size + 4, size * .06); g.fill(); rr(g, x - sw / 2, sy, sw, sh, 4); g.fill();
      g.strokeStyle = 'rgba(236,232,222,.7)'; g.lineWidth = 3;
      var lx = x, ly = y - 6 - Math.max(0, lab - 13) * .8;
      g.beginPath(); g.arc(lx, ly - 9, 9, Math.PI, 0); g.stroke();
      g.fillStyle = 'rgba(236,232,222,.8)'; rr(g, lx - 13, ly - 9, 26, 20, 3); g.fill();
      // who it is for: one line if it fits, else two
      var tz = Math.max(13, lab), one = whoTag(it), wl = [one];
      g.font = '700 ' + tz + 'px ' + SANS;
      if (textW(g, one) > size - 16) wl = whoLines(it);
      for (var li = 0; li < wl.length; li++) {
        used = Math.min(used, fitText(g, wl[li], size - 14, tz, '700', SANS));
        g.fillStyle = 'rgba(236,232,222,.86)'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(wl[li], x, y + h - 14 - (wl.length - 1 - li) * tz * 1.12);
      }
    }
    return used;
  }
  function drawClueThing(g, it, pal, day) {
    var x = it.x, y = it.y, k = it.kind;
    g.fillStyle = pal.shadow; g.beginPath(); g.ellipse(x + 3, y + 9, 15, 6, 0, 0, TAU); g.fill();
    g.lineWidth = 1.6; g.strokeStyle = pal.ink;
    if (k === 'clock') {
      g.fillStyle = '#E8E2D2'; g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 8); g.moveTo(x, y); g.lineTo(x + 6, y + 2); g.stroke();
    } else if (k === 'cooler' || k === 'vending') {
      g.fillStyle = k === 'cooler' ? '#7FB3CF' : '#B5473F'; rr(g, x - 9, y - 13, 18, 24, 3); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x - 5, y - 9, 10, 7);
    } else if (k === 'window' || k === 'board') {
      g.fillStyle = k === 'board' ? '#9C7A4E' : '#5C7896'; rr(g, x - 14, y - 11, 28, 22, 2); g.fill(); g.stroke();
      g.fillStyle = '#EEE8DA'; g.fillRect(x - 9, y - 7, 8, 9); g.fillRect(x + 2, y - 4, 7, 8);
    } else {
      g.fillStyle = '#EEE8DA'; g.save(); g.translate(x, y); g.rotate(-.12); rr(g, -10, -13, 20, 25, 2); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(20,24,30,.45)'; g.lineWidth = 1.2;
      for (var i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-6, -7 + i * 5); g.lineTo(6, -7 + i * 5); g.stroke(); }
      g.fillStyle = RED; g.beginPath(); g.arc(0, -12, 2.6, 0, TAU); g.fill(); g.restore();
    }
  }
  // the whole still part of a map at k device pixels per unit. Region: the map box plus a margin.
  // lab: the least size for labels, in map units (0: as designed); the phone's follow view asks for 12 px on screen
  function paintMap(map, k, mood, R, vig, lab) {
    lab = lab || 0;
    var minLab = Infinity;
    function noteLab(px) { if (px < minLab) minLab = px; }
    var W = Math.ceil((R.x1 - R.x0) * k), Hh = Math.ceil((R.y1 - R.y0) * k);
    var c = canvasOf(W, Hh), g = c.getContext('2d'), pal = palette(map.day), look = moodLook(map.day, mood), D = dressing(map), i, e;
    g.setTransform(k, 0, 0, k, -R.x0 * k, -R.y0 * k);
    g.fillStyle = pal.ground; g.fillRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0);
    // ground texture: soft blotches and specks
    var Rn = rng(hash(map.id + ':ground'));
    for (i = 0; i < 70; i++) {
      g.fillStyle = Rn() < .5 ? pal.ground2 : (map.day ? 'rgba(120,150,90,.16)' : 'rgba(40,70,50,.16)');
      g.beginPath(); g.ellipse(R.x0 + Rn() * (R.x1 - R.x0), R.y0 + Rn() * (R.y1 - R.y0), 30 + Rn() * 90, 20 + Rn() * 50, Rn() * 3, 0, TAU); g.fill();
    }
    g.fillStyle = map.day ? 'rgba(30,45,20,.22)' : 'rgba(150,180,160,.05)';
    for (i = 0; i < 420; i++) g.fillRect(R.x0 + Rn() * (R.x1 - R.x0), R.y0 + Rn() * (R.y1 - R.y0), 1.8, 1.8);
    // the lake
    if (D.lake) {
      var L = D.lake;
      g.fillStyle = map.day ? '#8E9F6A' : '#1B2A22'; g.beginPath(); g.ellipse(L.x, L.y, L.rx + 7, L.ry + 6, -.06, 0, TAU); g.fill();
      var wg = g.createLinearGradient(L.x, L.y - L.ry, L.x, L.y + L.ry);
      wg.addColorStop(0, pal.water2); wg.addColorStop(1, pal.water);
      g.fillStyle = wg; g.beginPath(); g.ellipse(L.x, L.y, L.rx, L.ry, -.06, 0, TAU); g.fill();
      g.strokeStyle = map.day ? 'rgba(255,255,255,.35)' : 'rgba(200,220,240,.12)'; g.lineWidth = 1.4;
      for (i = 0; i < 5; i++) { g.beginPath(); g.moveTo(L.x - 60 + i * 22, L.y - 20 + i * 9); g.lineTo(L.x - 30 + i * 22, L.y - 20 + i * 9); g.stroke(); }
    }
    // tree shadows, then paths, then trees
    var sx = map.day ? 7 : 2, sy2 = map.day ? 6 : 3;
    g.fillStyle = pal.shadow;
    g.beginPath();
    for (i = 0; i < D.trees.length; i++) {
      var t = D.trees[i];
      if (t.x < R.x0 - 40 || t.x > R.x1 + 40 || t.y < R.y0 - 40 || t.y > R.y1 + 40) continue;
      g.moveTo(t.x + sx + t.r, t.y + sy2); g.ellipse(t.x + sx, t.y + sy2, t.r * 1.02, t.r * .92, 0, 0, TAU);
    }
    g.fill();
    function stroke(pts, w, col) {
      g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(pts[0], pts[1]);
      for (var j = 2; j < pts.length; j += 2) g.lineTo(pts[j], pts[j + 1]);
      g.stroke();
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    var outPts = map.exit ? [map.exit.x, map.exit.y, (map.exit.x + map.out.x) / 2, (map.exit.y + map.out.y) / 2, map.out.x + 20, map.out.y + 1] : null;
    function widthOf(e2) { return e2.kind === 'spur' ? 22 : e2.kind === 'exit' ? 24 : 28; }
    for (i = 0; i < map.edges.length; i++) { e = map.edges[i]; stroke(e.pts, widthOf(e) + 7, pal.edge); }
    if (outPts) stroke(outPts, 31, pal.edge);
    g.fillStyle = pal.edge; g.beginPath(); g.arc(map.hub.x, map.hub.y, PLAZA_R + 6, 0, TAU); g.fill();
    for (i = 0; i < map.edges.length; i++) { e = map.edges[i]; stroke(e.pts, widthOf(e), pal.path); }
    if (outPts) stroke(outPts, 24, pal.path);
    // paving joints
    g.strokeStyle = pal.joint; g.lineWidth = 1.1; g.beginPath();
    var q = {};
    for (i = 0; i < map.edges.length; i++) {
      e = map.edges[i]; var hw = widthOf(e) / 2 - 1.5;
      for (var s = 9; s < e.len - 9; s += 13) { pointAt(e, s, q); g.moveTo(q.x - q.ty * hw, q.y + q.tx * hw); g.lineTo(q.x + q.ty * hw, q.y - q.tx * hw); }
    }
    g.stroke();
    // the spawn plaza: paving, a band with IIM CALCUTTA running round it, and a plain emblem (a lamp) at the centre
    var hb = map.hub, PR = PLAZA_R;
    g.fillStyle = pal.plaza; g.beginPath(); g.arc(hb.x, hb.y, PR, 0, TAU); g.fill();
    g.fillStyle = map.day ? 'rgba(60,52,40,.18)' : 'rgba(0,0,0,.26)'; g.beginPath(); g.arc(hb.x, hb.y, PR - 2, 0, TAU); g.arc(hb.x, hb.y, PR - 20, 0, TAU, true); g.fill();
    g.strokeStyle = pal.joint; g.lineWidth = 1.1;
    g.beginPath(); g.arc(hb.x, hb.y, PR - 20, 0, TAU); g.stroke();
    g.beginPath(); g.arc(hb.x, hb.y, 26, 0, TAU); g.stroke();
    for (i = 0; i < 20; i++) { var a = i / 20 * TAU; g.beginPath(); g.moveTo(hb.x + Math.cos(a) * 26, hb.y + Math.sin(a) * 26); g.lineTo(hb.x + Math.cos(a) * (PR - 20), hb.y + Math.sin(a) * (PR - 20)); g.stroke(); }
    ringText(g, 'IIM CALCUTTA \u00b7 IIM CALCUTTA \u00b7 ', hb.x, hb.y, PR - 11, Math.max(12, Math.round((lab || 0) * .62)), map.day ? '#3C3326' : '#E3DCCB');
    // the emblem: a lamp on a disc
    g.fillStyle = map.day ? '#8A6B3A' : '#2A2216'; g.beginPath(); g.arc(hb.x, hb.y, 17, 0, TAU); g.fill();
    g.strokeStyle = map.day ? '#5A4524' : '#C9A867'; g.lineWidth = 1.6; g.stroke();
    g.fillStyle = map.day ? '#F4E3B5' : '#E9C46A';
    g.beginPath(); g.moveTo(hb.x - 9, hb.y + 7); g.quadraticCurveTo(hb.x, hb.y + 12, hb.x + 9, hb.y + 7); g.lineTo(hb.x + 5, hb.y + 3); g.lineTo(hb.x - 5, hb.y + 3); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(hb.x, hb.y - 11); g.quadraticCurveTo(hb.x + 5, hb.y - 3, hb.x, hb.y + 1); g.quadraticCurveTo(hb.x - 5, hb.y - 3, hb.x, hb.y - 11); g.fill();
    // trees
    for (i = 0; i < D.trees.length; i++) {
      var tr = D.trees[i];
      if (tr.x < R.x0 - 40 || tr.x > R.x1 + 40 || tr.y < R.y0 - 40 || tr.y > R.y1 + 40) continue;
      var ts = treeSprite(tr.r, pal, map.day, k), tw = ts.width / (Math.round(k * 8) / 8 || .125);
      g.drawImage(ts, tr.x - tw / 2, tr.y - tw / 2, tw, tw);
    }
    // lamps, and their light at night
    for (i = 0; i < D.lamps.length; i++) {
      var lp = D.lamps[i];
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(lp.x + 1.5, lp.y + 2, 4.5, 0, TAU); g.fill();
      g.fillStyle = map.day ? '#55534C' : '#2A2925'; g.beginPath(); g.arc(lp.x, lp.y, 4.2, 0, TAU); g.fill();
      var on = !map.day && !(look.off && lp.i % look.off === 1);
      g.fillStyle = on ? '#FFE3B0' : map.day ? '#D8D2C2' : '#5A574F'; g.beginPath(); g.arc(lp.x, lp.y, 2.1, 0, TAU); g.fill();
    }
    if (!map.day && look.lamp) {
      g.globalCompositeOperation = 'lighter';
      var wsp = sprites().warm;
      for (i = 0; i < D.lamps.length; i++) {
        var lq = D.lamps[i];
        if (look.off && lq.i % look.off === 1) continue;
        g.globalAlpha = .2 * look.lamp; g.drawImage(wsp, lq.x - 66, lq.y - 50, 132, 100);
      }
      g.globalAlpha = .07 * look.lamp; g.drawImage(wsp, hb.x - 130, hb.y - 100, 260, 200);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    // the gate: two pillars, a bar, and its sign
    var ex = map.exit;
    if (ex) {
      g.fillStyle = map.day ? '#B9AE96' : '#4A463D'; g.strokeStyle = pal.ink; g.lineWidth = 1.6;
      [-1, 1].forEach(function (sd) { g.fillRect(ex.x + 26 - 9, ex.y + sd * 25 - 9, 18, 18); g.strokeRect(ex.x + 26 - 9, ex.y + sd * 25 - 9, 18, 18); });
      g.strokeStyle = map.day ? 'rgba(40,36,30,.6)' : 'rgba(217,212,199,.4)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(ex.x + 26, ex.y - 16); g.lineTo(ex.x + 26, ex.y + 16); g.stroke();
      plate(g, String(ex.place || 'Main gate').toUpperCase(), ex.x - 8, ex.y - 50 - Math.max(0, lab - 14) * .5, Math.max(14, lab), pal, { bg: '#7A2416', line: 'rgba(255,220,200,.5)', color: '#FFF1E8' });
    }
    // clues, branch signs, the hub's name
    for (i = 0; i < map.items.length; i++) if (map.items[i].type === 'clue') drawClueThing(g, map.items[i], pal, map.day);
    map.branches.forEach(function (b) {
      if (!b.label || !b.main) return;
      var p2 = pointAt(b.main, Math.max(b.main.len * .45, b.main.len - 95)), side = b.node.x < map.hub.x - 5 ? -1 : b.node.x > map.hub.x + 5 ? 1 : 1;
      var nx = -p2.ty, ny = p2.tx;
      if (nx * side < 0) { nx = -nx; ny = -ny; }
      var bl = Math.max(12, Math.round(lab * .92));
      plate(g, b.label, p2.x + nx * (44 + bl), p2.y + ny * (44 + bl * .5), bl, pal, { weight: '700', bg: 'rgba(7,9,13,.74)' });
    });
    plate(g, String(hb.place || '').toUpperCase(), hb.x, hb.y + PLAZA_R + 20 + Math.max(0, lab - 14) * .5, Math.max(14, lab), pal);
    // cards; a place sign may run wider than its card, short of the next card in its row
    for (i = 0; i < map.cards.length; i++) {
      var cd = map.cards[i], gap = Infinity;
      for (e = 0; e < map.cards.length; e++) if (e !== i && Math.abs(map.cards[e].y - cd.y) < 1) gap = Math.min(gap, Math.abs(map.cards[e].x - cd.x));
      noteLab(drawCard(g, cd, pal, map.day, look, lab, isFinite(gap) ? gap - 18 : cd.size + 120));
    }
    // mood: a tint and a vignette over everything
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (look.tint) { g.globalCompositeOperation = look.op || 'source-over'; g.fillStyle = look.tint; g.fillRect(0, 0, W, Hh); g.globalCompositeOperation = 'source-over'; }
    if (!vig) {
      var gc = pal.ground, F = Math.round(80 * k), sides = [[0, 0, W, F, 0, 0, 0, F], [0, Hh - F, W, F, 0, Hh, 0, Hh - F], [0, 0, F, Hh, 0, 0, F, 0], [W - F, 0, F, Hh, W, 0, W - F, 0]];
      sides.forEach(function (q2) {
        var lg = g.createLinearGradient(q2[4], q2[5], q2[6], q2[7]);
        lg.addColorStop(0, gc); lg.addColorStop(1, hexA(gc, 0));
        g.fillStyle = lg; g.fillRect(q2[0], q2[1], q2[2], q2[3]);
      });
    }
    if (vig) {
      var vg = g.createRadialGradient(W / 2, Hh * .55, Math.min(W, Hh) * .35, W / 2, Hh * .55, Math.max(W, Hh) * .72);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,' + look.vig + ')');
      g.fillStyle = vg; g.fillRect(0, 0, W, Hh);
    }
    return { c: c, x0: R.x0, y0: R.y0, k: k, minLabel: isFinite(minLab) ? minLab : 0 };
  }
  function picsLoaded(map) { var n = 0; for (var i = 0; i < map.cards.length; i++) if (optionPicture(map.cards[i].id)) n++; return n; }
  var STATIC = {}, SKEYS = [];
  function staticFor(map, k, mood, R, vig, lab) {
    var kq = Math.round(k * 1000) / 1000, locks = map.cards.map(function (c) { return c.locked ? 1 : 0; }).join('');
    var lets = map.cards.map(function (c) { return (c.option && c.option.letter) || ''; }).join('');
    var rk = [R.x0, R.y0, R.x1, R.y1].map(Math.round).join(',');
    var key = map.id + '|' + kq + '|' + mood + '|' + rk + '|' + (vig ? 1 : 0) + '|' + locks + '|' + lets + '|' + picsLoaded(map) + '|' + (lab || 0) + (spritesApi() ? '|px' : ''), v = STATIC[key];
    if (v) { if (SKEYS[SKEYS.length - 1] !== key) { SKEYS.splice(SKEYS.indexOf(key), 1); SKEYS.push(key); } return v; }
    v = STATIC[key] = paintMap(map, kq, mood, R, vig, lab); SKEYS.push(key);
    while (SKEYS.length > 5) { var old = STATIC[SKEYS[0]]; if (old && old.c) { old.c.width = old.c.height = 1; } delete STATIC[SKEYS.shift()]; }
    return v;
  }

  /* ------------------------------------------------------------------ characters: each team's animal, as a paper puppet */
  function teamLook(id, extra) {
    var t = teamById(id) || {}, x = extra || {};
    return { id: id, color: x.color || t.color || '#BFB8A8', emoji: x.emoji || t.emoji || '', name: x.name || t.name || String(id || '') };
  }
  /* DZSprites (sprites.js), when the page loads it: pixel animals in 8 directions and a pixel scene per activity. Without
     it everything below falls back to the pictures and tokens. dir 0-7 = S, SE, E, NE, N, NW, W, SW; step 0-3. */
  function spritesApi() { var S = root.DZSprites; return S && typeof S.frame === 'function' ? S : null; }
  function dirOf(vx, vy, was, min) {
    if (vx * vx + vy * vy < (min == null ? 64 : min)) return was || 0;
    return (Math.round((Math.PI / 2 - Math.atan2(vy, vx)) / (Math.PI / 4)) % 8 + 8) % 8;
  }
  function stepOf(ph) { return ((Math.floor(ph * 4 / TAU) % 4) + 4) % 4; }
  function pixFrame(team, dir, step, acc) {
    var S = spritesApi(); if (!S || team == null) return null;
    try { var f = S.frame(team, dir || 0, step || 0, acc || 'none'); return f && f.width && f.height ? f : null; } catch (e) { return null; }
  }
  // a pixel frame with its feet at (X, Y), at the whole-number scale nearest hp device pixels tall; returns its height
  function drawPix(g, f, X, Y, hp, al) {
    var n = Math.max(1, Math.round(hp / f.height)), w = f.width * n, h = f.height * n, sm = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = false; g.globalAlpha = al == null ? 1 : al;
    g.drawImage(f, Math.round(X - w / 2), Math.round(Y - h), w, h);
    g.imageSmoothingEnabled = sm; g.globalAlpha = 1;
    return h;
  }
  function vignetteOf(activity) {
    var S = spritesApi(); if (!S || !activity || typeof S.vignette !== 'function') return null;
    try { var v = S.vignette(activity, 0); return v && v.width && v.height ? v : null; } catch (e) { return null; }
  }
  // every animal frame, built 24 at a time in idle time, so a walker never waits on one being built mid-frame
  var pixWarm = false;
  function warmPix() {
    var S = spritesApi(); if (!S || pixWarm) return; pixWarm = true;
    var accs = (S.ACCESSORIES && S.ACCESSORIES.length ? S.ACCESSORIES : [{ id: 'none' }]).map(function (a) { return a.id; }), q = [];
    teamsOf().forEach(function (tm) { accs.forEach(function (ac) { for (var d = 0; d < 8; d++) for (var k = 0; k < 4; k++) q.push([tm.id, d, k, ac]); }); });
    var i = 0;
    (function next() {
      if (i >= q.length) return;
      idleSlice(function () { for (var end = Math.min(q.length, i + 24); i < end; i++) { try { S.frame(q[i][0], q[i][1], q[i][2], q[i][3]); } catch (e) { /* skip it */ } } next(); });
    })();
  }
  function doingOf(activity) { var A = (root.DZContent || {}).activities, a = A && activity && A[activity]; return (a && a.doing) || ''; }
  // over a place someone is in, what they are doing there (from the activity), on a dark plate across the picture's top
  function doingPlate(g, it, k, ox, oy, px) {
    var txt = doingOf(it.activity); if (!txt) return;
    g.setTransform(k, 0, 0, k, ox, oy);
    var m = meas(); m.font = '700 ' + px + 'px ' + SANS;
    var ls = wrapLines(m, txt, Math.max(it.size * 1.3, px * 8), 2), lh = px * 1.15, w = 0, i;
    for (i = 0; i < ls.length; i++) w = Math.max(w, m.measureText(ls[i]).width);
    var bw = w + px * 1.1, bh = ls.length * lh + px * .6, x0 = it.x - bw / 2, y0 = it.y - it.size / 2 + 6;
    g.fillStyle = 'rgba(7,9,13,.82)'; rr(g, x0, y0, bw, bh, px * .35); g.fill();
    g.fillStyle = '#F2EEE6'; g.font = '700 ' + px + 'px ' + SANS; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (i = 0; i < ls.length; i++) g.fillText(ls[i], it.x, y0 + px * .3 + lh * (i + .5));
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // the team's character, hp device pixels tall: its picture once loaded, else a token with the team's emoji
  function charFor(look, hp) {
    var img = teamPicture(look.id), hq = Math.max(10, Math.round(hp / 2) * 2);
    return cached('char|' + look.id + '|' + look.color + '|' + hq + '|' + (img ? 1 : 0), function () {
      if (img) {
        var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, w = Math.max(2, Math.ceil(hq * iw / ih));
        var c = canvasOf(w, hq), g = c.getContext('2d');
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, w, hq);
        c.art = true;
        return c;
      }
      var k = hq / 80, c2 = canvasOf(Math.ceil(64 * k), hq), g2 = c2.getContext('2d');
      g2.scale(k, k); g2.translate(32, 44);
      g2.fillStyle = look.color; g2.beginPath(); g2.arc(0, 0, 25, 0, TAU); g2.fill();
      g2.lineWidth = 3; g2.strokeStyle = 'rgba(7,9,13,.88)'; g2.stroke();
      g2.fillStyle = look.color; g2.beginPath(); g2.moveTo(-9, 22); g2.lineTo(0, 35); g2.lineTo(9, 22); g2.closePath(); g2.fill(); g2.stroke();
      g2.lineWidth = 1.6; g2.strokeStyle = 'rgba(255,255,255,.5)'; g2.beginPath(); g2.arc(0, 0, 21, Math.PI * 1.1, Math.PI * 1.65); g2.stroke();
      g2.textAlign = 'center'; g2.textBaseline = 'middle';
      if (look.emoji) { g2.font = '28px ' + EMOJI; g2.fillText(look.emoji, 0, 1.5); }
      else { g2.font = '800 24px ' + SANS; g2.fillStyle = 'rgba(7,9,13,.9)'; g2.fillText((look.name || '?').replace(/^Team\s+/i, '').charAt(0).toUpperCase(), 0, 1.5); }
      return c2;
    });
  }
  // device-pixel drawing. X, Y: the feet. fx: -1..1, the facing, passing through zero while turning.
  function puppet(g, spr, X, Y, sc, fx, ph, amp, breath, alpha) {
    var hop = Math.abs(Math.sin(ph)), lift = hop * amp * spr.height * .09;
    var sy = sc * (1 - (1 - hop) * .08 * amp + hop * .03 * amp + breath), sx = sc * (1 + (1 - hop) * .05 * amp) * (Math.abs(fx) < .08 ? (fx < 0 ? -.08 : .08) : fx);
    var tilt = Math.sin(ph) * amp * .1, c = Math.cos(tilt), s = Math.sin(tilt);
    g.globalAlpha = alpha;
    g.setTransform(c * sx, s * sx, -s * sy, c * sy, X, Y - lift);
    g.drawImage(spr, -spr.width / 2, -spr.height);
  }
  function ring(g, color, X, Y, w, alpha) {
    g.globalAlpha = alpha; g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(ringFor(color), X - w / 2, Y - w / 4, w, w / 2);
  }
  // a speech bubble with one glyph, popping in. Device pixels; sc: pixels per bubble unit. False once it is over.
  function bubble(g, X, Y, glyph, t, sc) {
    if (!(t >= 0) || t > EMOTE_MS) return false;
    var p = backOut(Math.min(1, t / 220)), out = t > EMOTE_MS - 320 ? (t - EMOTE_MS + 320) / 320 : 0, s = sc * (.35 + .65 * p);
    g.setTransform(s, 0, 0, s, X, Y - out * 8 * sc); g.globalAlpha = 1 - out;
    g.font = '22px ' + EMOJI; g.textAlign = 'center'; g.textBaseline = 'middle';
    var w = Math.max(34, textW(g, glyph) + 16);
    rr(g, -w / 2, -34, w, 29, 10); g.fillStyle = '#F2EEE6'; g.fill();
    g.beginPath(); g.moveTo(-6, -6); g.lineTo(0, 1); g.lineTo(6, -6); g.closePath(); g.fill();
    g.fillStyle = '#0B0F16'; g.fillText(glyph, 0, -19);
    g.globalAlpha = 1;
    return true;
  }
  /* corridor talk: a canned line said on the map. The body (cream paper, a border in the speaker's team colour, at most
     two lines, on a phone the speaker's face at the left) is painted once into its own canvas; the tail is drawn each
     frame, since it follows the speaker. Device pixels throughout. */
  var TALK_MS = 3500, TALK_TO_MS = 1500, SAY_MS = 2500, HEARD_MS = 3000, TALK_MAX = 10, PAPER = '#F2EEE6', INK = '#0B0F16';
  var MEAS = null, BANG = {}, BANGN = 0;
  function meas() { return MEAS || (MEAS = canvasOf(4, 4).getContext('2d')); }
  function wrapLines(g, text, maxW, n) {
    var words = String(text).split(/\s+/).filter(Boolean), lines = [], cur = '', cut = false;
    for (var i = 0; i < words.length; i++) {
      var s = cur ? cur + ' ' + words[i] : words[i];
      if (!cur || g.measureText(s).width <= maxW) { cur = s; continue; }
      if (lines.length === n - 1) { cut = true; break; }
      lines.push(cur); cur = words[i];
    }
    if (cur) lines.push(cur);
    for (var j = 0; j < lines.length; j++) {
      var L = lines[j];
      if (!((cut && j === lines.length - 1) || g.measureText(L).width > maxW)) continue;
      while (L.length > 1 && g.measureText(L + '\u2026').width > maxW) L = L.slice(0, -1);
      lines[j] = L.replace(/\s+$/, '') + '\u2026';
    }
    return lines;
  }
  // face: a character canvas from charFor, shown cropped to its head in a circle at the left
  function talkCard(text, px, maxW, color, face) {
    var m = meas(), font = '600 ' + px + 'px ' + SANS;
    m.font = font;
    var lines = wrapLines(m, text, maxW, 2), lh = Math.round(px * 1.2), padX = Math.round(px * .62), padY = Math.round(px * .4);
    var bw = Math.max(2, Math.round(px * .12)), tw = 0, i;
    for (i = 0; i < lines.length; i++) tw = Math.max(tw, m.measureText(lines[i]).width);
    var fd = face ? Math.round(lh * 1.75) : 0, gap = face ? Math.round(px * .45) : 0;
    var w = Math.ceil(tw + padX * 2 + fd + gap), h = Math.ceil(Math.max(lines.length * lh, fd) + padY * 2), r = Math.min(h / 2, Math.round(px * .75));
    var c = canvasOf(w + bw * 2, h + bw * 2), g = c.getContext('2d');
    g.translate(bw, bw);
    rr(g, 0, 0, w, h, r); g.fillStyle = PAPER; g.fill(); g.lineWidth = bw; g.strokeStyle = color; g.stroke();
    if (face) {
      var fr = fd / 2, fx = padX * .7 + fr, fy = h / 2, sw, sx, sy;
      if (face.art) { sw = Math.min(face.width, face.height * .44); sx = (face.width - sw) / 2; sy = 0; }
      else { sw = face.width * 50 / 64; sx = face.width * 7 / 64; sy = face.height * 19 / 80; }
      g.save(); g.beginPath(); g.arc(fx, fy, fr, 0, TAU); g.fillStyle = 'rgba(11,15,22,.08)'; g.fill(); g.clip();
      g.drawImage(face, sx, sy, sw, sw, fx - fr, fy - fr, fd, fd); g.restore();
      g.beginPath(); g.arc(fx, fy, fr, 0, TAU); g.lineWidth = Math.max(1.5, bw * .8); g.strokeStyle = color; g.stroke();
      padX = Math.round(padX * .7);
    }
    g.fillStyle = INK; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    var cx = padX + fd + gap + tw / 2, y0 = h / 2 - (lines.length - 1) * lh / 2 + px * .04, tl = [], nch = 0;
    for (i = 0; i < lines.length; i++) {
      g.fillText(lines[i], cx, y0 + i * lh);
      var lw = m.measureText(lines[i]).width;   // where each line sits on the card, for typing it out
      tl.push({ x0: bw + cx - lw / 2 - 1, x1: bw + cx + lw / 2 + 2, y: bw + y0 + i * lh - lh / 2, n: lines[i].length });
      nch += lines[i].length;
    }
    return { c: c, w: w, h: h, bw: bw, r: r, px: px, lines: lines.length, tl: tl, nch: nch, lh: lh, tcx: bw + cx, tcy: bw + h / 2 };
  }
  /* a bubble drawn around its speaker's head, which is the transform's origin (so a pop scales it out of the head).
     rx, ry: the top-left of the card's canvas from the head. The tail is a short wedge from the body's bottom edge (top
     edge if the body sits below the head) toward the head, then a thin line the rest of the way; talkTail returns where
     it joins the body, and talkBody opens the border there. Tails go first for every bubble, so bodies cover them. */
  function talkTail(g, card, rx, ry, color) {
    var bw = card.bw, x0 = rx + bw, y0 = ry + bw, x1 = x0 + card.w, y1 = y0 + card.h, tw = Math.max(5, card.px * .3);
    var top = y0 >= 0, by = top ? y0 : y1, lim0 = x0 + card.r + tw, lim1 = x1 - card.r - tw;
    var bx = lim1 > lim0 ? clamp(0, lim0, lim1) : (x0 + x1) / 2, dist = Math.hypot(bx, by);
    if (dist < 2) return null;
    var stub = Math.min(dist, card.px * .85), ux = -bx / dist, uy = -by / dist, tx = bx + ux * stub, ty = by + uy * stub, inset = top ? bw : -bw;
    g.beginPath(); g.moveTo(bx - tw, by + inset); g.lineTo(tx, ty); g.lineTo(bx + tw, by + inset); g.closePath();
    g.fillStyle = PAPER; g.fill(); g.lineWidth = bw; g.strokeStyle = color; g.lineJoin = 'round'; g.stroke();
    if (dist > stub + 2) { g.lineWidth = Math.max(1.5, bw * .55); g.beginPath(); g.moveTo(tx, ty); g.lineTo(0, 0); g.stroke(); }
    return { bx: bx, by: by, tw: tw };
  }
  /* age: how long the bubble has been up (ms; undefined: show it all). For TYPE_DOTS ms three dots pulse where the text
     goes, then the text types out at TYPE_CHAR ms a letter: what is not typed yet is covered with paper. */
  var TYPE_DOTS = 500, TYPE_CHAR = 28;
  function talkBody(g, card, rx, ry, join, age) {
    g.drawImage(card.c, rx, ry);
    if (join) { var bw = card.bw; g.fillStyle = PAPER; g.fillRect(join.bx - join.tw + bw * 1.4, join.by - bw * .9, (join.tw - bw * 1.4) * 2, bw * 1.8); }
    if (age == null || !card.tl) return;
    var left = (age - TYPE_DOTS) / TYPE_CHAR;
    if (left >= card.nch) return;
    g.fillStyle = PAPER;
    for (var i = 0; i < card.tl.length; i++) {
      var L = card.tl[i], k = clamp(left / Math.max(1, L.n), 0, 1); left -= L.n;
      if (k < 1) g.fillRect(rx + L.x0 + (L.x1 - L.x0) * k, ry + L.y, (L.x1 - L.x0) * (1 - k) + 1, card.lh);
    }
    if (age < TYPE_DOTS) {
      var ga = g.globalAlpha, dr = Math.max(2, card.px * .14), cx = rx + card.tcx, cy = ry + card.tcy;
      g.fillStyle = INK;
      for (var j = 0; j < 3; j++) {
        var ph = ((age / 460) - j * .22 + 3) % 1, up = Math.max(0, Math.sin(ph * Math.PI));
        g.globalAlpha = ga * (.35 + .65 * up);
        g.beginPath(); g.arc(cx + (j - 1) * dr * 3.1, cy - up * dr * .8, dr, 0, TAU); g.fill();
      }
      g.globalAlpha = ga;
    }
  }
  // is a w x h box at (x, y) clear of every placed box, keeping m apart? The first one in the way, or null.
  function boxHit(x, y, w, h, placed, m) {
    for (var j = 0; j < placed.length; j++) { var p = placed[j]; if (x < p.x + p.w + m && x + w + m > p.x && y < p.y + p.h + m && y + h + m > p.y) return p; }
    return null;
  }
  // the clear spot nearest (nx, ny) for a w x h box, trying beside, above and below whatever is in the way, three deep;
  // moving down costs three times as much, since below a bubble are the people
  function clearSpot(nx, ny, w, h, placed, m, W, H) {
    var cands = [[nx, ny]], best = null, bd = Infinity;
    for (var gen = 0; gen < 4 && cands.length; gen++) {
      var next = [];
      for (var i = 0; i < cands.length; i++) {
        var c = cands[i], p = boxHit(c[0], c[1], w, h, placed, m);
        if (!p) { var dy = c[1] - ny, dd = Math.abs(c[0] - nx) + (dy > 0 ? dy * 3 : -dy * 1.15); if (dd < bd) { bd = dd; best = c; } continue; }
        if (gen < 3) next.push([p.x + p.w + m, c[1]], [p.x - w - m, c[1]], [c[0], p.y - h - m], [c[0], p.y + p.h + m]);
      }
      cands = next.filter(function (q) { return q[0] >= m && q[0] + w <= W - m && q[1] >= m && q[1] + h <= H - m; });
    }
    return best;
  }
  // the "!" over whoever was spoken to: a disc in the speaker's colour
  function bangOf(color, R) {
    var k = color + '|' + R, v = BANG[k];
    if (v) return v;
    if (++BANGN > 40) { BANG = {}; BANGN = 1; }
    var c = canvasOf(R * 2 + 4, R * 2 + 4), g = c.getContext('2d');
    g.beginPath(); g.arc(R + 2, R + 2, R, 0, TAU); g.fillStyle = color; g.fill(); g.lineWidth = Math.max(1.5, R * .14); g.strokeStyle = 'rgba(7,9,13,.85)'; g.stroke();
    g.fillStyle = PAPER; g.font = '900 ' + Math.round(R * 1.4) + 'px ' + SANS; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', R + 2, R + 2 + R * .06);
    return (BANG[k] = c);
  }
  // a glint on a clue: a soft glow and a four-point sparkle. World units, transform already set.
  function glint(g, x, y, t, a) {
    var p = .5 + .5 * Math.sin(t / 300), r = 9 + 4 * p;
    g.globalAlpha = a * (.35 + .4 * p); g.globalCompositeOperation = 'lighter';
    g.drawImage(sprites().warm, x - 30, y - 30, 60, 60);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * (.6 + .4 * p);
    g.fillStyle = '#FFF4D6'; g.beginPath();
    g.moveTo(x, y - r); g.lineTo(x + 2.4, y - 2.4); g.lineTo(x + r, y); g.lineTo(x + 2.4, y + 2.4);
    g.lineTo(x, y + r); g.lineTo(x - 2.4, y + 2.4); g.lineTo(x - r, y); g.lineTo(x - 2.4, y - 2.4); g.closePath(); g.fill();
    g.globalAlpha = 1;
  }
  // who is inside a place: pips grouped by team along the bottom of its picture, and a count in a bubble at the corner
  function pips(g, it, list, t, sc) {
    var n = list.length; if (!n) return;
    var h = it.size / 2, P = Math.max(13, it.size / 9), cols = Math.max(3, Math.floor((it.size - 10) / P)), rows = Math.min(3, Math.ceil(n / cols));
    var shown = Math.min(n, cols * rows), x0 = it.x - Math.min(n, cols) * P / 2 + P / 2, yb = it.y + h - P * .75;
    g.fillStyle = 'rgba(7,9,13,.72)';
    rr(g, it.x - Math.min(n, cols) * P / 2 - 4, yb - (rows - 1) * P - P * .62, Math.min(n, cols) * P + 8, (rows - 1) * P + P * 1.24, P * .45); g.fill();
    for (var i = 0; i < shown; i++) {
      var a = list[i], c = i % cols, r2 = Math.floor(i / cols), age = t - (a.pipAt || 0), pop = age < 260 ? backOut(age / 260) : 1;
      var px = x0 + c * P, py = yb - r2 * P;
      a.pipX = px; a.pipY = py;
      g.fillStyle = a.color; g.beginPath(); g.arc(px, py, Math.max(.2, P * .36 * pop), 0, TAU); g.fill();
      g.lineWidth = 1.4; g.strokeStyle = 'rgba(7,9,13,.9)'; g.stroke();
    }
    for (; i < n; i++) { list[i].pipX = it.x + h - 10; list[i].pipY = it.y - h + 10; }
    var bx = it.x + h - 4, by = it.y - h + 4, txt = String(n);
    g.font = '800 ' + Math.round(15 * sc) / sc + 'px ' + MONO;
    var bw = Math.max(26, textW(g, txt) + 14);
    g.fillStyle = '#F2EEE6'; rr(g, bx - bw / 2, by - 13, bw, 26, 13); g.fill();
    g.strokeStyle = 'rgba(7,9,13,.8)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#0B0F16'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, bx, by + 1);
  }

  /* ------------------------------------------------------------------ the view: a canvas onto the map. fit: the whole map in the box
     (projector). Otherwise it follows a point at a zoom where the cards read (phone). */
  function MapView(canvas, map, o) {
    this.cv = canvas; this.g = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d'); this.map = map;
    this.fit = !!o.fit; this.mood = MOOD[o.mood] ? o.mood : 'mid';
    this.w = 0; this.h = 0; this.dpr = 1; this.s = 1; this.K = 1; this.f = 1; this.OX = 0; this.OY = 0; this.cx = 500; this.cy = 600; this.focusH = 0; this.fh = 0; this.topH = 0; this.lab = 0; this.minLabel = 0; this.R = null;   // focusH: panel height + margin; fh: the same, eased, as the camera frames it
  }
  MapView.prototype.resize = function (w, h, sf) {
    var d = clamp((root.devicePixelRatio || 1) * (sf || 1), 1, 2), b = this.map.box;
    w = Math.round(w); h = Math.round(h);
    if (w < 2 || h < 2) return false;
    if (w === this.w && h === this.h && d === this.dpr) return false;
    this.w = w; this.h = h; this.dpr = d;
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d);
    var bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    if (this.fit) {
      this.s = Math.min(w / bw, h / bh);
      var vw = w / this.s, vh = h / this.s, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      this.cx = cx; this.cy = cy;
      this.R = { x0: cx - vw / 2 - 12, y0: cy - vh / 2 - 12, x1: cx + vw / 2 + 12, y1: cy + vh / 2 + 12 };
    } else {
      // the phone's follow view: about 640 map units across a 390 px phone (700 on days, with two rows of cards), so the
      // plaza and three or four of the places show at once; never so far out that a character is under 28 px (62 units
      // tall) or a card under 64 px
      var two = this.map.cards.length > 6;
      this.s = clamp(two ? Math.min(w / 740, h / 620) : Math.min(w / 640, h / 560), .46, 1.3);
      this.s = Math.max(this.s, 64 / this.map.size);
      this.lab = Math.ceil(12 / this.s);   // labels painted at least this many map units tall: 12 px on screen
      var mx = Math.max(110, (w / this.s - bw) / 2 + 30), my = Math.max(150, (h / this.s - bh) / 2 + 60);
      this.R = { x0: b.x0 - mx, y0: b.y0 - my, x1: b.x1 + mx, y1: b.y1 + my };
    }
    this.K = this.s * d;
    this.place();
    return true;
  };
  MapView.prototype.clampCam = function (x, y) {
    var b = this.map.box, sf = this.s * this.f, vw = this.w / sf, vh = Math.max(60, this.h - this.fh) / sf;
    var cx = vw >= b.x1 - b.x0 + 60 ? (b.x0 + b.x1) / 2 : clamp(x, b.x0 + vw / 2 - 30, b.x1 - vw / 2 + 30);
    var cy = vh >= b.y1 - b.y0 + 40 ? (b.y0 + b.y1) / 2 : clamp(y, b.y0 + vh / 2 - 20, b.y1 - vh / 2 + 20);
    return { x: cx, y: cy };
  };
  MapView.prototype.place = function () {
    var d = this.dpr, focusY = this.fit ? this.h / 2 : (this.h - this.fh) / 2, k = this.K * this.f;
    this.OX = Math.round(this.w / 2 * d - this.cx * k); this.OY = Math.round(focusY * d - this.cy * k);
  };
  // the zoom factor that shows the whole map above the panel
  MapView.prototype.overview = function () {
    var b = this.map.box, vis = Math.max(60, this.h - this.fh - this.topH);   // below the place chip, above the panel
    return Math.min(1, Math.min(this.w / (b.x1 - b.x0 + 30), vis / (b.y1 - b.y0 + 30)) / this.s);
  };
  MapView.prototype.setMood = function (m) { if (MOOD[m]) this.mood = m; };
  MapView.prototype.base = function () {
    var g = this.g, st = staticFor(this.map, this.K, this.mood, this.R, this.fit, this.lab);
    this.minLabel = st.minLabel;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    var f = this.f, k = this.K * f, X = Math.round(st.x0 * k + this.OX), Y = Math.round(st.y0 * k + this.OY), W = st.c.width * f, H = st.c.height * f;
    if (X > 0 || Y > 0 || X + W < this.cv.width || Y + H < this.cv.height) { g.fillStyle = palette(this.map.day).ground; g.fillRect(0, 0, this.cv.width, this.cv.height); }
    if (f === 1) g.drawImage(st.c, X, Y); else g.drawImage(st.c, X, Y, W, H);
  };
  MapView.prototype.worldT = function () { var k = this.K * this.f; this.g.setTransform(k, 0, 0, k, this.OX, this.OY); };
  MapView.prototype.toWorld = function (px, py) { var d = this.dpr, k = this.K * this.f; return { x: (px * d - this.OX) / k, y: (py * d - this.OY) / k }; };
  MapView.prototype.toScreen = function (x, y) { var d = this.dpr, k = this.K * this.f; return { x: (x * k + this.OX) / d, y: (y * k + this.OY) / d }; };
  MapView.prototype.vignette = function (a) {
    var w = this.cv.width, h = this.cv.height;
    var v = cached('mvig|' + w + 'x' + h + '|' + a, function () {
      var c = canvasOf(w, h), g = c.getContext('2d'), gr = g.createRadialGradient(w / 2, h * .45, Math.min(w, h) * .3, w / 2, h * .45, Math.max(w, h) * .75);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,' + a + ')'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      return c;
    });
    this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.globalAlpha = 1; this.g.drawImage(v, 0, 0);
  };
  // a card's highlight: the place you are at, the place you voted for
  function cardMark(g, it, kind, t) {
    var h = it.size / 2, pulse = .5 + .5 * Math.sin(t / 380);
    g.lineWidth = kind === 'vote' ? 4 : 3;
    g.strokeStyle = kind === 'vote' ? '#FFD9A0' : 'rgba(255,240,210,' + (.55 + .35 * pulse) + ')';
    rr(g, it.x - h - 5, it.y - h - 5, it.size + 10, it.size + 10, it.size * .08); g.stroke();
    if (kind === 'vote') {
      var cx = it.x + h - 2, cy = it.y - h + 2;
      g.fillStyle = '#FFD9A0'; g.beginPath(); g.arc(cx, cy, 14, 0, TAU); g.fill();
      g.strokeStyle = '#0B0F16'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 6, cy); g.lineTo(cx - 1.5, cy + 5); g.lineTo(cx + 6.5, cy - 5); g.stroke();
    }
  }

  /* ------------------------------------------------------------------ DOM */
  var CSS = [
    '.dzm{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:260px;overflow:hidden;background:#07090D;color:#ECEEF1;font-family:' + SANS + ';-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;text-align:left}',
    '.dzm *{box-sizing:border-box}',
    '.dzm-stage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden}',
    '.dzm-cv{position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:none;outline:none}',
    '.dzm-chip{position:absolute;top:10px;max-width:calc(100% - 128px);padding:7px 10px;font:600 14px/1.15 ' + MONO + ';letter-spacing:.03em;color:#D9D4C7;background:rgba(7,9,13,.82);border:1px solid rgba(217,212,199,.18);border-radius:4px;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.dzm-place{left:10px;text-transform:uppercase}',
    '.dzm-voted{right:10px;max-width:110px}',
    '.dzm-voted b{font-weight:800;color:#FFF4EA;margin-left:2px}',
    '.dzm-mapbtn{position:absolute;right:10px;top:52px;width:42px;height:42px;display:flex;align-items:center;justify-content:center;margin:0;padding:0;color:#D9D4C7;background:rgba(7,9,13,.84);border:1px solid rgba(217,212,199,.3);border-radius:21px;cursor:pointer;-webkit-appearance:none;appearance:none;touch-action:manipulation}',
    '.dzm-mapbtn svg{width:22px;height:22px;display:block}',
    '.dzm-mapbtn.dzm-on{color:#0B0F16;background:#D9D4C7;border-color:#D9D4C7}',
    '.dzm-mapbtn:focus-visible{outline:2px solid #D9D4C7;outline-offset:2px}',
    '.dzm-panel{position:absolute;left:10px;right:10px;bottom:10px;max-width:580px;margin:0 auto;display:flex;gap:12px;align-items:flex-start;padding:10px;background:rgba(7,9,13,.92);border:1px solid rgba(217,212,199,.16);border-radius:8px;pointer-events:none}',
    '.dzm-panel.dzm-in{animation:dzmIn .2s ease-out}',
    '@keyframes dzmIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    '.dzm-pic{flex:none;width:30%;max-width:150px;aspect-ratio:1/1;border-radius:6px;overflow:hidden;background:#141922;border:1px solid rgba(236,232,222,.3)}',
    '.dzm-pic img,.dzm-pic canvas{display:block;width:100%;height:100%;object-fit:cover}',
    '.dzm-txt{flex:1 1 auto;min-width:0}',
    '.dzm-where{font:700 12px/1.2 ' + MONO + ';letter-spacing:.08em;text-transform:uppercase;color:rgba(217,212,199,.7);margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.dzm-head{display:flex;align-items:baseline;gap:8px;font:700 16px/1.25 ' + SANS + ';color:#F3EEE4}',
    '.dzm-tag{flex:none;font:800 14px/1 ' + MONO + ';color:#D9D4C7;padding:4px 6px 3px;border:1px solid rgba(217,212,199,.38);border-radius:3px;position:relative;top:-1px}',
    '.dzm-vis{margin-top:4px;font:500 13px/1.35 ' + MONO + ';color:rgba(236,238,241,.72)}',
    '.dzm-cap{margin-top:5px;font:italic 400 14px/1.4 ' + SERIF + ';color:rgba(236,238,241,.86);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}',
    '.dzm-clue .dzm-cap,.dzm-hub .dzm-cap{margin-top:0;font-size:15px;-webkit-line-clamp:4}',
    '.dzm-hint{margin-top:6px;font:600 13px/1.3 ' + MONO + ';color:#FFD9A0;letter-spacing:.02em}',
    '.dzm-hint.dzm-wait{color:rgba(236,238,241,.62)}',
    '.dzm-hint.dzm-here{color:#F3EEE4}',
    '.dzm-hint.dzm-flash{animation:dzmFlash .7s ease}',
    '@keyframes dzmFlash{0%,100%{opacity:1;transform:none}20%{opacity:.35;transform:translateX(-4px)}45%{opacity:1;transform:translateX(4px)}70%{transform:translateX(-2px)}}',
    '.dzm-ctrl{flex:none;display:flex;gap:8px;padding:8px 10px;padding-bottom:max(8px,env(safe-area-inset-bottom));background:#07090D;border-top:1px solid rgba(255,255,255,.08)}',
    '.dzm-btn{flex:1 1 0;min-width:48px;min-height:52px;display:flex;align-items:center;justify-content:center;gap:6px;margin:0;padding:0 10px;font:700 15px/1 ' + MONO + ';letter-spacing:.08em;color:#D9D4C7;background:#0E121A;border:1px solid rgba(217,212,199,.22);border-radius:6px;cursor:pointer;touch-action:manipulation;-webkit-appearance:none;appearance:none}',
    '.dzm-btn:active{background:#171C26;border-color:rgba(217,212,199,.45)}',
    '.dzm-btn:focus-visible{outline:2px solid #D9D4C7;outline-offset:2px}',
    '.dzm-go{flex:1.6 1 0}',
    '.dzm-go.dzm-ready{color:#0B0F16;background:#FFD9A0;border-color:#FFD9A0}',
    '.dzm-btn[disabled]{opacity:.32;cursor:default}',
    '.dzm-veil{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(3,4,7,.76);opacity:0;visibility:hidden;transition:opacity .2s ease,visibility 0s linear .2s}',
    '.dzm-veil.dzm-show{opacity:1;visibility:visible;transition:opacity .2s ease}',
    '.dzm-card{width:100%;max-width:340px;padding:18px 18px 16px;background:#0B0F16;border:1px solid rgba(217,212,199,.24);border-radius:8px}',
    '.dzm-card p{margin:0 0 16px;font:400 17px/1.45 ' + SERIF + ';color:#ECEEF1}',
    '.dzm-row{display:flex;gap:10px}',
    '.dzm-out{color:#0B0F16;background:#D9D4C7;border-color:#D9D4C7}',
    '.dzm-lockmsg{display:flex;flex-direction:column;align-items:center;gap:12px;max-width:300px;font:600 16px/1.45 ' + MONO + ';color:#ECEEF1;text-align:center;letter-spacing:.02em}',
    '.dzm-lockmsg svg{width:30px;height:30px;color:#D9D4C7}',
    '.dzm-compact .dzm-panel{left:8px;right:8px;bottom:8px;padding:8px;gap:10px}',
    '.dzm-compact .dzm-pic{width:26%}',
    '.dzm-compact .dzm-cap{font-size:13px;-webkit-line-clamp:2}',
    '.dzm-compact .dzm-btn{min-height:46px}',
    '.dzm-tiny .dzm-place{display:none}',
    '.dzm-tiny .dzm-vis{display:none}',
    '@media (prefers-reduced-motion:reduce){.dzm-panel.dzm-in,.dzm-hint.dzm-flash{animation:none}.dzm-veil{transition:none}}'
  ].join('\n');
  var ICON_MAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z M9 4v13.5 M15 6.5V20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>';
  var ICON_LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  function injectCSS() {
    if (!doc || doc.getElementById('dzm-style')) return;
    var s = el('style'); s.id = 'dzm-style'; s.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(s);
  }
  function measure(stageEl) {
    var lw = stageEl.clientWidth, lh = stageEl.clientHeight, r = stageEl.getBoundingClientRect();
    return { w: lw, h: lh, sf: lw ? r.width / lw : 1, r: r };
  }
  function vibrate(ms) {
    try { var n = root.navigator; if (n && n.vibrate && !(n.userActivation && !n.userActivation.hasBeenActive)) n.vibrate(ms); } catch (e) { /* not supported */ }
  }
  function textOfItem(it, mood, friend) { return fillFriend(textOf(it.caption, mood), friend); }
  function publicItem(it, mood, friend) {
    if (!it) return null;
    var op = it.option || null;
    return { type: it.type, id: it.id, kind: it.kind || null, optionId: it.type === 'option' ? it.id : it.type === 'exit' ? 'leave' : null,
      letter: op && it.type === 'option' ? op.letter || null : null, label: op ? op.label || null : null, place: it.place || '',
      caption: textOfItem(it, mood, friend), locked: !!it.locked };
  }

  /* ------------------------------------------------------------------ the phone: walk the paths, go into a place to vote */
  function mount(container, opts) {
    if (!container || !doc) return null;
    injectCSS();
    var o = opts || {}, C = root.DZContent || {}, WT = C.walk || {};
    var lines = {
      leaveConfirm: WT.leaveConfirm || 'Leave the process?', lockedLine: WT.lockedLine || 'Votes locked.',
      waitLine: WT.waitLine || 'The doors open when voting starts.', enterHint: WT.mapEnterHint || 'Tap GO IN, or the card again, to go in',
      roam: WT.mapRoam || 'Walk the paths. Tap a place to go there.'
    };
    var map = buildMap(o), items = map.items, byId = map.byId;
    var friend = o.friendName ? String(o.friendName).replace(/^Team\s+/i, '') : '';
    var st = { open: !!o.open, locked: !!o.locked, voteLocked: !!o.voteLocked, current: o.current || null, mood: MOOD[o.mood] ? o.mood : 'mid', reduced: !!o.reducedMotion };
    var look = teamLook(o.team || o.teamId || null, { color: o.teamColor, emoji: o.teamEmoji, name: o.teamName });

    var wrap = el('div', 'dzm', container), stage = el('div', 'dzm-stage', wrap), cv = el('canvas', 'dzm-cv', stage);
    cv.setAttribute('aria-hidden', 'true');
    var chipPlace = el('div', 'dzm-chip dzm-place', stage, map.place);
    var chipVote = el('div', 'dzm-chip dzm-voted', stage);
    var bMap = el('button', 'dzm-mapbtn', stage); bMap.type = 'button'; bMap.innerHTML = ICON_MAP; bMap.setAttribute('aria-label', 'Show the whole map');
    var panel = el('div', 'dzm-panel', stage); panel.setAttribute('aria-live', 'polite');
    var veil = el('div', 'dzm-veil', stage), card = el('div', 'dzm-card', veil);
    card.setAttribute('role', 'dialog'); el('p', '', card, lines.leaveConfirm);
    var row = el('div', 'dzm-row', card), bOut = el('button', 'dzm-btn dzm-out', row, 'Walk out'), bStay = el('button', 'dzm-btn', row, 'Stay');
    var lockV = el('div', 'dzm-veil', stage), lockBox = el('div', 'dzm-lockmsg', lockV);
    lockBox.innerHTML = ICON_LOCK; el('div', '', lockBox, lines.lockedLine);
    var ctrl = el('div', 'dzm-ctrl', wrap), bBack = el('button', 'dzm-btn dzm-back', ctrl, 'STEP OUT'), bGo = el('button', 'dzm-btn dzm-go', ctrl, 'GO IN');
    [bBack, bGo, bOut, bStay].forEach(function (b) { b.type = 'button'; });

    var view = new MapView(cv, map, { mood: st.mood });
    var P = { pos: atNode(map, map.hub.node), mode: 'free', item: null, k: 0, face: 1, fx: 1, ph: 0, amp: 0, x: map.hub.x, y: map.hub.y, vx: 0, vy: 0, dur: ENTER_MS,
      dir: 0, acc: o.acc != null ? String(o.acc) : null };   // dir: 0-7 from S round to SW, for DZSprites; acc: the player's accessory
    var segs = null, runV = 0, enterOnArrive = null, tapItem = null, keys = { u: 0, d: 0, l: 0, r: 0 }, stick = null, wasDir = 0;
    var near = null, panelKey = '', panelItem = null, confirmOpen = false, raf = 0, alive = true, lastSim = 0, lastDraw = 0, moving = true, sizedTs = -1;
    var stats = { costs: [], frames: [] }, ro = null, roPending = 0, mv = { last: null, at: 0, timer: 0 }, emo = null, flashT = 0, pq = {};
    var mine = null, heardL = [];   // corridor talk on this phone: what I said, and lines said to me
    // the camera opens on the whole map for a moment, then eases in to follow; the map button and a long press show it again
    var zoom = { intro: !st.current && !st.reduced, t0: 0, over: false, peek: false };
    function wholeMap(on) { zoom.over = !!on; zoom.intro = false; bMap.classList.toggle('dzm-on', zoom.over); bMap.setAttribute('aria-pressed', zoom.over ? 'true' : 'false'); moving = true; kick(); }
    bMap.addEventListener('click', function () { wholeMap(!zoom.over); });
    function syncXY() { pointAt(P.pos.e, P.pos.s, pq); P.x = pq.x; P.y = pq.y; }
    /* free walking (opts.freeWalk, on unless false): keys and the stick move the player anywhere on the ground, in 8
       directions, round the cards (their frames and signs are solid); taps still go by the paths, first straight to the
       nearest point on one. P.off: the player stands off the paths, so P.x, P.y lead and P.pos is not kept. */
    var FREE = o.freeWalk !== false, appr = null;
    var WB = { x0: map.box.x0 + 20, x1: map.box.x1 - 20, y0: map.box.y0 + 26, y1: map.box.y1 - 12 };
    var SOLID = map.cards.map(function (c) { return { x0: c.x - c.size / 2 - 12, x1: c.x + c.size / 2 + 12, y0: c.y - c.size / 2 - 8, y1: c.y + c.size / 2 + 4 + SIGN + 6 }; });
    function solidAt(x, y) { for (var i = 0; i < SOLID.length; i++) { var r = SOLID[i]; if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) return true; } return false; }
    function freeMove(dx, dy) {           // a step, sliding along whatever is in the way
      var x = clamp(P.x + dx, WB.x0, WB.x1), y = clamp(P.y + dy, WB.y0, WB.y1);
      if (!solidAt(x, y)) return { x: x, y: y };
      if (!solidAt(x, P.y)) return { x: x, y: P.y };
      if (!solidAt(P.x, y)) return { x: P.x, y: y };
      return { x: P.x, y: P.y };
    }
    if (st.current && byId[st.current] && !byId[st.current].locked) {
      var cur = byId[st.current]; P.item = cur; P.mode = 'inside'; P.k = 1; P.pos = atNode(map, cur.node);
    }
    syncXY();
    view.cx = P.x; view.cy = P.y;

    function nearest() {
      if (P.mode !== 'free' && P.item) return P.item;
      var best = null, bd = 74;
      for (var i = 0; i < items.length; i++) {
        var it = items[i], n = it.node; if (!n) continue;
        var d = Math.hypot(n.x - P.x, n.y - P.y);
        if (it.type === 'clue') d = Math.min(d, Math.hypot(it.x - P.x, it.y - P.y) + 8);
        if (d < bd) { bd = d; best = it; }
      }
      return best;
    }
    function pictureEl(it, parent) {
      var box = el('div', 'dzm-pic', parent), pic = optionPicture(it.id);
      if (pic) { var im = el('img', '', box); im.alt = ''; im.src = pic.src; return box; }
      var c = el('canvas', '', box); c.width = c.height = 240;
      pictogram(c.getContext('2d'), 120, 120, 240, it);
      return box;
    }
    // the panel's content for an item; bare skips the picture's pixels (its box is all a measurement needs)
    function fillPanel(node, it, bare) {
      node.textContent = '';
      node.className = 'dzm-panel' + (!it ? ' dzm-hub' : it.type === 'clue' ? ' dzm-clue' : it.type === 'hub' ? ' dzm-hub' : '');
      if (!it) { var tx = el('div', 'dzm-txt', node); el('div', 'dzm-cap', tx, lines.roam); }
      else if (it.type === 'clue' || it.type === 'hub') {
        var t2 = el('div', 'dzm-txt', node);
        if (it.place) el('div', 'dzm-where', t2, it.place);
        var cap0 = textOfItem(it, st.mood, friend);
        el('div', 'dzm-cap', t2, cap0 || (it.type === 'hub' ? lines.roam : ''));
      } else {
        if (it.type === 'option') (bare ? el('div', 'dzm-pic', node) : pictureEl(it, node));
        var t3 = el('div', 'dzm-txt', node), op = it.option || {};
        if (it.place) el('div', 'dzm-where', t3, it.place);
        var head = el('div', 'dzm-head', t3);
        if (it.type === 'option') el('span', 'dzm-tag', head, (op.letter ? op.letter + ' ' : '') + suitSym(op.suit));
        else el('span', 'dzm-tag', head, 'EXIT');
        el('span', 'dzm-label', head, op.label || (it.type === 'exit' ? 'Leave the process' : it.id));
        if (op.visible) el('div', 'dzm-vis', t3, op.visible);
        var cap = textOfItem(it, st.mood, friend);
        if (cap) el('div', 'dzm-cap', t3, cap);
        var here = st.current === (it.type === 'exit' ? 'leave' : it.id);
        var hint = st.locked ? '' : st.voteLocked && here ? 'Option locked. Your vote stays here.' : st.voteLocked && it.type === 'option' ? 'Your vote is locked' : it.locked ? (it.who === 'placed' ? 'Only for placed teams' : it.who === 'unplaced' ? 'Only for teams still interviewing' : 'Not open to your team') : !st.open ? lines.waitLine : here ? (it.type === 'exit' ? 'You walked out' : 'Your vote is here') : lines.enterHint;
        if (hint) el('div', 'dzm-hint' + (it.locked || !st.open ? ' dzm-wait' : here ? ' dzm-here' : ''), t3, hint);
      }
    }
    /* where the map stops being visible at the bottom: the panel's top edge, or the button bar's when the page lays the
       bar over the map (play.css does: a translucent bar about 66 px tall, with the panel lifted above it), whichever is
       higher. focusH is the height of the stage below that line plus a 10 px gap; focusBase is focusH less the panel. */
    var focusBase = 20;
    function measureFocus() {
      // layout offsets, not client rects: the panel's 0.2 s entrance moves it with a transform, which must not count
      var H = stage.clientHeight;
      if (!H) return;
      // on days the panel with only the walking hint in it sits below the player, so the camera frames past it
      var ph = panel.offsetHeight, edge = H, hintOnly = !panelItem && map.cards.length > 6;
      if (ph && !hintOnly) edge = Math.min(edge, panel.offsetTop);
      var ct = ctrl.offsetTop - stage.offsetTop;
      if (ctrl.offsetHeight && ctrl.offsetParent === stage.offsetParent && ct > 0 && ct < H - 1) edge = Math.min(edge, ct);
      var f = Math.max(0, Math.round(H - edge + 10));
      focusBase = f - (hintOnly ? 0 : ph);
      view.topH = chipPlace.offsetHeight ? chipPlace.offsetTop + chipPlace.offsetHeight + 6 : 0;   // the whole map fits below it
      if (Math.abs(f - view.focusH) > 2) { view.focusH = f; if (!fhSeen) { view.fh = f; fhSeen = true; } moving = true; }
    }
    // how tall the panel will be for a place, measured off screen: a run to a card makes room for it before it shows
    var pm = null;
    function panelHeightFor(it) {
      if (!view.w || !it) return 0;
      if (!pm) { pm = el('div', 'dzm-panel', stage); pm.style.visibility = 'hidden'; pm.setAttribute('aria-hidden', 'true'); }
      fillPanel(pm, it, true); var h = pm.offsetHeight || 0; pm.textContent = '';
      return h;
    }
    function panelUpdate(swap) {
      // on days (two rows of cards) the plaza's and the clues' caption cards stay down, so the map has the room to show
      // six places from the plaza; the places' own cards still come up
      var it = near && (near.type === 'hub' || near.type === 'clue') && map.cards.length > 6 ? null : near, inside = P.mode === 'inside';
      var key = [it ? it.id : '-', st.open, st.locked, st.voteLocked, st.current, st.mood, inside, P.item ? P.item.id : ''].join('|');
      if (key !== panelKey) {
        panelKey = key; panelItem = it; fillPanel(panel, it, false);
        var anim = swap && !st.reduced;
        if (anim) panel.classList.remove('dzm-in');
        if (view.w) measureFocus();
        if (anim) { void panel.offsetWidth; panel.classList.add('dzm-in'); }
      }
      var enterable = it && (it.type === 'option' || it.type === 'exit') && !it.locked;
      bGo.classList.toggle('dzm-ready', P.mode === 'free' && !!enterable && st.open && !st.locked && st.current !== (it && it.type === 'exit' ? 'leave' : it && it.id));
      bGo.disabled = st.locked || st.voteLocked || P.mode !== 'free' || !enterable;
      bBack.disabled = st.locked || st.voteLocked || P.mode !== 'inside';
      var backLabel = st.voteLocked && P.mode === 'inside' ? 'OPTION LOCKED' : 'STEP OUT';
      if (bBack.textContent !== backLabel) bBack.textContent = backLabel;
    }
    function flashHint() {
      panelKey = ''; panelUpdate(false);
      var h = panel.querySelector('.dzm-hint');
      if (h) { h.classList.remove('dzm-flash'); void h.offsetWidth; h.classList.add('dzm-flash'); }
    }
    function refreshHud() {
      var c = st.current, it = c && (c === 'leave' ? map.exit : byId[c]);
      chipVote.textContent = '';
      if (c) {
        el('span', '', chipVote, 'Voted: ');
        el('b', '', chipVote, c === 'leave' ? 'Leave' : it && it.option ? (it.option.letter || '?') : String(c));
        chipVote.style.display = '';
      } else chipVote.style.display = 'none';
      lockV.classList.toggle('dzm-show', st.locked);
      panelKey = ''; panelUpdate(false);
    }
    /* this team's moves changed after mounting (the phone learned its team's options, or its day status, late): lock and
       unlock the cards in place, as buildMap would have. A move the map does not show needs a new layout: false then,
       so the caller can mount again. */
    function relock(ops) {
      var given = {}, any = false, all = true;
      ops.forEach(function (op) { if (op && op.id != null) { given[op.id] = op; any = true; if (op.id !== 'leave' && !byId[op.id]) all = false; } });
      var changed = false;
      map.cards.forEach(function (c) {
        var lk = any && !given[c.id];
        if (given[c.id] && given[c.id] !== c.option) { c.option = given[c.id]; c.who = c.option.who || c.who; changed = true; }
        if (lk !== !!c.locked) { c.locked = lk; changed = true; }
      });
      if (!changed) return all;
      if (P.mode === 'inside' && P.item && P.item.locked) stepOut();
      if (enterOnArrive && enterOnArrive.locked) enterOnArrive = null;
      panelKey = ''; panelUpdate(false); refreshHud();
      moving = true; kick();
      return all;
    }
    function runTo(it, enter) {
      var extra = 0;
      if (P.off) {                          // off the paths: to the nearest point on one, then along them
        var pr = project(map, P.x, P.y); P.pos = { e: pr.e, s: pr.s }; appr = pointAt(pr.e, pr.s, {});
        extra = Math.hypot(appr.x - P.x, appr.y - P.y);
      }
      var to = atNode(map, it.node), r = route(map, P.pos, to);
      segs = r; enterOnArrive = enter ? it : null; tapItem = it;
      runV = clamp((routeLen(r) + extra) / 1.5, SPEED * 1.15, SPEED * 4.5);
      destFH = it.type === 'option' ? panelHeightFor(it) + focusBase : 0;
      moving = true; kick();
    }
    function atItem(it) { return it && it.node && Math.hypot(it.node.x - P.x, it.node.y - P.y) < 6; }
    function startEnter(it) {
      P.mode = 'entering'; P.item = it; P.k = 0; P.dur = it.type === 'exit' ? LEAVE_MS : ENTER_MS;
      segs = null; enterOnArrive = null; moving = true; kick();
    }
    function tryEnter(it) {
      if (!it || st.locked || confirmOpen || (it.type !== 'option' && it.type !== 'exit')) return false;
      if (st.voteLocked) { if (P.mode === 'inside' && P.item === it) return true; flashHint(); return false; }
      if (it.locked) { flashHint(); return false; }
      if (!st.open) { flashHint(); return false; }
      if (P.mode === 'inside') { if (P.item === it) return true; stepOut(); runTo(it, true); return true; }
      if (P.mode !== 'free') return false;
      if (!atItem(it)) { runTo(it, true); return true; }
      if (it.type === 'exit') { openConfirm(); return true; }
      startEnter(it); return true;
    }
    function arrive() {
      var it = P.item; P.mode = 'inside'; P.k = 1;
      var id = it.type === 'exit' ? 'leave' : it.id;
      if (st.current !== id) { st.current = id; vibrate(25); refreshHud(); call(o.onChoose, id); }
      else refreshHud();
    }
    function stepOut() {
      if (P.mode !== 'inside' || st.locked) return;
      if (st.voteLocked) { flashHint(); return; }   // the vote is locked: you stay in this place
      var was = P.item, wid = was ? (was.type === 'exit' ? 'leave' : was.id) : null;
      P.mode = 'exiting'; P.k = 0; moving = true; panelKey = ''; kick();
      // walking out before the lock takes the vote back
      if (wid && st.open && st.current === wid) { st.current = null; refreshHud(); call(o.onChoose, null); }
    }
    function openConfirm() {
      confirmOpen = true; keys.u = keys.d = keys.l = keys.r = 0; stick = null; segs = null; enterOnArrive = null;
      veil.classList.add('dzm-show');
      setTimeout(function () { try { bStay.focus({ preventScroll: true }); } catch (e) { bStay.focus(); } }, 30);
      kick();
    }
    function closeConfirm(go) {
      confirmOpen = false; veil.classList.remove('dzm-show');
      if (doc.activeElement && veil.contains(doc.activeElement)) doc.activeElement.blur();
      if (go && st.open && !st.locked && map.exit) startEnter(map.exit);
      kick();
    }
    bOut.addEventListener('click', function () { closeConfirm(true); });
    bStay.addEventListener('click', function () { closeConfirm(false); });

    function inputDir() {
      if (st.locked || confirmOpen) return null;
      if (st.voteLocked && P.mode === 'inside') return null;   // locked in: the keys and the stick do nothing
      var dx = keys.r - keys.l, dy = keys.d - keys.u, m = 1;
      if (stick && stick.on) { dx = stick.dx; dy = stick.dy; m = stick.m; }
      var l = Math.hypot(dx, dy);
      if (l < .01 || m < .05) return null;
      return { x: dx / l, y: dy / l, m: m };
    }
    /* the follow camera. The player (the middle of the sprite) stays inside the middle 40% of the map area above the panel,
       even at a run. Walking, the camera leads a little in the direction of travel. Running to a place (a tapped card, a chip,
       goTo), and while going in or inside, it leans toward that place, so the card is on screen before the player gets
       there. Past the middle 60% it catches up hard. After the whole-map view or a resize the limit starts at where the
       player is and closes in, so the camera never jumps. The panel height it frames eases in step with the panel's own
       0.2 s entrance, so a new panel never shifts the map in one frame. */
    var camLim = .5, camKey = '', PMID = 30, fhSeen = false, destFH = 0;
    var cardsTop = map.cards.length ? Math.min.apply(null, map.cards.map(function (c) { return c.y - c.size / 2 - 20; })) : map.hub.y - 300;
    // the whole map (opening shot, map button, long press): centred in the room between the place chip and the panel
    function wholeCam() {
      var b = map.box, c = view.clampCam((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
      c.y -= view.topH / 2 / (view.s * view.f);
      return c;
    }
    // the middle of the player's sprite, where it is drawn: in a card while going in, inside or stepping out (the walk out
    // through the gate is left to leave the frame)
    var cpt = { x: 0, y: 0 };
    function camPoint() {
      var it = P.item;
      if (P.mode !== 'free' && it && it.type === 'option') {
        var k = P.mode === 'entering' ? ease(P.k) : P.mode === 'exiting' ? 1 - ease(P.k) : 1;
        cpt.x = it.x; cpt.y = lerp(it.node.y, it.y + it.size * .32, k) - PMID * (1 - .18 * k);
      } else { cpt.x = P.x; cpt.y = P.y - PMID; }
      return cpt;
    }
    function camFocus(d) {
      if (P.mode !== 'free') return P.item;
      if (segs && segs.length) return tapItem;
      return !d && tapItem && atItem(tapItem) ? tapItem : null;
    }
    function followCam(dt, d) {
      var sf = view.s * view.f, vw = view.w / sf, vh = Math.max(60, view.h - view.fh) / sf, ocx = view.cx, ocy = view.cy;
      var c = camPoint(), mx = c.x, my = c.y;
      function offNow() { return Math.max(Math.abs(mx - view.cx) / vw, Math.abs(my - view.cy) / vh); }
      var key = view.w + ':' + view.h;
      if (key !== camKey) { if (camKey) camLim = Math.max(camLim, Math.min(.45, offNow())); camKey = key; }
      var fo = camFocus(d), lx, ly;
      if (fo) { lx = clamp(fo.x - mx, -.18 * vw, .18 * vw); ly = clamp(fo.y - my, -.18 * vh, .18 * vh); }
      else {
        // walking, a little ahead; standing, up toward the cards (by at most 20%), so their row clears the place chip
        var rest = 1 - clamp(Math.hypot(P.vx, P.vy) / SPEED, 0, 1), want = cardsTop - 8 - view.topH / sf + vh / 2;
        lx = clamp(P.vx * .3, -.12 * vw, .12 * vw);
        ly = clamp(P.vy * .3, -.12 * vh, .12 * vh) + rest * clamp(want - my, -.2 * vh, 0);
      }
      // a damped camera trails a moving target by speed / rate; aiming that much further ahead cancels the trail, so the
      // lead is really there at a run. The aim may sit past 20%: the hard limit below keeps the camera itself inside it.
      var base = fo ? 6 : 4.5;
      lx = clamp(lx + P.vx / base, -.5 * vw, .5 * vw); ly = clamp(ly + P.vy / base, -.5 * vh, .5 * vh);
      if (dt) {
        var off = offNow(), rate = off > .3 ? 16 : off > .2 ? 10 : base;
        view.cx = damp(view.cx, mx + lx, rate, dt); view.cy = damp(view.cy, my + ly, rate, dt);
      } else { view.cx = mx + lx; view.cy = my + ly; }
      var lim = Math.max(.2, Math.min(camLim, offNow()) - .6 * (dt || 0));
      camLim = lim;
      var R = view.R;                                       // keep to the painted ground where that does not cost the player
      if (R) {
        view.cx = R.x1 - R.x0 > vw ? clamp(view.cx, R.x0 + vw / 2, R.x1 - vw / 2) : (R.x0 + R.x1) / 2;
        view.cy = R.y1 - R.y0 > vh ? clamp(view.cy, R.y0 + vh / 2, R.y1 - vh / 2) : (R.y0 + R.y1) / 2;
      }
      view.cx = clamp(view.cx, mx - lim * vw, mx + lim * vw); view.cy = clamp(view.cy, my - lim * vh, my + lim * vh);
      if (Math.abs(view.cx - ocx) > .05 || Math.abs(view.cy - ocy) > .05) moving = true;
    }
    function step(dt) {
      var d = inputDir(), ox = P.x, oy = P.y;
      if (d && P.mode === 'inside') stepOut();
      moving = !!d || !!(segs && segs.length) || !!appr;
      var tn = now();
      if (mine && tn - mine.t0 > SAY_MS) mine = null;
      for (var hi = heardL.length - 1; hi >= 0; hi--) if (tn - heardL[hi].t0 > HEARD_MS) heardL.splice(hi, 1);
      if (mine || heardL.length) moving = true;
      if (P.mode === 'entering' || P.mode === 'exiting') {
        moving = true;
        var dur = P.mode === 'entering' ? P.dur : P.item && P.item.type === 'exit' ? 640 : EXIT_MS;
        P.k += dt * 1000 / dur; P.ph += dt * 10;
        if (P.k >= 1) {
          if (P.mode === 'entering') arrive();
          else { P.mode = 'free'; P.pos = atNode(map, P.item.node); P.item = null; P.k = 0; panelKey = ''; P.off = false; appr = null; syncXY(); }
        }
      } else if (P.mode === 'free') {
        var dist = 0;
        if (d && FREE) {
          segs = null; enterOnArrive = null; appr = null;
          var fq = freeMove(d.x * SPEED * d.m * dt, d.y * SPEED * d.m * dt);
          dist = Math.hypot(fq.x - P.x, fq.y - P.y);
          if (dist > 0) { P.x = fq.x; P.y = fq.y; P.off = true; }
          wasDir = dist > 0 ? 1 : 0;
        } else if (d) {
          segs = null; enterOnArrive = null;
          var before = P.pos.e === P.pos.e ? { e: P.pos.e, s: P.pos.s } : null;
          wasDir = steer(P.pos, d.x, d.y, SPEED * d.m * dt, wasDir);
          dist = wasDir ? SPEED * d.m * dt : 0;
          if (!wasDir) { P.pos.e = before.e; P.pos.s = before.s; }
        } else {
          wasDir = 0;
          if (appr) {                       // off the paths: straight to the nearest point on one first
            var ax = appr.x - P.x, ay = appr.y - P.y, al = Math.hypot(ax, ay), ast = runV * dt;
            if (appr.free) {                // a tap on open ground: walk there, sliding round anything in the way
              var fq2 = al <= ast ? freeMove(ax, ay) : freeMove(ax / al * ast, ay / al * ast);
              dist = Math.hypot(fq2.x - P.x, fq2.y - P.y); P.x = fq2.x; P.y = fq2.y; P.off = true;
              if (al <= ast || dist < .01) appr = null;   // there, or stuck against a card
            } else if (al <= ast) { P.x = appr.x; P.y = appr.y; appr = null; P.off = false; dist = al; }
            else { P.x += ax / al * ast; P.y += ay / al * ast; dist = ast; }
          } else if (segs) {
            if (segs.length) { var left = follow(P.pos, segs, runV * dt); dist = runV * dt - left; }
            if (!segs.length) { segs = null; if (enterOnArrive) { var e2 = enterOnArrive; enterOnArrive = null; syncXY(); tryEnter(e2); } }
          }
        }
        if (!P.off) syncXY();
        if (Math.abs(P.x - ox) > .05) P.face = P.x > ox ? 1 : -1;
        P.amp = damp(P.amp, dist > 0 ? 1 : 0, 10, dt);
        P.ph += dist * TAU / 54;
        if (dist > 0 || P.amp > .02) moving = true;
      }
      P.fx = damp(P.fx, P.face, 16, dt);
      if (Math.abs(P.fx - P.face) > .01) moving = true;
      if (dt) { P.vx = damp(P.vx, (P.x - ox) / dt, 10, dt); P.vy = damp(P.vy, (P.y - oy) / dt, 10, dt); }
      if (dt && (P.x !== ox || P.y !== oy)) P.dir = dirOf((P.x - ox) / dt, (P.y - oy) / dt, P.dir, 400);
      if (Math.abs(P.vx) + Math.abs(P.vy) < 1) { P.vx = P.vy = 0; }
      // the camera: the whole map (opening shot, map button, long press), or following the player
      // the panel height the camera frames: the panel's own, or, on the last stretch of a run to a card, the card's panel,
      // about 0.3 s before it shows, so the map has already made room when it comes up
      var fhT = view.focusH, tg = tapItem;
      if (destFH && segs && segs.length && tg && tg.type === 'option' && Math.hypot(tg.node.x - P.x, tg.node.y - P.y) < 74 + runV * .3) fhT = Math.max(fhT, destFH);
      if (Math.abs(view.fh - fhT) > .5) { view.fh = dt && !st.reduced ? damp(view.fh, fhT, 16, dt) : fhT; moving = true; }
      else view.fh = fhT;
      if (zoom.intro && (d || segs || (zoom.t0 && now() - zoom.t0 > 1200))) zoom.intro = false;
      if (zoom.over && (d || segs)) wholeMap(false);
      var whole = zoom.intro || zoom.over || zoom.peek, b = map.box, ft = whole ? view.overview() : 1;
      if (Math.abs(view.f - ft) > .002) { view.f = dt ? damp(view.f, ft, whole ? 3.6 : 6, dt) : view.f; moving = true; } else view.f = ft;
      if (whole) {
        camLim = .5;
        var tgt = wholeCam();
        if (Math.abs(view.cx - tgt.x) > .3 || Math.abs(view.cy - tgt.y) > .3) { view.cx = damp(view.cx, tgt.x, 6, dt); view.cy = damp(view.cy, tgt.y, 6, dt); moving = true; }
        else { view.cx = tgt.x; view.cy = tgt.y; }
      } else followCam(dt, d);
      view.place();
      var n = nearest();
      if (n !== near) { near = n; panelUpdate(true); call(o.onNear, publicItem(n, st.mood, friend)); }
      else panelUpdate(false);
      reportMove();
    }

    /* where the player is, for the projector: at most every 250 ms while moving, at once on a change of mode,
       once more when movement stops, and never when nothing changed */
    function moveState() {
      return { p: { x: Math.round(P.x * 10) / 10, y: Math.round(P.y * 10) / 10 }, mode: P.mode === 'exiting' ? 'leaving' : P.mode,
        item: P.mode !== 'free' && P.item ? P.item.id : null, near: near && near.type !== 'hub' ? near.id : null, face: P.face < 0 ? -1 : 1 };
    }
    function sameMove(a, b) { return !!a && !!b && a.p.x === b.p.x && a.p.y === b.p.y && a.mode === b.mode && a.item === b.item && a.near === b.near && a.face === b.face; }
    function sendMove(p) { mv.last = p; mv.at = now(); if (mv.timer) { clearTimeout(mv.timer); mv.timer = 0; } call(o.onMove, p); }
    function reportMove() {
      if (typeof o.onMove !== 'function' || !alive) return;
      var p = moveState(), l = mv.last;
      if (sameMove(p, l)) return;
      if (!l || p.mode !== l.mode || p.item !== l.item) { sendMove(p); return; }
      var wait = 250 - (now() - mv.at);
      if (wait <= 0) { sendMove(p); return; }
      if (!mv.timer) mv.timer = setTimeout(function () {
        mv.timer = 0; if (!alive) return;
        var q = moveState(); if (!sameMove(q, mv.last)) sendMove(q);
      }, Math.ceil(wait));
    }
    function emote(glyph) { if (!alive) return; emo = { g: glyphOf(glyph), t0: now() }; if (!raf) drawOnce(); kick(); }

    function render(ts) {
      var c0 = now(), g = view.g, K = view.K, t = ts;
      if (!zoom.t0) zoom.t0 = c0;
      view.base();
      view.worldT();
      if (near && near.type === 'option' && P.mode === 'free') cardMark(g, near, 'near', t);
      var curIt = st.current === 'leave' ? null : st.current && byId[st.current];
      if (curIt && curIt.type === 'option') cardMark(g, curIt, 'vote', t);
      if (near && near.type === 'clue') glint(g, near.x, near.y - 14, t, 1);
      // the player
      var fx = P.x, fy = P.y, sc = 1, al = 1, it = P.item;
      if (P.mode !== 'free' && it) {
        var k = P.mode === 'entering' ? ease(P.k) : P.mode === 'exiting' ? 1 - ease(P.k) : 1;
        if (it.type === 'exit' && map.out) { fx = lerp(it.node.x, map.out.x - 40, k); fy = lerp(it.node.y, map.out.y, k); al = 1 - .65 * k; }
        else { fx = it.x; fy = lerp(it.node.y, it.y + it.size * .32, k); sc = 1 - .18 * k; }
      }
      var X = fx * K * view.f + view.OX, Y = fy * K * view.f + view.OY, hp = 62 * K, spr = charFor(look, hp);
      if (P.mode !== 'free' && it && it.type === 'option') {
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5 * ease(P.mode === 'inside' ? 1 : P.k);
        g.drawImage(sprites().warm, it.x - 60, it.y + it.size * .32 - 40, 120, 70); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
      var zf = view.f, walking = P.mode === 'entering' || P.mode === 'exiting' || (P.mode === 'free' && P.amp > .3), sprH;
      var pf = pixFrame(look.id, P.mode === 'entering' ? 4 : P.mode === 'free' ? P.dir : 0, walking ? stepOf(P.ph) : 0, P.acc);
      ring(g, look.color, X, Y, hp * .95 * sc * zf, al * .95);
      if (pf) sprH = drawPix(g, pf, X, Y, hp * sc * zf, al);
      else { puppet(g, spr, X, Y, sc * zf, P.fx, P.ph, P.mode === 'free' ? P.amp : .6, P.amp < .05 && !st.reduced ? .012 * Math.sin(t / 650) : 0, al); sprH = spr.height * sc * zf; }
      g.globalAlpha = 1;
      if (P.mode === 'inside' && it && it.type === 'option') doingPlate(g, it, view.K * view.f, view.OX, view.OY, Math.max(13, view.lab * .85));
      if (emo && !bubble(g, X, Y - sprH - 6 * view.dpr, emo.g, now() - emo.t0, view.dpr * 1.1 * Math.max(.75, zf))) emo = null;
      var talkHy = Y - sprH - 4 * view.dpr;
      view.vignette(moodLook(map.day, st.mood).vig);
      if (mine || heardL.length) drawPhoneTalk(g, X, talkHy, Y, (emo ? 40 : 0) * view.dpr * Math.max(.75, zf));   // over the vignette: it stays readable at the edges
      if (stick && stick.on) {
        var d = view.dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
        g.strokeStyle = 'rgba(236,232,222,.45)'; g.lineWidth = 2 * d; g.beginPath(); g.arc(stick.x0 * d, stick.y0 * d, 46 * d, 0, TAU); g.stroke();
        g.fillStyle = 'rgba(236,232,222,.55)'; g.beginPath(); g.arc((stick.x0 + stick.dx * stick.m * 40) * d, (stick.y0 + stick.dy * stick.m * 40) * d, 20 * d, 0, TAU); g.fill();
      }
      var cost = now() - c0;
      stats.costs.push(cost); if (lastDraw) stats.frames.push(ts - lastDraw);
      if (stats.costs.length > 900) { stats.costs.splice(0, 300); stats.frames.splice(0, 300); }
      lastDraw = ts;
    }
    /* talk on the phone: my own line above my character for 2.5 s; lines said to me beside it for 3 s, each with the
       speaker's face, newest nearest: above my own line while there is room, then below my feet, on the side with more
       room. hx, hy: my head; fy: my feet; device pixels. lift: room for an emote. */
    function drawPhoneTalk(g, hx, hy, fy, lift) {
      var d = view.dpr, px = Math.round(15 * d), maxW = Math.round(Math.min(220, view.w * .56) * d), m = Math.round(8 * d), t = now();
      var W = view.w * d, top = (view.topH + 4) * d, bottom = (view.h - view.fh + 10) * d, i, b;
      function pop(age, life) { return { k: st.reduced ? 1 : .4 + .6 * backOut(age / 240), al: clamp((life - age) / 400, 0, 1) * (st.reduced ? clamp(age / 150, 0, 1) : 1) }; }
      var used = hy - lift, hz = hy - lift;
      if (mine) {
        if (!mine.card || mine.card.px !== px) mine.card = talkCard(mine.text, px, maxW, look.color, null);
        var c = mine.card, cw = c.w + c.bw * 2, ch = c.h + c.bw * 2, pm = pop(t - mine.t0, SAY_MS);
        var rx = clamp(hx - cw / 2, m, W - cw - m), ry = Math.max(top, hz - Math.round(px * .5) - ch);
        g.setTransform(pm.k, 0, 0, pm.k, hx, hz); g.globalAlpha = pm.al;
        talkBody(g, c, rx - hx, ry - hz, talkTail(g, c, rx - hx, ry - hz, look.color), st.reduced ? null : t - mine.t0);
        used = ry;
        mine.r = { x: rx / d, y: ry / d, w: cw / d, h: ch / d };
      }
      var side = hx < W / 2 ? 1 : -1, upY = used - m, downY = fy + 12 * d;
      for (i = heardL.length - 1; i >= 0; i--) {
        b = heardL[i];
        if (!b.card || b.card.px !== px) b.card = talkCard(b.text, px, maxW, b.look.color, charFor(b.look, Math.round(px * 4)));
        var hc = b.card, hw = hc.w + hc.bw * 2, hh = hc.h + hc.bw * 2, by0;
        if (upY - hh >= top) { by0 = upY - hh; upY = by0 - m; }
        else if (downY + hh <= bottom) { by0 = downY; downY = by0 + hh + m; }
        else { b.r = null; continue; }   // no room on this map: it waits out its time unseen
        var bx0 = clamp(side > 0 ? hx + 24 * d : hx - 24 * d - hw, m, W - hw - m), pb = pop(t - b.t0, HEARD_MS);
        g.setTransform(pb.k, 0, 0, pb.k, bx0 + hw / 2, by0 + hh); g.globalAlpha = pb.al;
        talkBody(g, hc, -hw / 2, -hh, null, st.reduced ? null : t - b.t0);
        b.r = { x: bx0 / d, y: by0 / d, w: hw / d, h: hh / d };
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    }
    function say(text) {
      var s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!alive || !s) return false;
      mine = { text: s, t0: now(), card: null };
      moving = true; kick();
      return true;
    }
    function heard(text, teamId) {
      var s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!alive || !s) return false;
      heardL.push({ text: s, look: teamLook(teamId == null ? null : teamId, null), t0: now(), card: null });
      while (heardL.length > 3) heardL.shift();
      moving = true; kick();
      return true;
    }
    function frame(ts) {
      raf = 0;
      if (!alive || st.locked || doc.hidden) return;
      raf = root.requestAnimationFrame(frame);
      if (!view.w || ts === sizedTs) return;
      var busy = moving || keys.u || keys.d || keys.l || keys.r || stick || confirmOpen || !!emo || zoom.intro;
      if (!busy && lastDraw && ts - lastDraw < 30) return;          // idle: about 30 fps
      var dt = lastSim ? Math.min(.05, (ts - lastSim) / 1000) : 1 / 60;
      lastSim = ts;
      step(dt); render(ts);
    }
    function kick() { if (!raf && alive && !st.locked && !doc.hidden) { lastSim = 0; raf = root.requestAnimationFrame(frame); } }
    function drawOnce() { if (alive && view.w) { if (!zoom.t0) zoom.t0 = now(); step(0); render(now()); } }
    function redrawSoon() { if (alive) { if (raf) moving = true; else if (view.w) root.requestAnimationFrame(drawOnce); } }
    onImage.push(redrawSoon);

    // keyboard: arrows or WASD walk, Enter or Space goes in, Escape or Backspace steps out
    function keyName(e) {
      var k = e.key;
      if (k === 'a' || k === 'A' || k === 'ArrowLeft' || k === 'Left') return 'l';
      if (k === 'd' || k === 'D' || k === 'ArrowRight' || k === 'Right') return 'r';
      if (k === 'w' || k === 'W' || k === 'ArrowUp' || k === 'Up') return 'u';
      if (k === 's' || k === 'S' || k === 'ArrowDown' || k === 'Down') return 'd';
      if (k === 'Enter' || k === ' ' || k === 'Spacebar' || k === 'e' || k === 'E') return 'in';
      if (k === 'Escape' || k === 'Esc' || k === 'Backspace' || k === 'q' || k === 'Q') return 'out';
      return null;
    }
    function onKeyDown(e) {
      if (!alive || e.ctrlKey || e.metaKey || e.altKey) return;
      var tg = e.target, k = keyName(e);
      if (!k) return;
      if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || ''))) return;
      if (!wrap.isConnected || !wrap.getClientRects().length) return;
      if (confirmOpen) {
        if (k === 'out') { e.preventDefault(); closeConfirm(false); }
        else if (k === 'l' || k === 'r') { e.preventDefault(); (k === 'l' ? bOut : bStay).focus(); }
        else if (k === 'in' && tg !== bOut && tg !== bStay) e.preventDefault();
        return;
      }
      if (k === 'in' && (tg === bGo || tg === bBack) && (e.key === 'Enter' || e.key === ' ')) return;   // the button handles it
      e.preventDefault();
      if (st.locked) return;
      if (k === 'in') { if (!e.repeat && P.mode !== 'inside') tryEnter(near); }
      else if (k === 'out') { if (!e.repeat) stepOut(); }
      else keys[k] = 1;
      kick();
    }
    function onKeyUp(e) { var k = keyName(e); if (k === 'u' || k === 'd' || k === 'l' || k === 'r') keys[k] = 0; }
    function onBlur() { keys.u = keys.d = keys.l = keys.r = 0; stick = null; }
    function onVis() { if (!doc.hidden) kick(); }
    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('keyup', onKeyUp);
    root.addEventListener('blur', onBlur);
    doc.addEventListener('visibilitychange', onVis);

    // touch and mouse: tap a place to run there, drag anywhere for a stick
    function local(e) { var m = measure(stage); return { x: (e.clientX - m.r.left) / (m.sf || 1), y: (e.clientY - m.r.top) / (m.sf || 1) }; }
    function hitTest(px, py) {
      var w = view.toWorld(px, py), best = null, bd = 1e9, i;
      for (i = 0; i < map.cards.length; i++) {
        var c = map.cards[i], h = c.size / 2;
        if (w.x > c.x - h - 8 && w.x < c.x + h + 8 && w.y > c.y - h - 20 && w.y < c.doorY + 16) return c;
      }
      for (i = 0; i < items.length; i++) {
        var it = items[i], r = it.type === 'clue' ? 34 : it.type === 'hub' ? 66 : it.type === 'exit' ? 56 : 0;
        if (!r) continue;
        var d = Math.min(Math.hypot(w.x - it.x, w.y - it.y), it.node ? Math.hypot(w.x - it.node.x, w.y - it.node.y) : 1e9);
        if (d < r && d < bd) { bd = d; best = it; }
      }
      return best || { ground: true, x: w.x, y: w.y };
    }
    function tap(px, py) {
      if (st.locked || confirmOpen) return;
      if (st.voteLocked && P.mode === 'inside') { flashHint(); return; }
      var hit = hitTest(px, py);
      if (hit.ground && FREE) {             // free walking: straight there, round the cards
        if (P.mode === 'inside') stepOut();
        if (P.mode !== 'free') return;
        var gx = clamp(hit.x, WB.x0, WB.x1), gy = clamp(hit.y, WB.y0, WB.y1);
        if (solidAt(gx, gy)) return;
        segs = []; enterOnArrive = null; tapItem = null; appr = { x: gx, y: gy, free: true };
        runV = clamp(Math.hypot(gx - P.x, gy - P.y) / 1.2, SPEED, SPEED * 3); moving = true; kick();
        if (zoom.over) wholeMap(false);
        return;
      }
      if (hit.ground) {
        var pr = project(map, hit.x, hit.y);
        if (!pr) return;
        if (P.mode === 'inside') stepOut();
        if (P.mode !== 'free') return;
        segs = route(map, P.pos, pr); enterOnArrive = null; tapItem = null;
        runV = clamp(routeLen(segs) / 1.5, SPEED * 1.15, SPEED * 4.5); moving = true; kick();
        return;
      }
      if (P.mode === 'inside' && P.item === hit) return;
      var enterable = hit.type === 'option' || hit.type === 'exit';
      if (P.mode === 'free' && !segs && near === hit && atItem(hit)) { if (enterable) tryEnter(hit); return; }
      if (segs && tapItem === hit) { if (enterable && !hit.locked) enterOnArrive = hit; return; }
      if (P.mode === 'inside') stepOut();
      if (P.mode === 'exiting') { P.k = 1; }
      runTo(hit, false);
      if (zoom.over) wholeMap(false);
    }
    var ptr = null;
    function onDown(e) {
      if (st.locked || confirmOpen) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      var q = local(e);
      ptr = { id: e.pointerId, x: q.x, y: q.y, t: now(), peek: false };
      stick = { x0: q.x, y0: q.y, dx: 0, dy: 0, m: 0, on: false };
      var mine = ptr;
      ptr.lp = setTimeout(function () { if (ptr === mine && !(stick && stick.on) && alive && !st.locked) { mine.peek = true; zoom.peek = true; zoom.intro = false; moving = true; kick(); } }, 480);
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      kick();
    }
    function onMoveP(e) {
      if (!ptr || e.pointerId !== ptr.id || !stick) return;
      var q = local(e), dx = q.x - stick.x0, dy = q.y - stick.y0, l = Math.hypot(dx, dy);
      if (!stick.on && l > 14 && !ptr.peek) { stick.on = true; segs = null; enterOnArrive = null; clearTimeout(ptr.lp); }
      if (stick.on) { stick.dx = l ? dx / l : 0; stick.dy = l ? dy / l : 0; stick.m = clamp((l - 8) / 48, 0, 1); }
      kick();
    }
    function onUp(e) {
      if (!ptr || e.pointerId !== ptr.id) return;
      var was = ptr, q = local(e), dragged = stick && stick.on; ptr = null; stick = null;
      clearTimeout(was.lp);
      if (was.peek) { zoom.peek = false; moving = true; kick(); return; }
      if (!dragged && e.type === 'pointerup' && Math.abs(q.x - was.x) < 16 && Math.abs(q.y - was.y) < 16 && now() - was.t < 650) tap(q.x, q.y);
      moving = true; kick();
    }
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMoveP);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    bGo.addEventListener('click', function () { if (!st.locked) { if (P.mode === 'inside') stepOut(); else tryEnter(near); kick(); } });
    bBack.addEventListener('click', function () { if (!st.locked) { stepOut(); kick(); } });

    function doResize(ts) {
      roPending = 0;
      if (!alive) return;
      var m = measure(stage), first = !view.w;
      wrap.classList.toggle('dzm-compact', m.h > 0 && m.h < 480);
      wrap.classList.toggle('dzm-tiny', m.h > 0 && m.h < 340);
      if (!view.resize(m.w, m.h, m.sf)) { if (view.w) { measureFocus(); kick(); } return; }
      panelKey = ''; panelUpdate(false);
      var whole = zoom.intro || zoom.over || zoom.peek, b = map.box;
      if (first && whole) view.f = view.overview();
      if (whole) { var c = wholeCam(); view.cx = c.x; view.cy = c.y; } else followCam(0, null);
      view.place();
      if (first) { sizedTs = typeof ts === 'number' ? ts : -1; if (!raf) root.requestAnimationFrame(drawOnce); }
      else drawOnce();
    }
    if (root.ResizeObserver) {
      ro = new root.ResizeObserver(function () { if (!roPending) roPending = root.requestAnimationFrame(doResize); });
      ro.observe(stage);
      // the panel or the button bar changing size on its own (a late web font, the page's styles): measure again
      ro.observe(panel); ro.observe(ctrl);
    } else root.addEventListener('resize', doResize);
    near = nearest();
    refreshHud();
    roPending = root.requestAnimationFrame(doResize);
    if (!st.locked) kick();
    setTimeout(function () { if (alive && typeof o.onMove === 'function' && !mv.last) sendMove(moveState()); }, 0);

    function destroy() {
      if (!alive) return;
      alive = false;
      if (raf) root.cancelAnimationFrame(raf);
      if (roPending) root.cancelAnimationFrame(roPending);
      raf = 0; clearTimeout(mv.timer);
      var oi = onImage.indexOf(redrawSoon); if (oi >= 0) onImage.splice(oi, 1);
      root.removeEventListener('keydown', onKeyDown); root.removeEventListener('keyup', onKeyUp);
      root.removeEventListener('blur', onBlur); doc.removeEventListener('visibilitychange', onVis);
      if (ro) ro.disconnect(); else root.removeEventListener('resize', doResize);
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }
    return {
      update: function (u) {
        if (!alive || !u) return;
        var shown = true;
        if (Array.isArray(u.options)) shown = relock(u.options);
        if ('acc' in u) P.acc = u.acc != null ? String(u.acc) : null;
        if ('open' in u) st.open = !!u.open;
        if ('mood' in u && MOOD[u.mood] && u.mood !== st.mood) { st.mood = u.mood; view.setMood(u.mood); }
        if ('current' in u) st.current = u.current || null;
        if ('voteLocked' in u && !!u.voteLocked !== st.voteLocked) {
          st.voteLocked = !!u.voteLocked; panelKey = '';
          if (st.voteLocked && P.mode === 'inside') { keys.u = keys.d = keys.l = keys.r = 0; stick = null; segs = null; enterOnArrive = null; appr = null; }
        }
        if ('locked' in u && !!u.locked !== st.locked) {
          st.locked = !!u.locked;
          if (st.locked) { keys.u = keys.d = keys.l = keys.r = 0; stick = null; segs = null; enterOnArrive = null; if (confirmOpen) closeConfirm(false); }
        }
        refreshHud();
        if (st.locked) { if (raf) { root.cancelAnimationFrame(raf); raf = 0; } drawOnce(); }
        else { moving = true; kick(); }
        return shown;
      },
      goTo: function (id, opt) {
        var it = byId[id === 'leave' ? 'leave' : id];
        if (!alive || !it || st.locked || !it.node) return false;
        var enter = !!(opt && opt.enter) && (it.type === 'option' || it.type === 'exit');
        if (P.mode === 'inside' && P.item === it) return true;
        if (st.voteLocked && (P.mode === 'inside' || enter)) { flashHint(); return false; }
        if (P.mode === 'inside') stepOut();
        if (P.mode === 'exiting') P.k = 1;
        if (enter && (!st.open || it.locked)) { runTo(it, false); flashHint(); return false; }
        if (enter && it.type === 'exit' && atItem(it) && P.mode === 'free') { openConfirm(); return true; }
        runTo(it, enter);
        return true;
      },
      destroy: destroy,
      emote: emote,
      say: say,       // corridor talk: my own line, over my character for 2.5 s
      heard: heard,   // a line someone said to me: (text, their team id), beside my character for 3 s
      // for tests and debugging
      state: function () {
        return { p: { x: P.x, y: P.y }, mode: P.mode, item: P.item && P.item.id, current: st.current, near: near && near.id, open: st.open, locked: st.locked, voteLocked: st.voteLocked,
          running: !!raf, moving: !!(segs && segs.length) || P.amp > .05, confirm: confirmOpen, zoom: view.s * view.f, whole: zoom.intro || zoom.over || zoom.peek, cam: { x: view.cx, y: view.cy },
          // where the middle of the player's sprite is: off, -0.5..0.5 across the map area the camera frames (0 is the middle);
          // me, in stage pixels. area is the map above the panel as it is on screen now, frameH the height the camera
          // frames, which follows a new panel size within about 0.2 s
          off: { x: (camPoint().x - view.cx) * view.s * view.f / view.w, y: (camPoint().y - view.cy) * view.s * view.f / Math.max(1, view.h - view.fh) },
          me: { x: view.w / 2 + (camPoint().x - view.cx) * view.s * view.f, y: (view.h - view.fh) / 2 + (camPoint().y - view.cy) * view.s * view.f },
          area: { w: view.w, h: Math.max(0, view.h - view.focusH) }, frameH: Math.max(0, view.h - view.fh),
          talk: { said: mine ? mine.text : null, saidAt: mine && mine.r || null, heard: heardL.map(function (b) { return { text: b.text, team: b.look.id, at: b.r || null }; }) },
          minLabelPx: Math.round(view.minLabel * view.s * view.f * 10) / 10,   // the smallest card label, CSS px on screen
          items: items.map(function (it) {
            var r = { id: it.id, type: it.type, x: it.x, y: it.y, size: it.size || 0, locked: !!it.locked, door: it.node ? { x: it.node.x, y: it.node.y } : null };
            if (it.type === 'option' && view.w) {   // the card on screen, CSS px: its plaque to the bottom of its sign
              var a = view.toScreen(it.x - it.size / 2, it.y - it.size / 2 - 16), b = view.toScreen(it.x + it.size / 2, it.y + it.size / 2 + 4 + SIGN);
              r.screen = { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
            }
            return r;
          }) };
      },
      screenOf: function (id) {
        var it = byId[id]; if (!it) return null;
        var m = measure(stage), s = view.toScreen(it.x, it.y);
        return { x: m.r.left + s.x * m.sf, y: m.r.top + s.y * m.sf };
      },
      stats: function () { return { costs: stats.costs.slice(), frames: stats.frames.slice() }; },
      resetStats: function () { stats.costs.length = 0; stats.frames.length = 0; },
      el: wrap
    };
  }

  /* ------------------------------------------------------------------ the projector while phones vote: every player's character, live */
  var LIVE_ENTER = 420, LIVE_EXIT = 360, LIVE_H = 50;
  function exitBox(map) { return { x: map.exit.x - 8, y: map.exit.y - 112, size: 104 }; }
  function live(container, opts) {
    if (!container || !doc) return null;
    injectCSS();
    var o = opts || {}, map = buildMap({ sceneId: o.sceneId, options: o.options, leave: o.leave }), byId = map.byId;
    var wrap = el('div', 'dzm dzm-live', container), stage = el('div', 'dzm-stage', wrap), cv = el('canvas', 'dzm-cv', stage);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Where everyone is walking right now');
    var view = new MapView(cv, map, { mood: o.mood, fit: true }), mood = view.mood;
    var looks = {}, A = {}, list = [], open = !!o.open, locked = false, alive = true, raf = 0, ro = null, roPending = 0, sizedTs = -1;
    var FREE = o.freeWalk !== false;   // avatars walk straight to where each phone says (free walking); false: along the paths
    warmPix();
    var lastSim = 0, lastDraw = 0, stats = { costs: [], frames: [] }, reduced = !!o.reducedMotion, eb = map.exit ? exitBox(map) : null, DEF = '#BFB8A8';
    var talks = [], saysTotal = 0, talkT = 0;   // corridor talk: the bubbles up now (at most TALK_MAX), and how many were said
    (o.teams || []).forEach(function (t) { if (t && t.id != null) looks[t.id] = teamLook(t.id, t); });
    function lookOf(team) { return looks[team] || (looks[team] = teamLook(team, null)); }
    var WALK = SPEED * .82, RUN = WALK * 2.6, q = {};
    function avatar(cid) {
      var h = hash(cid), pos = atNode(map, map.hub.node);
      return { cid: String(cid), team: null, look: lookOf(null), color: DEF, pos: pos, segs: [], x: map.hub.x, y: map.hub.y,
        jx: ((h & 255) / 255 - .5) * 44, jy: (((h >> 8) & 255) / 255 - .5) * 26, spread: 1.4, ph: (h % 628) / 100, amp: 0, face: 1, fx: 1,
        phase: 'pop', t0: now(), alpha: 1, sc: 0, tmode: 'free', titem: null, near: null, inItem: null, emo: null, pipAt: 0, gone: 0 };
    }
    function enterable(it) { return it && (it.type === 'option' || it.type === 'exit'); }
    function posFrom(p, a) {
      var pp = p.p && typeof p.p === 'object' ? p.p : null;
      if (pp && isFinite(pp.x) && isFinite(pp.y)) return project(map, +pp.x, +pp.y);
      if (isFinite(p.x) && isFinite(p.y)) return project(map, +p.x, +p.y);
      var at = byId[p.item] || byId[p.near];
      if (!at && typeof p.u === 'number' && root.DZWalk && root.DZWalk.buildScene) {      // a phone still on the corridor (walk.js)
        try {
          var sc = root.DZWalk.buildScene({ sceneId: o.sceneId, options: o.options, leave: o.leave }, 196, 132), wi = sc.items[clamp(Math.round(p.u), 0, sc.items.length - 1)];
          at = wi && byId[wi.id];
        } catch (e) { at = null; }
      }
      if (at && at.node) return atNode(map, at.node);
      return null;
    }
    function goInside(a, it) { a.phase = 'in'; a.inItem = it; a.pipAt = now(); a.pos = atNode(map, it.node); pointAt(a.pos.e, a.pos.s, q); a.x = q.x; a.y = q.y; }
    function retarget(a) {
      if (a.phase === 'in' || a.phase === 'enter') {
        if (a.tmode === 'inside' || a.tmode === 'entering') { if (a.titem === (a.inItem && a.inItem.id)) return; }
        a.phase = 'exit'; a.t0 = now();
        return;
      }
      if (a.phase === 'exit' || !a.target) return;
      a.segs = route(map, a.pos, a.target);
    }
    function step(dt, t) {
      var busy = false;
      for (var ti = talks.length - 1; ti >= 0; ti--) if (t - talks[ti].t0 > TALK_MS || talks[ti].a.gone) talks.splice(ti, 1);
      if (talks.length) busy = true;
      for (var i = list.length - 1; i >= 0; i--) {
        var a = list[i], ox = a.x;
        if (a.gone) { a.alpha = 1 - (t - a.gone) / 400; busy = true; if (a.alpha <= 0) { list.splice(i, 1); delete A[a.cid]; } continue; }
        if (a.emo && t - a.emo.t0 > EMOTE_MS) a.emo = null;
        if (a.emo) busy = true;
        if (a.phase === 'pop') { a.sc = backOut((t - a.t0) / 320); busy = true; if (t - a.t0 >= 320) { a.phase = 'walk'; a.sc = 1; retarget(a); } }
        if ((a.phase === 'walk' || a.phase === 'pop') && FREE) {
          // free maps: straight to the point the phone reported, or to the door of the place it is going into
          var dist = 0, inTo = (a.tmode === 'entering' || a.tmode === 'inside') && enterable(byId[a.titem]) ? byId[a.titem] : null, gl = inTo ? inTo.node : a.goal;
          if (gl) {
            var gx = gl.x - a.x, gy = gl.y - a.y, rem = Math.hypot(gx, gy);
            if (rem > .01) { var v = rem > 220 ? RUN : rem > 90 ? WALK * 1.25 : WALK, dd = Math.min(rem, v * dt); a.x += gx / rem * dd; a.y += gy / rem * dd; dist = dd; busy = true; }
          }
          if (inTo && Math.hypot(inTo.node.x - a.x, inTo.node.y - a.y) < 2) { a.phase = 'enter'; a.inItem = inTo; a.t0 = t; }
          if (Math.abs(a.x - ox) > .02) a.face = a.x > ox ? 1 : -1;
          else if (a.tface) a.face = a.tface;
          a.amp = damp(a.amp, dist > 0 ? 1 : 0, 9, dt); a.ph += dist * TAU / 50;
          a.spread = damp(a.spread, dist > 0 ? .5 : 1.9, 3, dt);
          if (a.amp > .02 || Math.abs(a.spread - 1.9) > .02) busy = true;
        } else if (a.phase === 'walk' || a.phase === 'pop') {
          var dist = 0;
          if (a.segs.length) {
            var rem = routeLen(a.segs), v = rem > 220 ? RUN : rem > 90 ? WALK * 1.25 : WALK, d = Math.min(rem, v * dt);
            follow(a.pos, a.segs, d); dist = d; busy = true;
          }
          pointAt(a.pos.e, a.pos.s, q); a.x = q.x; a.y = q.y;
          if (!a.segs.length && (a.tmode === 'entering' || a.tmode === 'inside') && enterable(byId[a.titem])) {
            var it = byId[a.titem];
            if (Math.hypot(it.node.x - a.x, it.node.y - a.y) < 2) { a.phase = 'enter'; a.inItem = it; a.t0 = t; }
            else a.segs = route(map, a.pos, atNode(map, it.node));
          }
          if (Math.abs(a.x - ox) > .02) a.face = a.x > ox ? 1 : -1;
          else if (!a.segs.length && a.tface) a.face = a.tface;
          a.amp = damp(a.amp, dist > 0 ? 1 : 0, 9, dt); a.ph += dist * TAU / 50;
          a.spread = damp(a.spread, dist > 0 ? .5 : 1.9, 3, dt);
          if (a.amp > .02 || Math.abs(a.spread - 1.9) > .02) busy = true;
        } else if (a.phase === 'enter') {
          busy = true;
          if (t - a.t0 >= (a.inItem.type === 'exit' ? LIVE_ENTER * 2 : LIVE_ENTER)) { a.phase = 'in'; a.pipAt = t; }
        } else if (a.phase === 'exit') {
          busy = true;
          if (t - a.t0 >= LIVE_EXIT) { a.phase = 'walk'; a.pos = atNode(map, a.inItem.node); a.x = a.inItem.node.x; a.y = a.inItem.node.y; a.inItem = null; a.segs = a.target ? route(map, a.pos, a.target) : []; }
        } else if (a.phase === 'in' && t - a.pipAt < 300) busy = true;
        var fd = a.face - a.fx;
        if (Math.abs(fd) > .01) { a.fx = damp(a.fx, a.face, 14, dt); busy = true; } else a.fx = a.face;
      }
      return busy;
    }
    function geo(a, t) {   // where to draw a, and how
      var x = a.x + a.jx * a.spread, y = a.y + a.jy * a.spread * .7, sc = a.phase === 'pop' ? a.sc : 1, al = a.gone ? Math.max(0, a.alpha) : 1, it = a.inItem;
      if ((a.phase === 'enter' || a.phase === 'exit') && it) {
        var k = a.phase === 'enter' ? ease((t - a.t0) / (it.type === 'exit' ? LIVE_ENTER * 2 : LIVE_ENTER)) : 1 - ease((t - a.t0) / LIVE_EXIT);
        if (it.type === 'exit' && map.out) { x = lerp(it.node.x, map.out.x - 30, k); y = lerp(it.node.y, map.out.y, k); al *= 1 - k; }
        else { x = lerp(it.node.x + a.jx * .5, it.x, k); y = lerp(it.node.y, it.y + it.size * .3, k); sc *= 1 - .45 * k; al *= 1 - .9 * k; }
      }
      return { x: x, y: y, sc: sc, al: al };
    }
    // where a talk bubble hangs from: over the head, or over the pip of someone inside a place. Device pixels, or null.
    function headOf(a, out) {
      if (a.phase === 'in') { if (a.pipX == null) return null; out.x = a.pipX * view.K + view.OX; out.y = a.pipY * view.K + view.OY - 8 * view.dpr; return out; }
      if (a.headX == null) return null;
      out.x = a.headX; out.y = a.headY; return out;
    }
    /* talk bubbles: oldest first, each above its speaker; one in the way of another (or of a "!") moves to the nearest
       clear spot beside, above or below, and keeps that spot while it stays clear. Then, bottom to top: the dotted arcs
       to whoever was spoken to, every tail, the "!" marks, every body. */
    var hq = {}, hq2 = {};
    function drawTalks(g, t) {
      var d = view.dpr, px = Math.round(clamp(26 * view.w / 1920, 13, 30) * d), maxW = Math.round(px * 11), m = Math.round(6 * d);
      var W = view.w * d, H = view.h * d, dts = talkT ? Math.min(.1, (t - talkT) / 1000) : 0, R = Math.round(px * .5), i, j, b, age, k;
      talkT = t;
      var placed = [], made = 0;
      for (i = 0; i < talks.length; i++) {   // the "!" marks first, for the whole time they may show: bubbles keep off them
        b = talks[i]; b.bang = null;
        if (!b.to || b.to.gone || t - b.t0 > TALK_TO_MS || !headOf(b.to, hq2)) continue;
        b.bang = { x: hq2.x, y: hq2.y - R - 2 * d };
        placed.push({ x: b.bang.x - R - 2, y: b.bang.y - R - 2, w: 2 * R + 4, h: 2 * R + 4 });
      }
      for (i = 0; i < talks.length; i++) {
        b = talks[i]; b.on = false;
        if (!headOf(b.a, hq)) continue;
        if (!b.card || b.card.px !== px || b.card.color !== b.a.color) {   // at most 4 painted a frame: a burst spreads out
          if (made >= 4) continue;
          b.card = talkCard(b.text, px, maxW, b.a.color, null); b.card.color = b.a.color; made++;
        }
        var cw = b.card.w + b.card.bw * 2, ch = b.card.h + b.card.bw * 2, tl = Math.round(px * .45);
        var nx = clamp(hq.x - cw / 2, m, W - cw - m), ny = clamp(hq.y - tl - ch, m, H - ch - m), spot = null;
        if (!boxHit(nx, ny, cw, ch, placed, m)) spot = [nx, ny];
        else if (b.dx != null && nx + b.dx >= m && nx + b.dx + cw <= W - m && ny + b.dy >= m && ny + b.dy + ch <= H - m && !boxHit(nx + b.dx, ny + b.dy, cw, ch, placed, m)) spot = [nx + b.dx, ny + b.dy];
        else spot = clearSpot(nx, ny, cw, ch, placed, m, W, H) || [nx, ny];
        b.dx = spot[0] - nx; b.dy = spot[1] - ny;
        placed.push({ x: spot[0], y: spot[1], w: cw, h: ch });
        if (b.ox == null || !dts) { b.ox = b.dx; b.oy = b.dy; }
        else { b.ox = damp(b.ox, b.dx, 12, dts); b.oy = damp(b.oy, b.dy, 12, dts); }
        b.on = true; b.hx = hq.x; b.hy = hq.y; b.x = nx + b.ox; b.y = ny + b.oy; b.w = cw; b.h = ch;
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.lineCap = 'round';
      for (i = 0; i < talks.length; i++) {   // arcs
        b = talks[i]; age = t - b.t0;
        if (!b.on || !b.bang) continue;
        var u = reduced ? 1 : Math.min(1, age / 320), fade = Math.min(1, (TALK_TO_MS - age) / 260);
        var sx0 = b.hx, sy0 = b.hy, ex = b.bang.x, ey = b.bang.y + R, cx = (sx0 + ex) / 2, cy = Math.min(sy0, ey) - Math.max(22 * d, Math.hypot(ex - sx0, ey - sy0) * .32);
        g.globalAlpha = .9 * fade; g.strokeStyle = b.a.color; g.lineWidth = Math.max(2, px * .13);
        g.setLineDash([.1, px * .32]); g.lineDashOffset = reduced ? 0 : -age / 28;
        g.beginPath();
        for (j = 0; j <= 14; j++) {
          var q = j / 14 * u * .86, mq = 1 - q;
          var qx = mq * mq * sx0 + 2 * mq * q * cx + q * q * ex, qy = mq * mq * sy0 + 2 * mq * q * cy + q * q * ey;
          if (j) g.lineTo(qx, qy); else g.moveTo(qx, qy);
        }
        g.stroke();
      }
      g.setLineDash([]); g.lineDashOffset = 0;
      for (i = 0; i < talks.length; i++) {   // tails
        b = talks[i]; if (!b.on) continue;
        age = t - b.t0; k = reduced ? 1 : .4 + .6 * backOut(age / 240);
        b.k = k; b.al = clamp((TALK_MS - age) / 400, 0, 1) * (reduced ? clamp(age / 150, 0, 1) : 1);
        g.setTransform(k, 0, 0, k, b.hx, b.hy); g.globalAlpha = b.al;
        b.join = talkTail(g, b.card, b.x - b.hx, b.y - b.hy, b.a.color);
      }
      for (i = 0; i < talks.length; i++) {   // "!" over whoever was spoken to, once the arc gets there
        b = talks[i]; age = t - b.t0 - 220;
        if (!b.on || !b.bang || age < 0) continue;
        var bang = bangOf(b.a.color, R), kb = reduced ? 1 : backOut(age / 220);
        g.setTransform(kb, 0, 0, kb, b.bang.x, b.bang.y); g.globalAlpha = clamp((TALK_TO_MS - 220 - age) / 220, 0, 1);
        g.drawImage(bang, -bang.width / 2, -bang.height / 2);
      }
      for (i = 0; i < talks.length; i++) {   // bodies
        b = talks[i]; if (!b.on) continue;
        g.setTransform(b.k, 0, 0, b.k, b.hx, b.hy); g.globalAlpha = b.al;
        talkBody(g, b.card, b.x - b.hx, b.y - b.hy, b.join, reduced ? null : t - b.t0);
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    }
    function render(ts) {
      var c0 = now(), g = view.g, K = view.K, t = ts, i, a;
      view.base();
      view.worldT();
      // places: who is inside, and a glint on clues someone is reading
      var inside = {}, nearSet = {};
      for (i = 0; i < list.length; i++) {
        a = list[i];
        if (a.phase === 'in' && a.inItem && !a.gone) (inside[a.inItem.id] || (inside[a.inItem.id] = [])).push(a);
        if (a.near && byId[a.near] && byId[a.near].type === 'clue' && a.phase === 'walk') nearSet[a.near] = 1;
      }
      Object.keys(nearSet).forEach(function (id) { var cl = byId[id]; glint(g, cl.x, cl.y - 14, t, .8); });
      Object.keys(inside).forEach(function (id) {
        var l = inside[id].sort(function (p, r) { return String(p.team).localeCompare(String(r.team)); }), it = byId[id];
        pips(g, it.type === 'exit' ? eb : it, l, t, 1);
        if (it.type === 'option') doingPlate(g, it, K, view.OX, view.OY, 13);
      });
      // people, back to front
      var draw = [];
      for (i = 0; i < list.length; i++) { a = list[i]; if (a.phase !== 'in') { a.gg = geo(a, t); draw.push(a); } }
      draw.sort(function (p, r) { return p.gg.y - r.gg.y; });
      var hp = LIVE_H * K;
      for (i = 0; i < draw.length; i++) {
        a = draw[i]; var gm = a.gg;
        if (gm.al <= .01 || gm.sc <= .01) continue;
        var X = gm.x * K + view.OX, Y = gm.y * K + view.OY, sprH;
        if (a.lx != null) a.dir = dirOf(gm.x - a.lx, gm.y - a.ly, a.dir, .02);
        a.lx = gm.x; a.ly = gm.y;
        var pf = pixFrame(a.team, a.dir || 0, a.phase === 'walk' && a.amp > .3 ? stepOf(a.ph) : 0, a.acc);
        ring(g, a.color, X, Y, hp * .9 * gm.sc, gm.al * .9);
        if (pf) sprH = drawPix(g, pf, X, Y, hp * gm.sc, gm.al);
        else { var spr = charFor(a.look, hp); puppet(g, spr, X, Y, gm.sc, a.fx, a.ph, a.phase === 'walk' ? a.amp : .5, reduced ? 0 : .01 * Math.sin(t / 700 + a.jx), gm.al); sprH = spr.height * gm.sc; }
        a.headX = X; a.headY = Y - sprH - 4 * view.dpr;
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
      for (i = 0; i < list.length; i++) {
        a = list[i]; if (!a.emo || a.gone) continue;
        var bx = a.headX, by = a.headY;
        if (a.phase === 'in') { bx = a.pipX * K + view.OX; by = a.pipY * K + view.OY - 8 * view.dpr; }
        if (bx == null) continue;
        if (!bubble(g, bx, by, a.emo.g, t - a.emo.t0, K * 1.05)) a.emo = null;
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
      if (talks.length) drawTalks(g, t);
      if (locked) { g.fillStyle = 'rgba(0,0,0,.26)'; g.fillRect(0, 0, cv.width, cv.height); }
      var cost = now() - c0;
      stats.costs.push(cost); if (lastDraw) stats.frames.push(ts - lastDraw);
      if (stats.costs.length > 900) { stats.costs.splice(0, 300); stats.frames.splice(0, 300); }
      lastDraw = ts;
    }
    var busyLast = true;
    function frame(ts) {
      raf = 0;
      if (!alive || locked || doc.hidden) return;
      raf = root.requestAnimationFrame(frame);
      if (!view.w || ts === sizedTs) return;
      if (!busyLast && lastDraw && ts - lastDraw < 30) return;      // idle: about 30 fps
      var dt = lastSim ? Math.min(.05, (ts - lastSim) / 1000) : 1 / 60;
      lastSim = ts;
      busyLast = step(dt, ts); render(ts);
    }
    function kick() { busyLast = true; if (!raf && alive && !locked && !doc.hidden) { lastSim = 0; raf = root.requestAnimationFrame(frame); } }
    function drawOnce() { if (alive && view.w) { step(0, now()); render(now()); } }
    function redrawSoon() { if (alive) { if (raf) busyLast = true; else if (view.w) root.requestAnimationFrame(drawOnce); } }
    onImage.push(redrawSoon);
    function onVis() { if (!doc.hidden) kick(); }
    doc.addEventListener('visibilitychange', onVis);
    function doResize(ts) {
      roPending = 0;
      if (!alive) return;
      var m = measure(stage), first = !view.w;
      if (!view.resize(m.w, m.h, m.sf)) return;
      if (first) { sizedTs = typeof ts === 'number' ? ts : -1; if (!raf) root.requestAnimationFrame(drawOnce); }
      else drawOnce();
    }
    if (root.ResizeObserver) {
      ro = new root.ResizeObserver(function () { if (!roPending) roPending = root.requestAnimationFrame(doResize); });
      ro.observe(stage);
    } else root.addEventListener('resize', doResize);
    roPending = root.requestAnimationFrame(doResize); kick();

    return {
      // p: { team, p: {x, y}, mode: 'free'|'entering'|'inside'|'leaving', item, near, face }, as the phone's onMove sent it
      set: function (cid, p) {
        if (!alive || cid == null || !p) return;
        var a = A[cid], fresh = !a;
        if (fresh) { a = A[cid] = avatar(cid); list.push(a); }
        if (a.gone) { a.gone = 0; a.alpha = 1; }
        if (p.team != null && p.team !== a.team) { a.team = p.team; a.look = lookOf(p.team); a.color = a.look.color || DEF; }
        if (p.acc != null) a.acc = String(p.acc).slice(0, 24);
        else if (a.acc == null && spritesApi() && typeof spritesApi().defaultAcc === 'function') { try { a.acc = spritesApi().defaultAcc(String(cid)); } catch (e) { a.acc = 'none'; } }
        var md = p.mode === 'entering' || p.mode === 'inside' || p.mode === 'leaving' ? p.mode : 'free';
        a.tmode = md; a.titem = p.item != null && byId[p.item] ? String(p.item) : null;
        a.near = p.near != null ? String(p.near) : null;
        a.tface = p.face === -1 || p.face === 1 ? p.face : 0;
        var tg = posFrom(p, a);
        if (tg) a.target = tg;
        var raw = p.p && typeof p.p === 'object' ? p.p : p;
        // free maps walk straight to the reported point; a phone that sends only a place (walk.js) to that place
        a.goal = !FREE ? null : isFinite(raw.x) && isFinite(raw.y) ? { x: clamp(+raw.x, -60, 1060), y: clamp(+raw.y, -60, 1200) } : tg ? pointAt(tg.e, tg.s, {}) : a.goal;
        if (fresh && (md === 'inside' || md === 'entering') && enterable(byId[a.titem])) { goInside(a, byId[a.titem]); a.sc = 1; }
        else retarget(a);
        kick();
      },
      remove: function (cid) { var a = A[cid]; if (alive && a && !a.gone) { a.gone = now(); kick(); } },
      emote: function (cid, glyph) { var a = A[cid]; if (alive && a) { a.emo = { g: glyphOf(glyph), t0: now() }; kick(); } },
      // corridor talk: cid says a line; opt.to, whoever it was said to. False when cid has no character on the map.
      say: function (cid, text, opt) {
        var a = A[cid], s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 140);
        if (!alive || !a || a.gone || !s) return false;
        for (var i = talks.length - 1; i >= 0; i--) if (talks[i].a === a) talks.splice(i, 1);   // one bubble per speaker
        var to = opt && opt.to != null ? A[opt.to] : null;
        talks.push({ a: a, text: s, to: to && to !== a && !to.gone ? to : null, t0: now(), card: null, ox: null, oy: null });
        while (talks.length > TALK_MAX) talks.shift();
        saysTotal++; kick();
        return true;
      },
      setOpen: function (b) { open = !!b; kick(); },
      setMood: function (m) { if (alive && MOOD[m]) { view.setMood(m); mood = m; kick(); if (locked && view.w) render(now()); } },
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
        var oi = onImage.indexOf(redrawSoon); if (oi >= 0) onImage.splice(oi, 1);
        doc.removeEventListener('visibilitychange', onVis);
        if (ro) ro.disconnect(); else root.removeEventListener('resize', doResize);
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      stats: function () {
        var inside = 0; list.forEach(function (a) { if (a.phase === 'in' && !a.gone) inside++; });
        return { avatars: list.filter(function (a) { return !a.gone; }).length, inside: inside, bubbles: talks.length, saysTotal: saysTotal, costs: stats.costs.slice(), frames: stats.frames.slice() };
      },
      resetStats: function () { stats.costs.length = 0; stats.frames.length = 0; },
      state: function () {
        return { running: !!raf, locked: locked, open: open, mood: mood, scale: view.s,
          items: map.items.map(function (it) { return { id: it.id, type: it.type, x: it.x, y: it.y, door: it.node ? { x: it.node.x, y: it.node.y } : null }; }),
          avatars: list.map(function (a) { return { cid: a.cid, team: a.team, x: a.x, y: a.y, phase: a.phase, item: a.inItem ? a.inItem.id : null, gone: !!a.gone,
            moving: a.segs.length > 0 || a.amp > .02, spread: Math.round(a.spread * 100) / 100, fx: Math.round(a.fx * 100) / 100, face: a.face }; }),
          // talk bubbles as last drawn, in CSS pixels
          talks: talks.map(function (b) { var d = view.dpr; return { cid: b.a.cid, to: b.to ? b.to.cid : null, text: b.text, on: !!b.on, x: b.x / d, y: b.y / d, w: b.w / d, h: b.h / d }; }) };
      },
      el: wrap
    };
  }

  /* ------------------------------------------------------------------ the projector at resolving: each team walks to what it decided */
  function nameTag(g, txt, x, y, color) {
    g.font = '800 13px ' + MONO;
    var w = textW(g, txt) + 14;
    g.fillStyle = 'rgba(7,9,13,.86)'; rr(g, x - w / 2, y, w, 21, 5); g.fill();
    g.fillStyle = color; g.fillRect(x - w / 2 + 4, y + 17, w - 8, 2);
    g.fillStyle = '#F2EEE6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, y + 10);
  }
  function replay(container, opts) {
    if (!container || !doc) return null;
    injectCSS();
    var o = opts || {}, map = buildMap({ sceneId: o.sceneId, options: o.options, leave: o.leave }), byId = map.byId;
    var wrap = el('div', 'dzm dzm-replay', container), stage = el('div', 'dzm-stage', wrap), cv = el('canvas', 'dzm-cv', stage);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Where each team went this week');
    var view = new MapView(cv, map, { mood: o.mood, fit: true }), reduced = !!o.reducedMotion;
    var D = Math.max(1500, +o.duration || 4500), TM = (o.teams || []).slice(0, 8), walkers = [], counts = {}, slots = {}, maxLen = 1, maxDelay = 0;
    TM.forEach(function (tm, i) {
      var dest = tm.optionId === 'leave' ? map.exit : tm.optionId && tm.optionId !== 'drift' ? byId[tm.optionId] || null : null;
      if (dest && dest.type !== 'option' && dest.type !== 'exit') dest = null;
      var look = teamLook(tm.id, tm), start = atNode(map, map.hub.node);
      var w = { look: look, name: (look.name || tm.id || '') + (dest ? '' : ' ?'), dest: dest, pos: start, segs: dest ? route(map, start, atNode(map, dest.node)) : [],
        ox: (i - (TM.length - 1) / 2) * 30, oy: (i % 2) * 10, x: map.hub.x, y: map.hub.y, ph: i * 1.7, amp: 0, face: 1, fx: 1,
        state: 'wait', delay: i * 240, tArr: 0, k: 0, slot: 0 };
      if (dest) { counts[dest.id] = (counts[dest.id] || 0) + 1; maxLen = Math.max(maxLen, routeLen(w.segs)); maxDelay = Math.max(maxDelay, w.delay); }
      walkers.push(w);
    });
    walkers.forEach(function (w) { if (w.dest) { var n = counts[w.dest.id], s = slots[w.dest.id] = (slots[w.dest.id] || 0) + 1; w.slot = (s - 1 - (n - 1) / 2) * 34; } });
    var speed = clamp(maxLen / Math.max(.6, (D * .62 - maxDelay) / 1000), 140, 720);
    var raf = 0, alive = true, t0 = 0, lastTs = 0, done = false, ro = null, roPending = 0, sizedTs = -1, q = {};
    function update(ts, dt) {
      var t = ts - t0, settled = true;
      for (var i = 0; i < walkers.length; i++) {
        var w = walkers[i], ox = w.x;
        if (w.state === 'wait' && t >= w.delay) w.state = w.dest ? 'walk' : 'drift';
        if (w.state === 'walk') {
          var left = follow(w.pos, w.segs, speed * dt), moved = speed * dt - left;
          pointAt(w.pos.e, w.pos.s, q); w.x = q.x; w.y = q.y;
          w.amp = damp(w.amp, 1, 10, dt); w.ph += moved * TAU / 56;
          var f = clamp(1 - routeLen(w.segs) / 80, 0, 1);      // ease the fan-out offset into the door slot
          w.ox = lerp(w.ox, w.dest.type === 'exit' ? 0 : w.slot, f * .2); w.oy = lerp(w.oy, 0, f * .2);
          if (!w.segs.length) { w.tArr = ts; w.state = w.dest.type === 'exit' ? 'leave' : 'there'; }
        } else w.amp = damp(w.amp, 0, 9, dt);
        if (w.state === 'there') { w.ox = damp(w.ox, w.slot, 8, dt); w.oy = damp(w.oy, 0, 8, dt); }
        if (w.state === 'leave') { w.k = clamp((ts - w.tArr) / (LEAVE_MS * 1.3), 0, 1); w.ph += dt * 7; w.amp = .8; }
        if (w.state === 'drift') {
          var dtm = t - w.delay;
          w.face = dtm % 1200 < 600 ? 1 : -1;
          if (dtm < 2400) settled = false;
        }
        if (Math.abs(w.x - ox) > .02) w.face = w.x > ox ? 1 : -1;
        w.fx = damp(w.fx, w.face, 14, dt);
        if (w.state === 'wait' || w.state === 'walk') settled = false;
        else if (w.state === 'leave' && w.k < 1) settled = false;
        else if (w.state === 'there' && ts - w.tArr < 500) settled = false;
      }
      if (!done && settled && t >= D) { done = true; call(o.onDone); }
    }
    function render(ts) {
      var g = view.g, K = view.K, t = ts - t0, i, w;
      view.base(); view.worldT();
      // teams that arrived: their colours on the card
      var at = {};
      walkers.forEach(function (w2) { if (w2.state === 'there' && w2.dest) (at[w2.dest.id] || (at[w2.dest.id] = [])).push({ color: w2.look.color, team: w2.look.id, pipAt: w2.tArr }); });
      Object.keys(at).forEach(function (id) { pips(g, byId[id], at[id], ts, 1); cardMark(g, byId[id], 'near', ts); });
      var order = walkers.slice().sort(function (a, b) { return (a.y + a.oy) - (b.y + b.oy); }), hp = 60 * K;
      for (i = 0; i < order.length; i++) {
        w = order[i];
        var x = w.x + w.ox, y = w.y + w.oy, al = 1, sc = 1;
        if (w.state === 'leave' && map.exit) { x = lerp(map.exit.x, map.out.x - 20, ease(w.k)); y = lerp(map.exit.y, map.out.y, ease(w.k)); al = 1 - w.k; }
        if (al <= .01) continue;
        var X = x * K + view.OX, Y = y * K + view.OY, spr = charFor(w.look, hp);
        var hop = w.state === 'drift' && !reduced ? Math.abs(Math.sin((t - w.delay) / 190)) * .5 : 0;
        ring(g, w.look.color, X, Y, hp * .9, al * .9);
        puppet(g, spr, X, Y, sc, w.fx, w.state === 'drift' ? (t - w.delay) / 190 : w.ph, w.state === 'walk' || w.state === 'leave' ? w.amp : hop, 0, al);
        g.setTransform(K, 0, 0, K, view.OX, view.OY); g.globalAlpha = al;
        nameTag(g, w.name, x, y + 8, w.look.color);
        g.globalAlpha = 1;
        if (w.state === 'drift') bubble(g, X, Y - spr.height - 4 * view.dpr, '?', (t - w.delay) % EMOTE_MS, K * 1.05);
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    }
    function frame(ts) {
      raf = 0;
      if (!alive) return;
      raf = root.requestAnimationFrame(frame);
      if (!view.w || ts === sizedTs) return;
      if (!t0) { t0 = ts; lastTs = ts; }
      var dt = Math.min(.05, (ts - lastTs) / 1000); lastTs = ts;
      update(ts, dt); render(ts);
      if (done && !doc.hidden) { root.cancelAnimationFrame(raf); raf = 0; }
    }
    function doResize(ts) {
      roPending = 0;
      if (!alive) return;
      var m = measure(stage), first = !view.w;
      if (!view.resize(m.w, m.h, m.sf)) return;
      if (first) sizedTs = typeof ts === 'number' ? ts : -1;
      else if (!raf) render(lastTs || now());
    }
    if (root.ResizeObserver) {
      ro = new root.ResizeObserver(function () { if (!roPending) roPending = root.requestAnimationFrame(doResize); });
      ro.observe(stage);
    } else root.addEventListener('resize', doResize);
    function redrawSoon() { if (alive && !raf && view.w) root.requestAnimationFrame(function () { if (alive && !raf) render(lastTs || now()); }); }
    onImage.push(redrawSoon);
    roPending = root.requestAnimationFrame(doResize);
    raf = root.requestAnimationFrame(frame);
    return {
      destroy: function () {
        if (!alive) return;
        alive = false;
        if (raf) root.cancelAnimationFrame(raf);
        if (roPending) root.cancelAnimationFrame(roPending);
        var oi = onImage.indexOf(redrawSoon); if (oi >= 0) onImage.splice(oi, 1);
        if (ro) ro.disconnect(); else root.removeEventListener('resize', doResize);
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      state: function () { return { done: done, walkers: walkers.map(function (w) { return { name: w.name, state: w.state, dest: w.dest ? w.dest.id : null, x: w.x, y: w.y }; }) }; },
      el: wrap
    };
  }

  /* ------------------------------------------------------------------ warm-up. prewarm(sceneId, width, height, opts) builds what the next
     view of this scene needs at this size (the still map and the characters), in idle slices, so it starts without a long frame.
     width, height: CSS pixels of the element that will hold it. opts: { phone: true for mount() (default: the projector, for live()
     and replay()), mood: 'high' | 'mid' | 'low' (all three if left out), scale: CSS transform scale of the element, options: the
     options the phone will get (day rounds lock the others) }. Returns true when work was queued. */
  function idleSlice(fn) { if (root.requestIdleCallback) root.requestIdleCallback(fn, { timeout: 400 }); else setTimeout(fn, 30); }
  // one job per idle slice; done, if given, once all have run (a job that throws is skipped, not retried)
  function runJobs(jobs, done) {
    var i = 0;
    (function next() {
      if (i >= jobs.length) { if (done) { try { done(); } catch (e) { /* the caller's own */ } } return; }
      idleSlice(function () { var job = jobs[i++]; try { job(); } catch (e) { /* skip it */ } next(); });
    })();
  }
  function preload(map) {
    map.cards.forEach(function (c) { optionPicture(c.id); });
    teamsOf().forEach(function (t) { teamPicture(t.id); });
  }
  function prewarm(sceneId, width, height, opts) {
    if (!doc || typeof doc.createElement !== 'function') return false;
    var o = opts || {}, w = Math.round(+width || 0), h = Math.round(+height || 0), sf = +o.scale || 1;
    if (w < 2 || h < 2) return false;
    var fit = !(o.phone || o.replay === false), moods = MOOD[o.mood] ? [o.mood] : ['mid', 'high', 'low'];
    var map = buildMap({ sceneId: sceneId, options: fit ? null : o.options, leave: o.leave }), stub = { width: 0, height: 0, getContext: function () { return null; } };
    var view = new MapView(stub, map, { fit: fit });
    if (!view.resize(w, h, sf)) return false;
    preload(map);
    var jobs = moods.map(function (m) { return function () { staticFor(map, view.K, m, view.R, view.fit, view.lab); }; });
    jobs.push(function () { teamsOf().forEach(function (t) { charFor(teamLook(t.id), (fit ? LIVE_H : 62) * view.K); ringFor(t.color); if (fit) charFor(teamLook(t.id), 60 * view.K); }); });
    if (fit) warmPix();
    runJobs(jobs, typeof o.onDone === 'function' ? o.onDone : null);   // opts.onDone: called once the work is done
    return true;
  }

  root.DZMap = {
    mount: mount, live: live, replay: replay, prewarm: prewarm, version: '1.0.0',
    // the geometry of a scene, the same on every screen: items with x, y and the point to stand at
    buildMap: function (o) { return buildMap(o || {}); }
  };
})(typeof window !== "undefined" ? window : globalThis);
