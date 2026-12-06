/* DAY ZERO pixel sprites: the four team animals (8 directions, 4-step walk, 9 accessories)
   and the 48x36 activity vignettes. Original pixel art, drawn procedurally from palette
   colours, small shapes and string grids, then cached as canvases on first use.
   Classic script, loads in Node too (no canvas there: the draw calls return null).
   Never use the em dash character in this file.

   API (window.DZSprites)
     frame(team, dir, step, acc)          32x32 canvas, feet point at (16, 31)
     draw(ctx, team, x, y, opts)          opts { dir, step, acc, scale, shadow }; x,y = feet point
     vignette(id, t)                      48x36 canvas; t = frame 0/1, or a time in ms (>= 2)
     drawVignette(ctx, id, x, y, w, h, t)
     dirFromVector(dx, dy)                0-7 = S, SE, E, NE, N, NW, W, SW (screen y grows down)
     stepFromDistance(d)                  walk step 0-3, one step every 10 map px
     ACCESSORIES                          [{ id, label }]
     defaultAcc(cid)                      a stable accessory id from a player id (never 'none')
     warm()                               optional: build all 1152 animal frames now (about 200 ms)
*/
(function (root) {
  'use strict';

  var SIZE = 32, FOOT_X = 16, FOOT_Y = 31, VW = 48, VH = 36, STEP_PX = 10;

  /* ------------------------------------------------------------ palette */
  var PAL = [[0, 0, 0, 0]], PIDX = {};
  function C(hex) {
    if (PIDX[hex] != null) return PIDX[hex];
    var n = parseInt(hex.slice(1), 16);
    PAL.push([(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]);
    PIDX[hex] = PAL.length - 1;
    return PIDX[hex];
  }

  /* ------------------------------------------------------------ pixel layer */
  function Layer(w, h) { this.w = w; this.h = h; this.d = new Uint16Array(w * h); }
  var LP = Layer.prototype;
  LP.px = function (x, y, c) {
    x = Math.floor(x); y = Math.floor(y);
    if (!c || x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.d[y * this.w + x] = c; return this;
  };
  LP.get = function (x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.d[y * this.w + x];
  };
  function inE(x, y, cx, cy, rx, ry) {
    var dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    return dx * dx + dy * dy <= 1.0001;
  }
  // ellipse; optional shade (bottom crescent) and light (upper-left spot)
  LP.ell = function (cx, cy, rx, ry, c, sh, li) {
    var x0 = Math.floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1), y0 = Math.floor(cy - ry - 1), y1 = Math.ceil(cy + ry + 1);
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      if (!inE(x, y, cx, cy, rx, ry)) continue;
      var col = c;
      if (sh && !inE(x, y, cx, cy - 1.8, rx, ry)) col = sh;
      else if (li && inE(x, y, cx - rx * 0.32, cy - ry * 0.42, rx * 0.36, ry * 0.3)) col = li;
      this.px(x, y, col);
    }
    return this;
  };
  LP.rect = function (x, y, w, h, c) {
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) this.px(x + i, y + j, c);
    return this;
  };
  // filled rect with a 1 px border
  LP.box = function (x, y, w, h, fill, out) {
    this.rect(x, y, w, h, out); if (w > 2 && h > 2) this.rect(x + 1, y + 1, w - 2, h - 2, fill);
    return this;
  };
  LP.hline = function (x, y, w, c) { return this.rect(x, y, w, 1, c); };
  LP.vline = function (x, y, h, c) { return this.rect(x, y, 1, h, c); };
  LP.line = function (x0, y0, x1, y1, c) {
    var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx - dy, n = 0;
    while (n++ < 200) {
      this.px(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * e;
      if (e2 > -dy) { e -= dy; x0 += sx; }
      if (e2 < dx) { e += dx; y0 += sy; }
    }
    return this;
  };
  LP.tri = function (ax, ay, bx, by, cx, cy, c) {
    var x0 = Math.floor(Math.min(ax, bx, cx)), x1 = Math.ceil(Math.max(ax, bx, cx)), y0 = Math.floor(Math.min(ay, by, cy)), y1 = Math.ceil(Math.max(ay, by, cy));
    function s(px, py, qx, qy, rx, ry) { return (px - rx) * (qy - ry) - (qx - rx) * (py - ry); }
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var px = x + 0.5, py = y + 0.5, d1 = s(px, py, ax, ay, bx, by), d2 = s(px, py, bx, by, cx, cy), d3 = s(px, py, cx, cy, ax, ay);
      var neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
      if (!(neg && pos)) this.px(x, y, c);
    }
    return this;
  };
  // string grid: map is { char: colourIndex }, '.' and ' ' are skipped
  LP.grid = function (x, y, rows, map) {
    for (var j = 0; j < rows.length; j++) for (var i = 0; i < rows[j].length; i++) {
      var ch = rows[j].charAt(i);
      if (ch !== '.' && ch !== ' ' && map[ch]) this.px(x + i, y + j, map[ch]);
    }
    return this;
  };
  // inner 1 px outline of everything drawn in this layer
  LP.outline = function (c) {
    var w = this.w, h = this.h, d = this.d, out = [];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = y * w + x;
      if (!d[i]) continue;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !d[i - 1] || !d[i + 1] || !d[i - w] || !d[i + w]) out.push(i);
    }
    for (var k = 0; k < out.length; k++) d[out[k]] = c;
    return this;
  };
  LP.over = function (src) {
    var a = this.d, b = src.d;
    for (var i = 0; i < a.length; i++) if (b[i]) a[i] = b[i];
    return this;
  };
  LP.flipX = function () {
    var w = this.w, h = this.h, d = this.d, n = new Uint16Array(d.length);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) n[y * w + x] = d[y * w + (w - 1 - x)];
    this.d = n; return this;
  };

  // draw shapes into their own layer, outline them as one silhouette, add details, then composite
  function part(L, oc, fill, detail) {
    var P = new Layer(L.w, L.h);
    fill(P);
    if (oc) P.outline(oc);
    if (detail) detail(P, oc);
    L.over(P);
    return P;
  }
  // draw only on the interior (non-outline) pixels of P
  function inside(P, oc, fn) {
    var T = new Layer(P.w, P.h);
    fn(T);
    for (var i = 0; i < T.d.length; i++) if (T.d[i] && P.d[i] && P.d[i] !== oc) P.d[i] = T.d[i];
  }

  /* ------------------------------------------------------------ canvas helpers */
  function mk(w, h) {
    if (typeof document !== 'undefined' && document.createElement) {
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv;
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    return null;
  }
  function toCanvas(L) {
    var cv = mk(L.w, L.h);
    if (!cv) return null;
    var g = cv.getContext('2d'), img = g.createImageData(L.w, L.h), px = img.data, d = L.d;
    for (var i = 0; i < d.length; i++) {
      var p = PAL[d[i]];
      px[i * 4] = p[0]; px[i * 4 + 1] = p[1]; px[i * 4 + 2] = p[2]; px[i * 4 + 3] = p[3];
    }
    g.putImageData(img, 0, 0);
    return cv;
  }

  /* ------------------------------------------------------------ walk pose */
  // step 0 contact (left/near foot forward), 1 pass (bob up), 2 contact mirrored, 3 pass
  function pose(step) {
    step = ((Math.floor(step) || 0) % 4 + 4) % 4;
    return { step: step, bob: (step & 1) ? -1 : 0, s: step === 0 ? 1 : step === 2 ? -1 : 0, wag: [0, 1, 0, -1][step] };
  }

  var EYE = C('#1B120C'), WH = C('#FFFFFF'), BLUSH = C('#FF8F8F');

  // 2x3 eye with a highlight; tall = 2x4 for the fish
  function eye(P, x, y, col, tall) {
    P.rect(x, y, 2, tall ? 4 : 3, col || EYE);
    P.px(x, y, WH);
    if (tall) P.px(x + 1, y + 2, WH);
  }

  function feet(L, v, p, f, fs, o, wide) {
    var s = p.s, y = wide ? 28 : 28.5, rx = wide ? 3.3 : 3, ry = wide ? 1.8 : 1.9, list;
    if (v === 0) list = [[12.5, y + (s > 0 ? 1 : 0)], [19.5, y + (s < 0 ? 1 : 0)]];
    else if (v === 4) list = [[12.5, y - (s > 0 ? 1 : 0)], [19.5, y - (s < 0 ? 1 : 0)]];
    else if (v === 1) list = [[13, y + (s > 0 ? 1 : 0)], [19.5, y + (s < 0 ? 1 : 0)]];
    else if (v === 3) list = [[12.5, y - (s > 0 ? 1 : 0)], [19, y - (s < 0 ? 1 : 0)]];
    else if (s === 1) list = [[12.5, y, 1], [19.5, y]];
    else if (s === -1) list = [[19.5, y, 1], [12.5, y]];
    else list = [[15, y, 1], [17, y - 1]];
    for (var i = 0; i < list.length; i++) {
      (function (q) {
        part(L, o, function (P) { P.ell(q[0], q[1], rx, ry, q[2] ? fs : f, q[2] ? null : fs); });
      })(list[i]);
    }
  }
  function arms(L, v, p, f, fs, o, ax) {
    var b = p.bob, s = p.s, y = 22 + b;
    ax = ax || 0;
    if (v === 2) {
      part(L, o, function (P) { P.ell(16 - s * 1.5, y + 0.5, 1.9, 2.6, f, fs); });
      return;
    }
    var lx = 9.5 - ax + (v === 1 ? 1 : v === 3 ? 0.5 : 0), rx = 22.5 + ax + (v === 1 ? 0.5 : v === 3 ? 0 : 0);
    part(L, o, function (P) {
      P.ell(lx, y + (s > 0 ? -1 : 0), 1.9, 2.6, f, fs);
      P.ell(rx, y + (s < 0 ? -1 : 0), 1.9, 2.6, f, fs);
    });
  }
  function bodyCx(v) { return v === 2 ? 15.5 : v === 1 ? 16.5 : v === 3 ? 16 : 16; }

  /* ------------------------------------------------------------ the animals */
  var DOG = {
    fur: C('#B8713A'), furS: C('#8C5127'), furL: C('#D9975C'), o: C('#3A2213'),
    ear: C('#7B4422'), earS: C('#5A3018'), tan: C('#F5D7A6'), tanS: C('#DDB47F'),
    nose: C('#22150E'), band: C('#FF4D5E'), bandS: C('#C9283A'), bandO: C('#5C1119'), tongue: C('#FF7C8C')
  };
  var CAT = {
    fur: C('#F7962E'), furS: C('#D2701A'), furL: C('#FFBD6B'), o: C('#5A2A07'), stripe: C('#C85A12'),
    cream: C('#FFEBCB'), creamS: C('#F2CB95'), pink: C('#FF9EB4'), nose: C('#FF6F8E'),
    scarf: C('#FFD93D'), scarfS: C('#E0A800'), scarfO: C('#6B4A00'), scarfL: C('#FFF08C')
  };
  var LIZ = {
    skin: C('#97DE3E'), skinS: C('#62A827'), skinL: C('#CFF57F'), o: C('#163A0C'), spot: C('#3F8A1E'),
    belly: C('#EAF6A2'), bellyS: C('#C9DD74'), scarf: C('#138A4A'), scarfS: C('#0C6435'), scarfO: C('#06321A'), scarfL: C('#8EF2BC')
  };
  var FISH = {
    body: C('#FFD43D'), bodyS: C('#EBA912'), bodyL: C('#FFF19A'), o: C('#1A3563'),
    fin: C('#2E8BFF'), finS: C('#1C5FC4'), finL: C('#8CCBFF'), lip: C('#FF8A5C'), mouth: C('#7A2A1A')
  };

  // head anchors for accessories: cx, top (first skull row), eyeY, eyes [x...], hw (half width at eyes)
  function anchors(cx, top, eyeY, eyes, hw, v) { return { cx: cx, top: top, eyeY: eyeY, eyes: eyes, hw: hw, v: v }; }

  function drawDog(L, v, p) {
    var k = DOG, b = p.bob, o = k.o, A;
    // far ear and tail behind the body
    if (v === 1) part(L, o, function (P) { P.ell(23.6, 11.5 + b, 2.6, 5, k.earS); });
    if (v === 3) part(L, o, function (P) { P.ell(9.4, 11.5 + b, 2.6, 5, k.earS); });
    if (v === 2) part(L, o, function (P) { P.ell(8.6 + p.wag * 0.5, 19.5 + b, 1.8, 3.2, k.fur, k.furS); });
    if (v === 1) part(L, o, function (P) { P.ell(9.2, 22.5 + b - Math.abs(p.wag), 1.7, 2.8, k.fur, k.furS); });
    feet(L, v, p, k.tan, k.tanS, o);
    var bx = bodyCx(v);
    part(L, o, function (P) { P.ell(bx, 22.5 + b, v === 2 ? 6 : 6.5, 5.5, k.fur, k.furS, k.furL); }, function (P, oc) {
      if (v <= 2) inside(P, oc, function (T) { T.ell(bx + (v === 1 ? 1 : v === 2 ? 1.5 : 0), 24 + b, 3.4, 3, k.tan, k.tanS); });
    });
    if (v >= 3) part(L, o, function (P) { P.ell(16 + (v === 3 ? -3.5 : 0) + p.wag, 25 + b, 1.7, 2.7, k.furL, k.fur); });
    arms(L, v, p, k.fur, k.furS, o);
    // bandana
    part(L, k.bandO, function (P) {
      if (v === 0) { P.rect(10, 17 + b, 12, 2, k.band); P.tri(10.5, 18.5 + b, 21.5, 18.5 + b, 16, 24.5 + b, k.band); }
      else if (v === 1) { P.rect(11, 17 + b, 12, 2, k.band); P.tri(12.5, 18.5 + b, 22.5, 18.5 + b, 18, 24 + b, k.band); }
      else if (v === 2) { P.rect(10, 17 + b, 11, 2, k.band); P.tri(15.5, 18.5 + b, 21.5, 18.5 + b, 19.5, 23.5 + b, k.band); }
      else { P.rect(10, 17 + b, 12, 2, k.band); P.rect(v === 3 ? 13 : 14, 18 + b, 4, 2, k.band); P.tri(v === 3 ? 13 : 14, 19.5 + b, v === 3 ? 15 : 16, 19.5 + b, v === 3 ? 13.5 : 14.5, 23 + b, k.band); P.tri(v === 3 ? 15 : 16, 19.5 + b, v === 3 ? 17 : 18, 19.5 + b, v === 3 ? 16.5 : 17.5, 23 + b, k.band); }
    }, function (P, oc) { inside(P, oc, function (T) { T.rect(0, 18 + b, 32, 1, k.bandS); T.px(13, 19 + b, WH); T.px(19, 20 + b, WH); }); });
    // head
    var hx = v === 2 ? 15 : (v === 1 || v === 3) ? 16.5 : 16;
    part(L, o, function (P) {
      P.ell(hx, 11.5 + b, v === 2 ? 8.2 : 9, 7.5, k.fur, k.furS, k.furL);
      if (v === 2) P.ell(21.5, 14.5 + b, 4.6, 3.3, k.fur, k.furS);
    }, function (P, oc) {
      if (v === 0 || v === 1) {
        var m = v === 1 ? 2 : 0;
        inside(P, oc, function (T) { T.ell(16 + m + (v === 1 ? 0.5 : 0), 15.5 + b, 4.6, 3.2, k.tan, k.tanS); T.ell(16 + m, 8 + b, 1.6, 2, k.tan); });
        eye(P, 11 + m, 10 + b); eye(P, 19 + m - (v === 1 ? 1 : 0), 10 + b);
        P.grid(12 + m, 13 + b, ['..nnnn..', '...nn...', '........', '.m....m.', '..mmmm..', '...tt...'], { n: k.nose, m: k.nose, t: k.tongue });
        P.px(10 + m, 14 + b, BLUSH); if (v === 0) P.px(21, 14 + b, BLUSH);
      } else if (v === 2) {
        inside(P, oc, function (T) { T.ell(22.5, 16 + b, 4.2, 2.2, k.tan, k.tanS); });
        eye(P, 18, 9 + b);
        P.grid(19, 12 + b, ['.....nn', '.....nn', '.......', '..m....', '...mmm.', '....t..'], { n: k.nose, m: k.nose, t: k.tongue });
        P.px(17, 13 + b, BLUSH);
      }
    });
    // near ears
    if (v === 0 || v === 4) part(L, o, function (P) { P.ell(8, 12 + b, 2.8, 5.2, k.ear, k.earS); P.ell(24, 12 + b, 2.8, 5.2, k.ear, k.earS); });
    if (v === 1) part(L, o, function (P) { P.ell(8.6, 12 + b, 2.8, 5.2, k.ear, k.earS); });
    if (v === 3) part(L, o, function (P) { P.ell(23.6, 12 + b, 2.8, 5.2, k.ear, k.earS); });
    if (v === 2) part(L, o, function (P) { P.ell(11.5, 12 + b, 3, 5.4, k.ear, k.earS); });
    if (v === 0) A = anchors(16, 5 + b, 10 + b, [11, 19], 9, v);
    else if (v === 1) A = anchors(17, 5 + b, 10 + b, [13, 20], 9, v);
    else if (v === 2) A = anchors(15, 5 + b, 9 + b, [18], 8, v);
    else A = anchors(v === 3 ? 16.5 : 16, 5 + b, 10 + b, [], 9, v);
    return A;
  }

  function drawCat(L, v, p) {
    var k = CAT, b = p.bob, o = k.o;
    // tail behind
    if (v === 0) part(L, o, function (P) { P.ell(23.5, 22 + b + p.wag * 0.5, 1.6, 3.4, k.fur, k.furS); P.ell(24.2, 18.5 + b, 1.5, 1.6, k.stripe); });
    if (v === 1) part(L, o, function (P) { P.ell(9.2, 21.5 + b, 1.6, 3.4, k.fur, k.furS); P.ell(8.8, 18 + b, 1.5, 1.6, k.stripe); });
    if (v === 2) part(L, o, function (P) { P.ell(8.6, 22 + b, 1.7, 3.4, k.fur, k.furS); P.ell(7.6, 18 + b + p.wag * 0.5, 1.7, 2.4, k.fur); P.ell(7.4, 15.8 + b + p.wag * 0.5, 1.5, 1.4, k.stripe); });
    feet(L, v, p, k.cream, k.creamS, o);
    var bx = bodyCx(v);
    part(L, o, function (P) { P.ell(bx, 22.5 + b, v === 2 ? 6 : 6.4, 5.5, k.fur, k.furS, k.furL); }, function (P, oc) {
      if (v <= 2) inside(P, oc, function (T) { T.ell(bx + (v === 1 ? 1 : v === 2 ? 1.5 : 0), 24 + b, 3.2, 3, k.cream, k.creamS); });
      else inside(P, oc, function (T) { T.rect(bx - 3, 21 + b, 2, 1, k.stripe); T.rect(bx + 1, 21 + b, 2, 1, k.stripe); T.rect(bx - 2, 24 + b, 4, 1, k.stripe); });
    });
    if (v >= 3) part(L, o, function (P) { P.ell(16 + (v === 3 ? -4 : 0) + p.wag, 23 + b, 1.6, 4, k.fur, k.furS); P.ell(16 + (v === 3 ? -4 : 0) + p.wag, 19.6 + b, 1.5, 1.4, k.stripe); });
    arms(L, v, p, k.fur, k.furS, o);
    // head + ears in one silhouette
    var hx = v === 2 ? 15.5 : (v === 1 || v === 3) ? 16.5 : 16;
    part(L, o, function (P) {
      P.ell(hx, 12 + b, v === 2 ? 8.2 : 8.8, 7.2, k.fur, k.furS, k.furL);
      if (v === 0 || v === 4) { P.tri(7.5, 10 + b, 10, 1.5 + b, 14.5, 6 + b, k.fur); P.tri(24.5, 10 + b, 22, 1.5 + b, 17.5, 6 + b, k.fur); }
      else if (v === 1) { P.tri(9, 9.5 + b, 11, 1.5 + b, 15.5, 5.5 + b, k.fur); P.tri(25, 10 + b, 23, 2 + b, 19, 5.5 + b, k.furS); }
      else if (v === 3) { P.tri(8, 10 + b, 10, 2 + b, 14, 5.5 + b, k.furS); P.tri(24, 9.5 + b, 22, 1.5 + b, 17.5, 5.5 + b, k.fur); }
      else { P.tri(10, 7 + b, 12.5, 1.5 + b, 17.5, 5.5 + b, k.fur); P.ell(21.5, 14.5 + b, 3.2, 2.6, k.fur); }
    }, function (P, oc) {
      if (v === 0 || v === 4) {
        inside(P, oc, function (T) { T.tri(9.5, 7.5 + b, 10.5, 4 + b, 12.6, 6.6 + b, v === 0 ? k.pink : k.furS); T.tri(22.5, 7.5 + b, 21.5, 4 + b, 19.4, 6.6 + b, v === 0 ? k.pink : k.furS); });
      }
      if (v === 1) inside(P, oc, function (T) { T.tri(11, 7.5 + b, 11.6, 4 + b, 13.8, 6.4 + b, k.pink); });
      if (v === 2) inside(P, oc, function (T) { T.tri(12, 6 + b, 12.8, 3.5 + b, 15.2, 5.6 + b, k.pink); });
      if (v === 0 || v === 1) {
        var m = v === 1 ? 2 : 0;
        inside(P, oc, function (T) {
          T.ell(16 + m, 15.6 + b, 3.9, 2.6, k.cream, k.creamS);
          T.rect(15 + m, 6 + b, 2, 2, k.stripe); T.px(12 + m, 7 + b, k.stripe); T.px(19 + m, 7 + b, k.stripe);
        });
        eye(P, 11 + m, 10 + b); eye(P, 19 + m - (v === 1 ? 1 : 0), 10 + b);
        P.grid(13 + m, 14 + b, ['..nn..', '.m..m.', '..mm..'], { n: k.nose, m: o });
        P.px(10 + m, 14 + b, BLUSH); if (v === 0) P.px(21, 14 + b, BLUSH);
        P.hline(4 + m, 14 + b, 3, o); P.hline(5 + m, 16 + b, 2, o);
        if (v === 0) { P.hline(25, 14 + b, 3, o); P.hline(25, 16 + b, 2, o); }
        else P.hline(26, 14 + b, 2, o);
      } else if (v === 2) {
        inside(P, oc, function (T) { T.ell(21.8, 15.8 + b, 2.8, 1.8, k.cream, k.creamS); T.rect(11, 8 + b, 1, 2, k.stripe); T.rect(13, 7 + b, 1, 2, k.stripe); });
        eye(P, 18, 10 + b);
        P.px(23, 13 + b, k.nose); P.px(24, 14 + b, k.nose);
        P.grid(21, 16 + b, ['.m.', '..m'], { m: o });
        P.px(17, 14 + b, BLUSH);
        P.hline(25, 15 + b, 3, o);
      } else {
        inside(P, oc, function (T) { T.rect(15 + (v === 3 ? 0 : 0), 7 + b, 2, 3, k.stripe); T.rect(12, 9 + b, 1, 2, k.stripe); T.rect(19 + (v === 3 ? 1 : 0), 9 + b, 1, 2, k.stripe); });
      }
    });
    // scarf
    part(L, k.scarfO, function (P) {
      if (v === 0) { P.ell(16, 18.6 + b, 7.4, 2.2, k.scarf); P.rect(18, 19 + b, 4, 5, k.scarf); }
      else if (v === 1) { P.ell(16.5, 18.6 + b, 7.4, 2.2, k.scarf); P.rect(20, 19 + b, 4, 5, k.scarf); }
      else if (v === 2) { P.ell(15.5, 18.6 + b, 6.6, 2.2, k.scarf); P.rect(10, 19 + b, 4, 5, k.scarf); }
      else { P.ell(16, 18.6 + b, 7.4, 2.2, k.scarf); P.rect(v === 3 ? 10 : 13, 19 + b, 4, 5, k.scarf); }
    }, function (P, oc) {
      inside(P, oc, function (T) { T.rect(0, 18 + b, 32, 1, k.scarfL); T.rect(0, 21 + b, 32, 1, k.scarfS); });
    });
    if (v === 0) return anchors(16, 5 + b, 10 + b, [11, 19], 9, v);
    if (v === 1) return anchors(17, 5 + b, 10 + b, [13, 20], 9, v);
    if (v === 2) return anchors(15.5, 5 + b, 10 + b, [18], 8, v);
    return anchors(v === 3 ? 16.5 : 16, 5 + b, 10 + b, [], 9, v);
  }

  function drawLizard(L, v, p) {
    var k = LIZ, b = p.bob, o = k.o;
    // curled tail: to the right in front views, behind to the left in the side view
    if (v <= 2) part(L, o, function (P) {
      var w = p.wag * 0.5;
      if (v === 0) { P.ell(22.5, 26.4 + b, 4, 1.9, k.skin, k.skinS); P.ell(26, 23.6 + b + w, 1.8, 2.6, k.skin, k.skinS); P.ell(24.6, 20.8 + b + w, 1.6, 1.4, k.skin); }
      else if (v === 1) { P.ell(9.5, 26.4 + b, 4, 1.9, k.skin, k.skinS); P.ell(6, 23.6 + b + w, 1.8, 2.6, k.skin, k.skinS); P.ell(7.4, 20.8 + b + w, 1.6, 1.4, k.skin); }
      else { P.ell(8.5, 26 + b, 5, 2.1, k.skin, k.skinS); P.ell(3.6, 23.4 + b + w, 1.8, 2.6, k.skin, k.skinS); P.ell(4.8, 20.6 + b + w, 1.6, 1.4, k.skin); }
    }, function (P, oc) {
      inside(P, oc, function (T) {
        if (v === 0) { T.px(21, 26 + b, k.spot); T.px(24, 26 + b, k.spot); T.px(26, 23 + b, k.spot); }
        else if (v === 1) { T.px(8, 26 + b, k.spot); T.px(11, 26 + b, k.spot); T.px(6, 23 + b, k.spot); }
        else { T.px(6, 26 + b, k.spot); T.px(9, 25 + b, k.spot); T.px(12, 26 + b, k.spot); T.px(4, 23 + b, k.spot); }
      });
    });
    feet(L, v, p, k.skin, k.skinS, o);
    var bx = bodyCx(v);
    part(L, o, function (P) { P.ell(bx, 22.5 + b, v === 2 ? 6 : 6.4, 5.5, k.skin, k.skinS, k.skinL); }, function (P, oc) {
      if (v <= 2) inside(P, oc, function (T) { var x = bx + (v === 1 ? 1 : v === 2 ? 1.5 : 0); T.ell(x, 24 + b, 3.4, 3.2, k.belly); T.hline(x - 3, 23 + b, 6, k.bellyS); T.hline(x - 3, 25 + b, 6, k.bellyS); });
      else inside(P, oc, function (T) { T.px(13, 22 + b, k.spot); T.px(18, 23 + b, k.spot); T.px(15, 25 + b, k.spot); T.rect(15, 20 + b, 2, 1, k.spot); T.rect(15, 23 + b, 2, 1, k.spot); });
    });
    if (v >= 3) part(L, o, function (P) { var x = v === 3 ? 12.5 : 16; P.ell(x + p.wag * 0.5, 27 + b, 2.2, 3, k.skin, k.skinS); P.ell(x - 2.6 + p.wag, 29.6, 2, 1.4, k.skin); });
    arms(L, v, p, k.skin, k.skinS, o);
    // scarf
    part(L, k.scarfO, function (P) {
      if (v === 0) { P.ell(16, 18.8 + b, 7.2, 2, k.scarf); P.rect(10, 19 + b, 4, 5, k.scarf); }
      else if (v === 1) { P.ell(16.5, 18.8 + b, 7.2, 2, k.scarf); P.rect(12, 19 + b, 4, 5, k.scarf); }
      else if (v === 2) { P.ell(15.5, 18.8 + b, 6.4, 2, k.scarf); P.rect(10, 19 + b, 4, 5, k.scarf); }
      else { P.ell(16, 18.8 + b, 7.2, 2, k.scarf); P.rect(v === 3 ? 18 : 17, 19 + b, 4, 5, k.scarf); }
    }, function (P, oc) {
      inside(P, oc, function (T) { for (var x = 0; x < 32; x += 3) T.rect(x, 17 + b, 1, 9, k.scarfL); });
    });
    // head: rounded oval with a crest of spikes and eyes bulging out at the sides
    part(L, o, function (P) {
      if (v === 0 || v === 4) {
        P.ell(16, 11.8 + b, 8, 7.2, k.skin, k.skinS, k.skinL);
        P.tri(13.6, 6 + b, 16, 0.8 + b, 18.4, 6 + b, k.spot); P.tri(9.8, 8 + b, 11.4, 3.2 + b, 13.8, 6.4 + b, k.spot); P.tri(22.2, 8 + b, 20.6, 3.2 + b, 18.2, 6.4 + b, k.spot);
        if (v === 0) { P.ell(8.2, 11 + b, 3.4, 3.4, k.skin, k.skinS, k.skinL); P.ell(23.8, 11 + b, 3.4, 3.4, k.skin, k.skinS, k.skinL); }
        else { P.ell(8.6, 11 + b, 3, 3, k.skinS); P.ell(23.4, 11 + b, 3, 3, k.skinS); }
      } else if (v === 1 || v === 3) {
        P.ell(16.5, 11.8 + b, 8, 7.2, k.skin, k.skinS, k.skinL);
        var cx = v === 1 ? 15 : 18;
        P.tri(cx - 2.4, 6 + b, cx, 0.8 + b, cx + 2.4, 6 + b, k.spot); P.tri(cx - 6.4, 7.6 + b, cx - 4.6, 3 + b, cx - 2.4, 6.2 + b, k.spot); P.tri(cx + 6.4, 7.6 + b, cx + 4.6, 3 + b, cx + 2.4, 6.2 + b, k.spot);
        if (v === 1) { P.ell(10.6, 11 + b, 3.4, 3.4, k.skin, k.skinS, k.skinL); P.ell(24.6, 10.6 + b, 2.6, 3, k.skinS); }
        else { P.ell(8.8, 11 + b, 2.6, 3, k.skinS); P.ell(23.6, 11 + b, 3, 3, k.skinS); }
      } else {
        P.ell(14.5, 11.5 + b, 7.4, 6.8, k.skin, k.skinS, k.skinL);
        P.ell(20.5, 13.6 + b, 6, 3.8, k.skin, k.skinS);
        P.tri(8.4, 8.4 + b, 9.6, 3 + b, 12.4, 5.6 + b, k.spot); P.tri(11.6, 5.6 + b, 13.6, 1 + b, 16, 5 + b, k.spot);
        P.ell(18.5, 9.6 + b, 3.2, 3.2, k.skin, k.skinS, k.skinL);
      }
    }, function (P, oc) {
      inside(P, oc, function (T) {
        if (v === 0 || v === 1) { var m = v === 1 ? 1.5 : 0; T.ell(16 + m, 15.4 + b, 4.6, 2.6, k.belly, k.bellyS); T.px(12 + m, 8 + b, k.spot); T.px(19 + m, 8 + b, k.spot); }
        if (v === 2) { T.ell(21.5, 15.6 + b, 4.6, 1.8, k.belly, k.bellyS); T.px(11, 10 + b, k.spot); T.px(9, 13 + b, k.spot); }
        if (v >= 3) { var x = v === 3 ? 16 : 15; T.rect(x, 9 + b, 2, 1, k.spot); T.rect(x, 12 + b, 2, 1, k.spot); T.rect(x, 15 + b, 2, 1, k.spot); T.px(x - 4, 13 + b, k.spot); T.px(x + 5, 13 + b, k.spot); }
      });
      var eyes = v === 0 ? [8.2, 23.8] : v === 1 ? [10.6] : v === 2 ? [18.5] : [];
      for (var i = 0; i < eyes.length; i++) {
        var ex = eyes[i], ey = v === 2 ? 9.6 : 11;
        inside(P, oc, function (T) { T.ell(ex, ey + b, 2.4, 2.4, WH); });
        var px = Math.floor(ex) - (v === 0 && i === 0 ? 0 : v === 0 ? 1 : 0);
        P.rect(px, Math.floor(ey) - 1 + b, 2, 3, EYE); P.px(px, Math.floor(ey) - 1 + b, WH);
      }
      if (v === 1) { P.rect(24, 10 + b, 1, 2, EYE); }
      if (v === 0) { P.px(14, 13 + b, o); P.px(17, 13 + b, o); P.grid(13, 15 + b, ['m....m', '.mmmm.'], { m: o }); P.px(11, 14 + b, BLUSH); P.px(20, 14 + b, BLUSH); }
      if (v === 1) { P.px(16, 13 + b, o); P.px(19, 13 + b, o); P.grid(15, 15 + b, ['m....m', '.mmmm.'], { m: o }); P.px(13, 14 + b, BLUSH); }
      if (v === 2) { P.px(25, 12 + b, o); P.grid(19, 15 + b, ['m.....', '.mmmmm'], { m: o }); P.px(17, 13 + b, BLUSH); }
    });
    return v === 0 ? anchors(16, 5 + b, 10 + b, [7, 23], 9, v)
      : v === 1 ? anchors(16.5, 5 + b, 10 + b, [9], 9, v)
      : v === 2 ? anchors(14.5, 5 + b, 8 + b, [18], 8, v)
      : anchors(v === 3 ? 16.5 : 16, 5 + b, 10 + b, [], 9, v);
  }

  function drawFish(L, v, p) {
    var k = FISH, b = p.bob + 1, o = k.o;
    var fin = function (P, x, y, rx, ry) { P.ell(x, y, rx, ry, k.fin, k.finS, k.finL); };
    var dx = v === 2 ? 15 : v === 1 ? 16.5 : v === 3 ? 16.5 : 16;
    // dorsal fin and far fins behind the body
    part(L, o, function (P) {
      P.tri(dx - 4, 7 + b, dx + 1, 0.5 + b, dx + 4.5, 7 + b, k.fin);
      if (v === 1) fin(P, 26, 15.5 + b, 2.4, 3);
      if (v === 3) fin(P, 6, 15.5 + b, 2.4, 3);
    }, function (P, oc) { inside(P, oc, function (T) { T.line(Math.floor(dx) - 1, 6 + b, Math.floor(dx) + 1, 2 + b, k.finL); }); });
    // tail fin behind in the side and 3/4 front views
    if (v === 2 || v === 1) part(L, o, function (P) {
      var w = p.wag * 0.5, x = v === 2 ? 4 : 6;
      P.tri(x + 5, 15 + b, x - 1.5, 7 + b + w, x - 1.5, 23 + b + w, k.fin);
    }, function (P, oc) { inside(P, oc, function (T) { var x = v === 2 ? 4 : 6; T.line(x, 11 + b, x + 3, 14 + b, k.finL); T.line(x, 19 + b, x + 3, 16 + b, k.finS); }); });
    // little fin feet
    feet(L, v, p, k.fin, k.finS, o, true);
    // body
    var bx = v === 2 ? 16.5 : (v === 1 || v === 3) ? 16.5 : 16;
    part(L, o, function (P) { P.ell(bx, 15 + b, v === 2 ? 9.6 : 9.4, 9.6, k.body, k.bodyS, k.bodyL); }, function (P, oc) {
      inside(P, oc, function (T) {
        T.ell(bx, 27.5 + b, 13, 7.5, k.fin); T.ell(bx, 28.4 + b, 13, 7.5, k.finL);
        if (v === 0 || v === 1) { var m = v === 1 ? 2 : 0; T.rect(15 + m, 6 + b, 2, 4, k.fin); }
        if (v >= 3) { T.rect(v === 3 ? 16 : 15, 6 + b, 2, 14, k.fin); }
      });
      if (v === 0 || v === 1) {
        var m = v === 1 ? 2 : 0;
        eye(P, 10 + m, 11 + b, null, true); eye(P, 20 + m - (v === 1 ? 1 : 0), 11 + b, null, true);
        P.grid(14 + m, 16 + b, ['.ll.', 'lmml', '.ll.'], { l: k.lip, m: k.mouth });
        P.px(9 + m, 16 + b, BLUSH); if (v === 0) P.px(22, 16 + b, BLUSH);
      } else if (v === 2) {
        eye(P, 20, 11 + b, null, true);
        P.grid(23, 16 + b, ['.ll', 'lmm', '.ll'], { l: k.lip, m: k.mouth });
        P.px(19, 16 + b, BLUSH);
      }
    });
    // tail fin in back views: a forked fin, seen from behind
    if (v >= 3) part(L, o, function (P) {
      var x = (v === 3 ? 14.5 : 16) + p.wag * 0.5, y = 18 + b;
      P.tri(x, y, x - 7, y - 4.5, x - 5.5, y + 4.5, k.fin);
      P.tri(x, y, x + 7, y - 4.5, x + 5.5, y + 4.5, k.fin);
      P.ell(x, y, 2, 2, k.finS);
    }, function (P, oc) { inside(P, oc, function (T) { var x = Math.floor((v === 3 ? 14.5 : 16) + p.wag * 0.5), y = 18 + b; T.line(x - 2, y - 1, x - 5, y - 2, k.finL); T.line(x + 2, y - 1, x + 5, y - 2, k.finL); }); });
    // side fins as arms
    var s = p.s;
    part(L, o, function (P) {
      if (v === 0 || v === 4) { fin(P, 6, 16 + b + (s > 0 ? -1 : 0), 2.4, 3); fin(P, 26, 16 + b + (s < 0 ? -1 : 0), 2.4, 3); }
      else if (v === 1) fin(P, 7, 16 + b + (s > 0 ? -1 : 0), 2.4, 3);
      else if (v === 3) fin(P, 26, 16 + b + (s > 0 ? -1 : 0), 2.4, 3);
      else { var fx = 16 - s * 1.5; P.tri(fx + 2.5, 16 + b, fx + 2.5, 20.5 + b, fx - 4, 20 + b, k.fin); }
    }, function (P, oc) { if (v === 2) inside(P, oc, function (T) { var fx = Math.floor(16 - p.s * 1.5); T.hline(fx - 1, 18 + b, 3, k.finL); }); });
    return v === 0 ? anchors(16, 5 + b, 11 + b, [10, 20], 9, v)
      : v === 1 ? anchors(17, 5 + b, 11 + b, [12, 21], 9, v)
      : v === 2 ? anchors(16.5, 5 + b, 11 + b, [20], 9, v)
      : anchors(v === 3 ? 16.5 : 16, 5 + b, 11 + b, [], 9, v);
  }

  var ANIMALS = { bulbul: drawDog, myna: drawCat, parakeet: drawLizard, kingfisher: drawFish };
  var POST = {};

  /* ------------------------------------------------------------ accessories */
  var ACCESSORIES = [
    { id: 'none', label: 'Nothing' }, { id: 'cap', label: 'Cap' }, { id: 'shades', label: 'Shades' },
    { id: 'specs', label: 'Specs' }, { id: 'beanie', label: 'Beanie' }, { id: 'headphones', label: 'Headphones' },
    { id: 'bow', label: 'Bow' }, { id: 'crown', label: 'Crown' }, { id: 'flower', label: 'Flower' }
  ];
  var ACC_IDS = {};
  ACCESSORIES.forEach(function (a) { ACC_IDS[a.id] = 1; });
  var AK = {
    cap: C('#3A6DF0'), capS: C('#2448B0'), capL: C('#7EA2FF'), capO: C('#0F1E52'),
    dark: C('#1B1B24'), glint: C('#9BE3FF'), frame: C('#2A2A33'),
    bean: C('#F25C54'), beanS: C('#C23A35'), beanO: C('#4D1210'), beanB: C('#FFE9C7'), beanBS: C('#E8C99A'),
    band: C('#2E2E3A'), cup: C('#29C5D6'), cupS: C('#178C9A'), cupO: C('#0B3940'),
    bow: C('#FF5FA2'), bowS: C('#C93A7A'), bowO: C('#5A0F33'), bowL: C('#FFA8CF'),
    gold: C('#FFCC33'), goldS: C('#D69A00'), goldO: C('#5E4100'), goldL: C('#FFF0A0'), gemR: C('#FF4D5E'), gemB: C('#3EA6FF'),
    pet: C('#FF8FB8'), petS: C('#E0608F'), petO: C('#5A1030'), petC: C('#FFD93D')
  };

  function drawHat(L, acc, A) {
    var v = A.v, cx = A.cx, t = A.top, fwd = v === 1 ? 1 : v === 2 ? 2 : v === 3 ? 1 : 0;
    if (acc === 'cap') {
      part(L, AK.capO, function (P) {
        P.ell(cx + (v === 2 ? -0.5 : 0), t + 3.2, 6.6, 4.4, AK.cap, null, AK.capL);
        P.rect(0, t + 4, 32, 4, 0);
        for (var i = 0; i < L.w; i++) for (var j = t + 4; j < L.h; j++) P.d[j * L.w + i] = 0;
        if (v === 0) P.rect(Math.round(cx) - 7, t + 3, 14, 2, AK.capS);
        else if (v === 1) P.rect(Math.round(cx) - 5, t + 3, 14, 2, AK.capS);
        else if (v === 2) P.rect(Math.round(cx) + 2, t + 3, 9, 2, AK.capS);
        else if (v === 3) P.rect(Math.round(cx) + 4, t + 3, 3, 1, AK.capS);
        else P.rect(Math.round(cx) - 6, t + 3, 12, 1, AK.capS);
      }, function (P, oc) {
        if (v === 4 || v === 3) inside(P, oc, function (T) { T.rect(Math.round(cx) - 2, t + 2, 4, 1, AK.capL); });
        if (v === 0 || v === 1) inside(P, oc, function (T) { T.rect(Math.round(cx) - 1 + fwd, t, 2, 2, WH); });
      });
    } else if (acc === 'beanie') {
      part(L, AK.beanO, function (P) {
        P.ell(cx + (v === 2 ? -0.5 : 0), t + 3.6, 7.4, 5.2, AK.bean, AK.beanS);
        for (var i = 0; i < L.w; i++) for (var j = t + 5; j < L.h; j++) P.d[j * L.w + i] = 0;
        P.rect(Math.round(cx) - 8, t + 3, 16, 3, AK.beanB);
        P.ell(cx + (v === 2 ? -2 : 0), t - 2.2, 2.2, 2, AK.beanB);
      }, function (P, oc) {
        inside(P, oc, function (T) { for (var x = 0; x < 32; x += 2) T.rect(x, t + 4, 1, 1, AK.beanBS); T.px(Math.round(cx) - 3, t, AK.beanS); T.px(Math.round(cx) + 2, t + 1, AK.beanS); });
      });
    } else if (acc === 'crown') {
      var x0 = Math.round(cx) - 5;
      part(L, AK.goldO, function (P) {
        P.rect(x0, t - 1, 10, 4, AK.gold);
        P.tri(x0 - 0.5, t, x0 + 1, t - 3.4, x0 + 3, t, AK.gold);
        P.tri(x0 + 2.5, t, x0 + 5, t - 4.2, x0 + 7.5, t, AK.gold);
        P.tri(x0 + 7, t, x0 + 9, t - 3.4, x0 + 10.5, t, AK.gold);
      }, function (P, oc) {
        inside(P, oc, function (T) { T.rect(x0, t + 1, 10, 1, AK.goldS); T.rect(x0 + 1, t - 1, 8, 1, AK.goldL); });
        P.px(x0 + 4, t, AK.gemR); P.px(x0 + 5, t, AK.gemR); P.px(x0 + 1, t, AK.gemB); P.px(x0 + 8, t, AK.gemB);
      });
    } else if (acc === 'headphones') {
      var hw = A.hw, ey = A.eyeY;
      if (v === 2) {
        part(L, AK.cupO, function (P) { P.rect(Math.round(cx) - 1, t - 1, 3, ey - t + 1, AK.band); P.ell(cx + 0.5, ey + 2, 3, 3.4, AK.cup, AK.cupS); }, function (P, oc) { inside(P, oc, function (T) { T.ell(cx + 0.5, ey + 2, 1.4, 1.8, AK.cupS); }); });
      } else {
        var lx = cx - hw - 0.5 + (v === 1 ? 1.5 : 0), rx = cx + hw + 0.5 - (v === 3 ? 1.5 : 0);
        part(L, AK.cupO, function (P) {
          P.rect(Math.round(lx) + 1, t - 1, Math.round(rx - lx) - 1, 2, AK.band);
          P.rect(Math.round(lx), t, 2, 3, AK.band); P.rect(Math.round(rx) - 1, t, 2, 3, AK.band);
          if (v !== 3) P.ell(lx + 0.5, ey + 2, 2.4, 3.4, AK.cup, AK.cupS);
          if (v !== 1) P.ell(rx - 0.5, ey + 2, 2.4, 3.4, AK.cup, AK.cupS);
        });
      }
    } else if (acc === 'bow') {
      var bx = v === 2 ? Math.round(cx) - 4 : v === 3 || v === 4 ? Math.round(cx) - 7 : Math.round(cx) + 3, by = t - 1;
      part(L, AK.bowO, function (P) {
        P.tri(bx - 0.5, by - 2, bx + 3.5, by + 1.5, bx - 0.5, by + 5, AK.bow);
        P.tri(bx + 7.5, by - 2, bx + 3.5, by + 1.5, bx + 7.5, by + 5, AK.bow);
        P.rect(bx + 2, by, 3, 3, AK.bowL);
      }, function (P, oc) { inside(P, oc, function (T) { T.px(bx + 1, by + 2, AK.bowS); T.px(bx + 5, by + 2, AK.bowS); T.px(bx + 1, by, AK.bowL); }); });
    } else if (acc === 'flower') {
      var fx = v === 2 ? Math.round(cx) - 5 : v === 3 || v === 4 ? Math.round(cx) + 3 : Math.round(cx) - 7, fy = t;
      part(L, AK.petO, function (P) {
        P.ell(fx + 2.5, fy - 1, 1.8, 1.8, AK.pet); P.ell(fx - 0.5, fy + 1.5, 1.8, 1.8, AK.pet); P.ell(fx + 5.5, fy + 1.5, 1.8, 1.8, AK.pet);
        P.ell(fx + 0.8, fy + 4.5, 1.8, 1.8, AK.pet); P.ell(fx + 4.2, fy + 4.5, 1.8, 1.8, AK.pet);
      }, function (P) { P.rect(fx + 2, fy + 1, 2, 2, AK.petC); P.px(fx + 2, fy + 1, WH); inside(P, AK.petO, function (T) { T.px(fx + 5, fy + 1, AK.petS); T.px(fx + 4, fy + 5, AK.petS); }); });
    }
  }
  function drawEyewear(L, acc, A) {
    var v = A.v, ey = A.eyeY, eyes = A.eyes;
    if (!eyes.length) {
      if (acc === 'shades' || acc === 'specs') {
        // strap ends visible from behind
        var c = acc === 'shades' ? AK.dark : AK.frame;
        L.rect(Math.round(A.cx - A.hw) + (v === 3 ? 1 : 0), ey + 1, 2, 1, c);
        L.rect(Math.round(A.cx + A.hw) - 2 - (v === 3 ? 0 : 0), ey + 1, 2, 1, c);
      }
      return;
    }
    if (acc === 'shades') {
      part(L, 0, function (P) {
        for (var i = 0; i < eyes.length; i++) P.rect(eyes[i] - 1, ey, 4, 3, AK.dark);
        if (eyes.length === 2) P.rect(eyes[0] + 3, ey, eyes[1] - eyes[0] - 3, 1, AK.dark);
        if (v === 2) P.rect(eyes[0] - 5, ey, 4, 1, AK.dark);
        if (v === 1) P.rect(eyes[0] - 4, ey, 3, 1, AK.dark);
      }, function (P) { for (var i = 0; i < eyes.length; i++) { P.px(eyes[i], ey, AK.glint); P.px(eyes[i] + 1, ey + 1, AK.glint); } });
    } else if (acc === 'specs') {
      part(L, 0, function (P) {
        for (var i = 0; i < eyes.length; i++) {
          var x = eyes[i] - 1;
          P.rect(x, ey - 1, 4, 1, AK.frame); P.rect(x, ey + 3, 4, 1, AK.frame); P.rect(x - 1, ey, 1, 3, AK.frame); P.rect(x + 4, ey, 1, 3, AK.frame);
        }
        if (eyes.length === 2) P.rect(eyes[0] + 4, ey, eyes[1] - eyes[0] - 5, 1, AK.frame);
        if (v === 2) P.rect(eyes[0] - 6, ey, 4, 1, AK.frame);
        if (v === 1) P.rect(eyes[0] - 5, ey, 3, 1, AK.frame);
      }, function (P) { for (var i = 0; i < eyes.length; i++) P.px(eyes[i] + 2, ey, AK.glint); });
    }
  }

  /* ------------------------------------------------------------ frame cache */
  var TEAMS = ['bulbul', 'myna', 'parakeet', 'kingfisher'];
  // dir 0-7 = S, SE, E, NE, N, NW, W, SW -> drawn view 0-4 and mirror flag
  var DIR_VIEW = [0, 1, 2, 3, 4, 3, 2, 1], DIR_FLIP = [0, 0, 0, 0, 0, 1, 1, 1];
  var cache = {};

  function normTeam(team) { return ANIMALS[team] ? team : 'bulbul'; }
  function normDir(dir) { dir = Math.floor(+dir); return isFinite(dir) ? ((dir % 8) + 8) % 8 : 0; }
  function normStep(step) { step = Math.floor(+step); return isFinite(step) ? ((step % 4) + 4) % 4 : 0; }
  function normAcc(acc) { return ACC_IDS[acc] ? acc : 'none'; }

  function buildLayer(team, dir, step, acc) {
    var v = DIR_VIEW[dir], p = pose(step), L = new Layer(SIZE, SIZE);
    var A = ANIMALS[team](L, v, p);
    var eyewear = acc === 'shades' || acc === 'specs';
    if (acc !== 'none' && !eyewear) drawHat(L, acc, A);
    if (POST[team]) POST[team](L, v, p);
    if (eyewear) drawEyewear(L, acc, A);
    if (DIR_FLIP[dir]) L.flipX();
    return L;
  }

  function frame(team, dir, step, acc) {
    team = normTeam(team); dir = normDir(dir); step = normStep(step); acc = normAcc(acc);
    var key = team + dir + step + acc;
    var hit = cache[key];
    if (hit !== undefined) return hit;
    var cv = null;
    try { cv = toCanvas(buildLayer(team, dir, step, acc)); } catch (e) { cv = null; }
    cache[key] = cv;
    return cv;
  }

  var shadowCache = {};
  function shadowCanvas(scale) {
    if (shadowCache[scale] !== undefined) return shadowCache[scale];
    var w = 20 * scale, h = 6 * scale, cv = mk(w, h);
    if (cv) {
      var g = cv.getContext('2d');
      g.fillStyle = 'rgba(0,0,0,0.28)';
      // chunky pixel ellipse
      for (var y = 0; y < 6; y++) for (var x = 0; x < 20; x++) {
        var dx = (x + 0.5 - 10) / 10, dy = (y + 0.5 - 3) / 3;
        if (dx * dx + dy * dy <= 1) g.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    shadowCache[scale] = cv;
    return cv;
  }

  // x, y = the feet point on ctx; opts { dir, step, acc, scale, shadow }
  function draw(ctx, team, x, y, opts) {
    if (!ctx) return;
    opts = opts || {};
    var scale = Math.max(1, Math.round(+opts.scale || 1));
    if (scale > 12) scale = 12;
    team = normTeam(team);
    var dir = normDir(opts.dir), step = normStep(opts.step), acc = normAcc(opts.acc);
    var cv = frame(team, dir, step, acc);
    if (!cv) return;
    var prev = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    var ox = Math.round(x - FOOT_X * scale), oy = Math.round(y - FOOT_Y * scale);
    if (opts.shadow) {
      var sh = shadowCanvas(scale);
      if (sh) ctx.drawImage(sh, Math.round(x - 10 * scale), Math.round(y - 4 * scale));
    }
    ctx.drawImage(cv, ox, oy, SIZE * scale, SIZE * scale);
    ctx.imageSmoothingEnabled = prev;
  }

  function dirFromVector(dx, dy) {
    dx = +dx || 0; dy = +dy || 0;
    if (!dx && !dy) return 0;
    // angle measured from screen-down (S), turning toward screen-right (E)
    var a = Math.atan2(dx, dy);           // S = 0, E = +PI/2, N = PI, W = -PI/2
    var oct = Math.round(a / (Math.PI / 4));
    // S=0, SE=1, E=2, NE=3, N=4 (or -4), NW=-3 -> 5, W=-2 -> 6, SW=-1 -> 7
    return ((oct % 8) + 8) % 8;
  }
  function stepFromDistance(d) {
    d = +d || 0;
    if (d < 0) d = -d;
    return Math.floor(d / STEP_PX) % 4;
  }

  /* ------------------------------------------------------------ vignettes (48x36) */
  var K = {
    o: C('#1E1A24'), wall: C('#3C4266'), wallL: C('#4B5280'), wallD: C('#30355A'), floor: C('#7A5638'), floorD: C('#5E412A'),
    desk: C('#B07440'), deskL: C('#D29457'), deskD: C('#6E4425'),
    lap: C('#C9CED8'), lapD: C('#8F97A6'), scr: C('#22314F'), scrL: C('#6FD0FF'), scrW: C('#EAF6FF'),
    paper: C('#F5F1E4'), paperD: C('#C9C2AE'), ink: C('#4A5470'), red: C('#FF4D5E'), redD: C('#B8283A'),
    phone: C('#262A35'), phoneS: C('#8FD3FF'), skin: C('#F1C27D'), skinD: C('#C99357'), skin2: C('#B8794A'), skin2D: C('#8A5530'),
    shirt: C('#4C7BE0'), shirtD: C('#3256A8'), shirt2: C('#E0604C'), shirt2D: C('#A8402F'), hair: C('#2A1E18'), hair2: C('#4A2C1A'),
    sky: C('#141B3A'), sky2: C('#1E2A55'), star: C('#FFF6C8'), moon: C('#FFF1B0'), moonD: C('#E3CF7E'),
    water: C('#2D5E8C'), waterL: C('#5D9AC8'), grass: C('#3E7A3A'), grassL: C('#5E9F4E'), grassD: C('#2C5A2A'), path: C('#C9B08A'), pathD: C('#A88E68'),
    board: C('#2F5D45'), boardL: C('#3F7558'), chalk: C('#E8F0E8'), cork: C('#C08A52'), corkD: C('#9C6A38'),
    wb: C('#F2F4F7'), wbD: C('#C8CED8'), blue: C('#2E6BD6'), green: C('#36B56A'), yellow: C('#FFD23F'), yellowD: C('#D9A400'),
    bubble: C('#FFFFFF'), bubbleD: C('#C9D2E0'), chat: C('#8BE08B'), chatD: C('#4FA85F'),
    env: C('#F4E2B8'), envD: C('#C9A66B'), heart: C('#FF5C7A'), like: C('#3EA6FF'),
    noodle: C('#F7D774'), noodleD: C('#D9B040'), bowl: C('#E8E2D0'), bowlD: C('#B8402F'), steam: C('#DDE3EA'),
    blanket: C('#5C7CC8'), blanketL: C('#7E9BE0'), blanketD: C('#3E5AA0'), pillow: C('#F4F1E6'), bedF: C('#7A5233'),
    mic: C('#A3ACBB'), micD: C('#4A505E'), mic2: C('#2B2F3A'), chair: C('#8A5A36'), chairD: C('#5E3B22'),
    pink: C('#E85D75'), sky3: C('#FFC9A0'), sky4: C('#FFE2B8'), sun: C('#FFD36B'), sunL: C('#FFF0B8'), step: C('#C7BEB0'), stepD: C('#9C9384'), stepL: C('#E0D8CB'),
    xer: C('#D6D9DE'), xerD: C('#9AA0AA'), xerL: C('#F0F2F5'), glow: C('#8CFF9E'), clip: C('#B07A44'), clipD: C('#7A5028'), metal: C('#B8BEC8'),
    grey: C('#7A8090'), greyD: C('#555A68'), lamp: C('#FFE38A'), guitar: C('#D9883A'), guitarD: C('#9C5A22'), guitarL: C('#F2B36A'),
    rail: C('#8A8F9C'), city: C('#232B4D'), cityL: C('#FFD86B'), white: C('#FFFFFF')
  };

  // 3x5 pixel font for the few words the scenes need
  var FONT = {
    A: ['.#.', '#.#', '###', '#.#', '#.#'], C: ['.##', '#..', '#..', '#..', '.##'], D: ['##.', '#.#', '#.#', '#.#', '##.'],
    E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'], K: ['#.#', '#.#', '##.', '#.#', '#.#'],
    P: ['##.', '#.#', '##.', '#..', '#..'], V: ['#.#', '#.#', '#.#', '#.#', '.#.'], Z: ['###', '..#', '.#.', '#..', '###'],
    '?': ['##.', '..#', '.#.', '...', '.#.'], O: ['.#.', '#.#', '#.#', '#.#', '.#.'], '!': ['#', '#', '#', '.', '#'], z: ['###', '.#.', '###']
  };
  function text(L, x, y, s, c) {
    for (var i = 0; i < s.length; i++) {
      var g = FONT[s.charAt(i)];
      if (!g) { x += 2; continue; }
      L.grid(x, y, g, { '#': c });
      x += g[0].length + 1;
    }
  }

  function room(L, wall, floor, fy) {
    L.rect(0, 0, VW, fy, wall || K.wall);
    L.rect(0, fy, VW, VH - fy, floor || K.floor);
    L.hline(0, fy, VW, K.floorD);
    for (var x = 4; x < VW; x += 12) L.vline(x, fy + 1, VH - fy - 1, K.floorD);
  }
  function windowNight(L, x, y, w, h, f) {
    L.box(x, y, w, h, K.sky, K.o);
    L.rect(x + 1, y + 1, w - 2, h - 2, K.sky);
    L.px(x + 3, y + 3, K.star); L.px(x + w - 4, y + 2, f ? K.star : K.sky2); L.px(x + w - 6, y + h - 4, K.star);
    L.vline(x + Math.floor(w / 2), y + 1, h - 2, K.o); L.hline(x + 1, y + Math.floor(h / 2), w - 2, K.o);
  }
  function desk(L, x, y, w) {
    L.rect(x, y, w, 3, K.desk); L.hline(x, y, w, K.deskL); L.hline(x, y + 3, w, K.deskD);
    L.rect(x + 1, y + 4, 2, VH - y - 4, K.deskD); L.rect(x + w - 3, y + 4, 2, VH - y - 4, K.deskD);
    L.rect(x - 1, y - 1, w + 2, 1, K.o); L.vline(x - 1, y, 4, K.o); L.vline(x + w, y, 4, K.o);
  }
  function laptop(L, x, y, scr) {
    // y = desk top; screen above
    L.box(x, y - 11, 16, 11, scr || K.scr, K.o);
    L.rect(x - 2, y - 1, 20, 2, K.lap); L.hline(x - 2, y, 20, K.lapD); L.px(x - 3, y - 1, K.o); L.px(x + 18, y - 1, K.o);
  }
  function page(L, x, y, w, h) {
    L.box(x, y, w, h, K.paper, K.paperD);
    for (var j = y + 2; j < y + h - 1; j += 2) L.hline(x + 2, j, w - 4 - ((j / 2) % 2 ? 1 : 0), K.ink);
  }
  function phone(L, x, y, w, h, scr) {
    L.box(x, y, w, h, K.phone, K.o);
    L.rect(x + 1, y + 2, w - 2, h - 4, scr || K.phoneS);
  }
  function hand(L, x, y, skin, skinD) {
    L.rect(x, y, 4, 3, skin || K.skin); L.hline(x, y + 2, 4, skinD || K.skinD); L.px(x + 4, y + 1, skin || K.skin);
  }
  // small figure seen from the front or back: head 6x6, body 8x7 (x = left edge, y = top)
  function figure(L, x, y, shirt, shirtD, skin, hair, back) {
    L.box(x + 1, y + 6, 8, 8, shirt, K.o); L.rect(x + 2, y + 12, 6, 1, shirtD);
    L.box(x + 2, y, 6, 7, back ? hair : skin, K.o);
    if (!back) { L.rect(x + 3, y + 1, 4, 2, hair); L.px(x + 4, y + 4, K.o); L.px(x + 6, y + 4, K.o); }
  }
  function bubble(L, x, y, w, h, tailLeft) {
    L.box(x, y, w, h, K.bubble, K.bubbleD);
    L.px(tailLeft ? x + 2 : x + w - 3, y + h, K.bubbleD); L.px(tailLeft ? x + 1 : x + w - 2, y + h + 1, K.bubbleD);
  }

  var VIG = {
    desk_cv: function (L, f) {
      room(L, K.wall, K.floor, 26); windowNight(L, 3, 3, 12, 10, f);
      L.rect(36, 4, 6, 8, K.cork); L.box(37, 5, 4, 5, K.paper, K.paperD);
      desk(L, 4, 24, 40);
      laptop(L, 8, 23, K.scr); L.rect(10, 14, 8, 1, K.scrL); L.rect(10, 16, 11, 1, K.scrL); L.rect(10, 18, 6, 1, K.scrL);
      if (f) L.rect(17, 18, 1, 2, K.scrW);
      page(L, 29, 14, 11, 10); text(L, 31, 15, 'CV', K.red); L.px(36, 22, K.red);
    },
    hobby: function (L, f) {
      L.rect(0, 0, VW, 26, K.sky); L.rect(0, 20, VW, 6, K.city);
      for (var i = 2; i < VW; i += 7) L.rect(i, 21 + (i % 3), 2, 1, K.cityL);
      L.px(6, 4, K.star); L.px(40, 6, K.star); L.px(28, 3, f ? K.star : K.sky2);
      L.rect(0, 26, VW, 10, K.stepD); L.hline(0, 26, VW, K.step);
      L.rect(0, 22, VW, 1, K.rail); for (var x = 1; x < VW; x += 5) L.vline(x, 22, 4, K.rail);
      // guitar leaning
      L.ell(20, 27, 5, 4.5, K.guitar); L.ell(20, 21.5, 3.6, 3.2, K.guitar); L.ell(20, 27, 1.6, 1.6, K.guitarD);
      L.rect(19, 6, 2, 13, K.guitarD); L.rect(18, 3, 4, 4, K.deskD); L.hline(17, 30, 6, K.deskD);
      L.vline(19, 7, 21, K.paperD); L.vline(20, 7, 21, K.paperD);
      // notes
      var ny = f ? 8 : 10;
      L.grid(30, ny, ['.##', '.#.', '.#.', '##.', '##.'], { '#': K.yellow });
      L.grid(36, ny + 3, ['.#', '.#', '##', '##'], { '#': K.yellow });
    },
    two_desk: function (L, f) {
      room(L, K.wall, K.floor, 24);
      L.rect(4, 4, 10, 8, K.cork);
      figure(L, 8, 8 + (f ? 1 : 0), K.shirt, K.shirtD, K.skin, K.hair, true);
      figure(L, 28, 8, K.shirt2, K.shirt2D, K.skin2, K.hair2, true);
      desk(L, 2, 22, 44);
      laptop(L, 16, 21, K.scr); L.rect(18, 13, 9, 1, K.scrL); L.rect(18, 15, 6, 1, K.scrL);
      page(L, 36, 17, 8, 5);
    },
    phone_type: function (L, f) {
      L.rect(0, 0, VW, VH, K.wallD);
      phone(L, 14, 4, 18, 30, K.scr);
      bubble(L, 16, 7, 10, 5, true); L.hline(18, 9, 6, K.ink);
      L.box(20, 14, 10, 5, K.chat, K.chatD); L.hline(22, 16, 6, K.chatD);
      bubble(L, 16, 21, 9, 5, true);
      L.px(18, 23, f ? K.ink : K.bubbleD); L.px(20, 23, K.ink); L.px(22, 23, f ? K.bubbleD : K.ink);
      hand(L, 10, 26, K.skin, K.skinD); L.rect(8, 27, 4, 6, K.skin); L.rect(31, 24, 5, 3, K.skin); L.rect(34, 25, 6, 8, K.skin);
      L.rect(22, f ? 27 : 28, 3, 3, K.skin);
    },
    desk_laptop: function (L, f) {
      room(L, K.wallD, K.floor, 26);
      for (var x = 2; x < VW; x += 9) { L.rect(x, 3, 7, 18, K.deskD); L.rect(x + 1, 4, 1, 16, K.red); L.rect(x + 3, 6, 1, 14, K.blue); L.rect(x + 5, 5, 1, 15, K.yellow); }
      L.hline(0, 12, VW, K.deskL);
      desk(L, 6, 24, 36);
      laptop(L, 16, 23, K.scr); L.rect(18, 15, 10, 1, K.scrL); L.rect(18, 17, 7, 1, K.scrL);
      L.rect(36, 18, 2, 6, K.metal); L.rect(34, 16, 6, 2, K.lamp); if (f) L.px(37, 19, K.lamp);
    },
    lake_walk: function (L, f) {
      L.rect(0, 0, VW, 18, K.sky);
      L.ell(38, 6, 4, 4, K.moon); L.ell(39.5, 5, 3.2, 3.4, K.sky);
      L.px(6, 3, K.star); L.px(16, 8, K.star); L.px(26, 2, f ? K.star : K.sky2);
      L.rect(0, 14, VW, 10, K.water);
      for (var x = f ? 2 : 5; x < VW; x += 7) L.hline(x, 16 + (x % 3) * 2, 3, K.waterL);
      L.hline(34, 15, 6, K.moonD); L.hline(35, 18, 4, K.moonD);
      L.rect(0, 24, VW, 12, K.grass); L.hline(0, 24, VW, K.grassL);
      L.tri(-2, 36, 30, 27, 48, 36, K.path); L.tri(10, 36, 30, 27, 48, 31, K.path);
      L.hline(14, 33, 4, K.pathD); L.hline(30, 30, 3, K.pathD);
      L.rect(4, 26, 1, 4, K.grassD); L.rect(42, 27, 1, 3, K.grassD);
    },
    tell_batch: function (L, f) {
      room(L, K.wall, K.floor, 28);
      L.box(5, 3, 38, 23, K.cork, K.corkD);
      page(L, 8, 5, 9, 8); page(L, 31, 5, 9, 7); page(L, 8, 16, 7, 7); page(L, 37, 15, 5, 8);
      L.box(13, 12 + (f ? 0 : 1), 23, 9, K.red, K.redD); text(L, 15, 14 + (f ? 0 : 1), 'FAKE?', K.white);
      L.px(24, 12 + (f ? 0 : 1), K.yellow);
      if (f) { L.px(44, 4, K.yellow); L.px(45, 3, K.yellow); L.px(46, 5, K.yellow); }
      else { L.px(2, 6, K.yellow); L.px(1, 5, K.yellow); }
    },
    laptop_edit: function (L, f) {
      L.rect(0, 0, VW, VH, K.wallD);
      L.box(6, 2, 36, 26, K.scr, K.o);
      L.box(9, 5, 16, 20, K.paper, K.paperD); text(L, 11, 7, 'PDF', K.red);
      L.hline(11, 14, 11, K.ink); L.hline(11, 16, 9, K.ink); L.hline(11, 18, 11, K.ink); L.hline(11, 20, 7, K.ink);
      L.rect(27, 6, 12, 2, K.scrL); L.rect(27, 10, 9, 1, K.scrL); L.rect(27, 12, 11, 1, K.scrL);
      // cursor arrow
      var cx = f ? 20 : 18, cy = f ? 15 : 17;
      L.grid(cx, cy, ['#....', '##...', '#w#..', '#ww#.', '#www#', '#w##.', '##...'], { '#': K.o, w: K.white });
      L.rect(3, 28, 42, 4, K.lap); L.hline(3, 31, 42, K.lapD); L.rect(18, 29, 12, 1, K.lapD);
    },
    desk_notes: function (L, f) {
      room(L, K.wall, K.floor, 24); windowNight(L, 32, 3, 12, 10, f);
      desk(L, 2, 22, 44);
      page(L, 5, 14, 12, 9); page(L, 15, 12, 12, 10);
      L.rect(29, 18, 9, 4, K.phone); L.hline(29, 18, 9, K.o); L.px(30, 19, K.grey);
      L.rect(40, 15, 2, 7, K.yellow); L.rect(40, 14, 2, 1, K.ink);
      if (f) L.px(36, 17, K.phoneS);
    },
    stars: function (L, f) {
      L.rect(0, 0, VW, 26, K.sky); L.rect(0, 0, VW, 8, C('#0E1430'));
      var st = [[4, 3], [11, 9], [19, 4], [27, 11], [35, 3], [42, 9], [8, 15], [31, 17], [44, 16], [22, 14]];
      for (var i = 0; i < st.length; i++) {
        var on = (i + f) % 3 !== 0;
        L.px(st[i][0], st[i][1], on ? K.star : K.sky2);
        if (on && i % 4 === 0) { L.px(st[i][0] - 1, st[i][1], K.moonD); L.px(st[i][0] + 1, st[i][1], K.moonD); L.px(st[i][0], st[i][1] - 1, K.moonD); L.px(st[i][0], st[i][1] + 1, K.moonD); }
      }
      L.rect(0, 26, VW, 10, K.stepD); L.hline(0, 26, VW, K.step);
      L.rect(0, 22, VW, 1, K.rail); for (var x = 1; x < VW; x += 5) L.vline(x, 22, 4, K.rail);
      // lying figure looking up
      L.rect(10, 29, 18, 4, K.shirt); L.rect(10, 29, 18, 1, K.shirtD); L.box(27, 28, 6, 6, K.skin, K.o); L.rect(28, 28, 4, 2, K.hair);
      L.rect(6, 30, 5, 2, K.ink);
    },
    two_sit: function (L, f) {
      L.rect(0, 0, VW, 26, K.wallL); L.rect(0, 26, VW, 10, K.floorD);
      for (var x = 0; x < VW; x += 8) L.vline(x, 26, 10, K.floor);
      L.rect(0, 2, VW, 2, K.wallD); L.rect(14, 4, 2, 4, K.metal); L.ell(15, 9, 2.5, 1.5, K.lamp);
      figure(L, 8, 14, K.shirt, K.shirtD, K.skin, K.hair, false);
      figure(L, 22, 14 + (f ? 1 : 0), K.shirt2, K.shirt2D, K.skin2, K.hair2, false);
      L.rect(9, 27, 8, 3, K.ink); L.rect(23, 27, 8, 3, K.ink);
      L.rect(36, 22, 6, 6, K.bowl); L.rect(37, 23, 4, 1, K.bowlD);
      if (f) L.px(39, 20, K.steam); else L.px(38, 19, K.steam);
    },
    email: function (L, f) {
      L.rect(0, 0, VW, VH, K.wallD);
      L.box(6, 2, 36, 26, K.scr, K.o);
      var ey = f ? 7 : 8;
      L.box(14, ey, 20, 13, K.env, K.envD);
      L.line(14, ey, 24, ey + 7, K.envD); L.line(33, ey, 24, ey + 7, K.envD);
      L.ell(35, ey + 1, 3, 3, K.red); L.px(35, ey + 1, K.white); L.px(35, ey, K.white);
      L.rect(3, 28, 42, 4, K.lap); L.hline(3, 31, 42, K.lapD); L.rect(18, 29, 12, 1, K.lapD);
    },
    mock_board: function (L, f) {
      room(L, K.wall, K.floor, 28);
      L.box(4, 3, 30, 18, K.board, K.deskD);
      L.hline(7, 7, 12, K.chalk); L.hline(7, 10, 18, K.chalk); L.hline(7, 13, 9, K.chalk);
      L.grid(22, 12, ['#...#', '.#.#.', '..#..'], { '#': K.chalk });
      L.hline(4, 21, 30, K.deskL);
      // chair
      L.rect(36, 16, 8, 2, K.chair); L.rect(36, 8, 2, 14, K.chairD); L.rect(36, 22, 8, 2, K.chair); L.rect(37, 24, 1, 6, K.chairD); L.rect(42, 24, 1, 6, K.chairD);
      L.rect(f ? 26 : 27, 18, 4, 1, K.chalk);
    },
    handshake: function (L, f) {
      room(L, K.wallL, K.floor, 24);
      L.box(5, 2, 19, 8, K.paper, K.paperD); text(L, 7, 4, 'CDPO', K.blue);
      desk(L, 2, 24, 44);
      page(L, 30, 18, 12, 6); L.hline(32, 22, 6, K.blue);
      // sleeves and hands meeting
      L.rect(0, 15, 13, 6, K.shirt); L.rect(0, 15, 13, 1, K.shirtD);
      L.rect(35, 13, 13, 6, K.shirt2); L.rect(35, 13, 13, 1, K.shirt2D);
      L.ell(17, 17.5 + (f ? 1 : 0), 5, 3, K.skin); L.ell(27, 16.5 + (f ? 1 : 0), 5, 3, K.skin2);
      L.rect(21, 15 + (f ? 1 : 0), 4, 4, K.skin); L.hline(19, 19 + (f ? 1 : 0), 6, K.skinD);
      if (!f) { L.px(22, 10, K.yellow); L.px(24, 9, K.yellow); L.px(26, 10, K.yellow); }
      else { L.px(21, 9, K.yellow); L.px(27, 9, K.yellow); }
    },
    phone_post: function (L, f) {
      L.rect(0, 0, VW, VH, K.wallD);
      phone(L, 14, 2, 20, 32, K.bubble);
      L.box(17, 6, 14, 14, K.paper, K.paperD); L.rect(19, 8, 6, 1, K.blue); L.hline(19, 11, 9, K.ink); L.hline(19, 13, 8, K.ink); L.hline(19, 15, 9, K.ink); L.ell(27, 17, 1.6, 1.6, K.red);
      L.grid(17, 23, ['#.#.', '###.', '.#..'], { '#': K.heart });
      L.grid(23, 23, ['.#..', '###.', '###.'], { '#': K.like });
      L.hline(18, 28, 10, K.bubbleD);
      var hy = f ? 4 : 6;
      L.grid(36, hy, ['#.#', '###', '.#.'], { '#': K.heart });
      L.grid(40, hy + 6, ['#.#', '###', '.#.'], { '#': K.heart });
      L.grid(6, hy + 4, ['.#.', '###', '###'], { '#': K.like });
    },
    books: function (L, f) {
      room(L, K.wall, K.floor, 26);
      desk(L, 2, 26, 44);
      var cols = [K.pink, K.like, K.yellow, K.green, K.shirt2];
      for (var i = 0; i < 5; i++) { L.box(8 + (i % 2), 20 - i * 3, 18, 3, cols[i], K.o); L.hline(10, 21 - i * 3, 10, K.paper); }
      L.box(28, 16, 14, 10, K.paper, K.paperD); L.hline(30, 19, 9, K.ink); L.hline(30, 21, 10, K.ink); L.rect(30, 18, 7, 2, C('#E9FF57'));
      var hx = f ? 36 : 37;
      L.line(hx, 9, hx + 5, 4, K.o); L.line(hx + 1, 9, hx + 6, 4, C('#E9FF57')); L.line(hx + 1, 10, hx + 6, 5, C('#B8CC2A'));
    },
    maggi: function (L, f) {
      L.rect(0, 0, VW, 20, K.wallD); L.rect(4, 3, 10, 6, K.lamp); L.rect(5, 9, 8, 1, K.deskD);
      L.rect(0, 20, VW, 16, K.desk); L.hline(0, 20, VW, K.deskL); L.hline(0, 35, VW, K.deskD);
      function bowl(x, y) {
        L.ell(x, y + 1, 7, 4, K.bowlD); L.ell(x, y - 1, 7.4, 3, K.o); L.ell(x, y - 1, 6.6, 2.4, K.bowl); L.ell(x, y - 1, 5.4, 1.6, K.noodle);
        L.hline(x - 4, y - 2, 2, K.noodleD); L.hline(x - 1, y - 1, 3, K.noodleD); L.hline(x + 3, y - 2, 2, K.noodleD); L.px(x - 3, y, K.noodleD); L.hline(x - 4, y + 3, 8, K.white);
      }
      bowl(14, 27); bowl(34, 29);
      L.rect(38, 18, 2, 10, K.metal);
      var s = f ? 1 : 0;
      L.vline(12 + s, 15, 3, K.steam); L.vline(15 - s, 13, 3, K.steam); L.vline(33 - s, 17, 3, K.steam); L.vline(36 + s, 15, 3, K.steam);
      L.rect(22, 23, 3, 5, K.paper); L.rect(22, 23, 3, 1, K.red);
    },
    phone_call: function (L, f) {
      L.rect(0, 0, VW, VH, K.wallD);
      phone(L, 16, 3, 16, 30, K.scr);
      L.ell(24, 13, 4, 4, K.chat); L.grid(22, 11, ['#...', '##..', '.#..', '..##'], { '#': K.white });
      L.hline(19, 21, 10, K.scrL); L.hline(21, 24, 6, K.scrL);
      L.ell(20, 29, 2, 2, K.red); L.ell(28, 29, 2, 2, K.chat);
      if (f) { L.line(35, 9, 37, 7, K.chat); L.line(36, 13, 39, 13, K.chat); L.line(35, 17, 37, 19, K.chat); }
      else { L.line(11, 9, 9, 7, K.chat); L.line(10, 13, 7, 13, K.chat); L.line(11, 17, 9, 19, K.chat); }
    },
    bed_sleep: function (L, f) {
      room(L, K.wallD, K.floorD, 26); windowNight(L, 30, 3, 12, 10, f);
      L.rect(3, 20, 34, 8, K.bedF); L.rect(3, 14, 3, 14, K.bedF);
      L.box(6, 17, 8, 5, K.pillow, K.paperD);
      L.box(12, 18 + (f ? 0 : 1), 25, 8, K.blanket, K.blanketD); L.hline(13, 19 + (f ? 0 : 1), 23, K.blanketL);
      L.box(8, 15, 6, 5, K.skin, K.o); L.rect(9, 15, 4, 2, K.hair);
      var zy = f ? 3 : 5;
      text(L, 16, zy + 4, 'z', K.white); text(L, 20, zy, 'Z', K.white);
    },
    mic_talk: function (L, f) {
      room(L, K.wall, K.floor, 26);
      L.rect(0, 0, VW, 3, K.wallD); L.rect(10, 3, 2, 3, K.metal); L.rect(8, 6, 6, 2, K.lamp);
      // spotlight pool on the floor
      L.ell(18, 30, 13, 4, C('#9C7650')); L.ell(18, 30, 9, 2.6, C('#B8906A'));
      // stand and mic
      L.vline(18, 13, 17, K.micD); L.hline(14, 30, 9, K.micD); L.hline(15, 29, 7, K.micD);
      L.rect(17, 12, 3, 2, K.micD);
      L.ell(18.5, 8.5, 3.2, 4, K.o); L.ell(18.5, 8.5, 2.4, 3.2, K.mic);
      L.hline(17, 7, 3, K.micD); L.hline(17, 9, 3, K.micD); L.px(17, 6, K.white);
      // sound waves
      var w = f ? 1 : 0;
      L.grid(24 + w, 5, ['#..', '.#.', '.#.', '.#.', '#..'], { '#': K.yellow });
      L.grid(28 + w * 2, 3, ['#...', '.#..', '..#.', '..#.', '..#.', '.#..', '#...'], { '#': f ? K.yellow : K.yellowD });
      // chair waiting
      L.rect(36, 18, 8, 2, K.chair); L.rect(36, 10, 2, 12, K.chairD); L.rect(36, 22, 8, 2, K.chair); L.rect(37, 24, 1, 6, K.chairD); L.rect(42, 24, 1, 6, K.chairD);
    },
    notes_share: function (L, f) {
      L.rect(0, 0, VW, VH, K.desk); L.hline(0, 0, VW, K.deskL);
      for (var y = 6; y < VH; y += 9) L.hline(0, y, VW, K.deskD);
      var px = f ? 18 : 16;
      L.rect(0, 14, 10, 7, K.shirt); L.ell(12, 17, 4, 3, K.skin);
      L.rect(38, 13, 10, 7, K.shirt2); L.ell(36, 16, 4, 3, K.skin2);
      L.box(px, 10, 13, 15, K.paper, K.paperD); L.hline(px + 2, 13, 9, K.ink); L.hline(px + 2, 15, 7, K.ink); L.hline(px + 2, 17, 9, K.ink); L.hline(px + 2, 19, 6, K.ink);
      L.rect(px + 9, 20, 3, 3, K.yellow);
    },
    whiteboard: function (L, f) {
      room(L, K.wall, K.floor, 30);
      L.box(3, 2, 34, 24, K.wb, K.wbD);
      L.box(16, 5, 8, 4, K.wb, K.blue);
      L.line(19, 9, 10, 14, K.blue); L.line(20, 9, 29, 14, K.blue);
      L.box(6, 14, 8, 4, K.wb, K.blue); L.box(26, 14, 8, 4, K.wb, K.blue);
      L.line(9, 18, 7, 21, K.blue); L.line(10, 18, 12, 21, K.blue); L.line(29, 18, 28, 21, K.blue); L.line(30, 18, 32, 21, K.blue);
      L.px(7, 22, K.red); L.px(12, 22, K.red); L.px(28, 22, K.red); L.px(32, 22, K.red);
      L.hline(3, 26, 34, K.wbD);
      var mx = f ? 40 : 39;
      L.line(mx, 22, mx + 5, 15, K.o); L.line(mx + 1, 22, mx + 6, 15, K.red); L.px(mx, 23, K.red);
    },
    xerox: function (L, f) {
      room(L, K.wallL, K.floor, 28);
      L.box(8, 12, 26, 18, K.xer, K.xerD); L.rect(9, 13, 24, 3, K.xerL);
      L.box(6, 9, 30, 4, K.xerD, K.greyD);
      L.rect(10, 16, 22, 1, f ? K.glow : K.xer);
      L.rect(27, 18, 4, 2, K.glow); L.rect(11, 22, 20, 1, K.greyD); L.rect(11, 25, 20, 1, K.greyD);
      for (var i = 0; i < 4; i++) L.box(36 + (i % 2), 24 - i * 2, 10, 3, K.paper, K.paperD);
      L.box(34, 18 - (f ? 1 : 0), 10, 3, K.paper, K.paperD);
    },
    signup: function (L, f) {
      L.rect(0, 0, VW, VH, K.wallD);
      L.box(10, 3, 28, 32, K.clip, K.clipD);
      L.box(12, 6, 24, 27, K.paper, K.paperD);
      L.box(19, 1, 10, 5, K.metal, K.greyD);
      for (var y = 9; y < 31; y += 3) { L.hline(14, y, 2, K.ink); L.hline(18, y, 13, K.blue); L.px(32, y, K.chat); }
      if (f) L.hline(18, 30, 13, K.blue); else L.hline(18, 30, 9, K.blue);
      L.line(38, 26, 44, 18, K.o); L.line(39, 26, 45, 18, K.blue);
    },
    steps_sit: function (L, f) {
      L.rect(0, 0, VW, 16, K.sky3); L.rect(0, 0, VW, 6, K.sky4);
      L.ell(38, 10, 5, 5, f ? K.sunL : K.sun); L.ell(38, 10, 3.6, 3.6, K.sun);
      for (var s = 0; s < 4; s++) { L.rect(0, 16 + s * 5, VW, 5, s % 2 ? K.step : K.stepL); L.hline(0, 20 + s * 5, VW, K.stepD); }
      figure(L, 14, 12, K.shirt2, K.shirt2D, K.skin, K.hair, false);
      L.rect(15, 26, 8, 2, K.ink); L.rect(15, 28, 2, 3, K.ink); L.rect(21, 28, 2, 3, K.ink);
      L.box(28, 22, 5, 4, K.paper, K.paperD);
      L.line(31, 12, 27, 14, K.sunL);
    }
  };
  function fallbackVig(L, f) {
    L.rect(0, 0, VW, 20, K.sky2); L.rect(0, 20, VW, 16, K.grass); L.hline(0, 20, VW, K.grassL);
    L.box(8, 6, 20, 15, K.stepL, K.stepD); L.rect(8, 4, 20, 3, K.redD);
    for (var x = 11; x < 26; x += 5) L.box(x, 10, 3, 4, f ? K.lamp : K.cityL, K.o);
    L.rect(16, 16, 4, 5, K.deskD);
    L.tri(0, 36, 18, 21, 26, 36, K.path);
    L.ell(38, 12, 5, 5, K.grassD); L.ell(38, 11, 4, 4, K.grassL); L.rect(37, 16, 2, 5, K.deskD);
  }

  var vigCache = {};
  function vigFrame(t) {
    t = +t || 0;
    if (t >= 2) return Math.floor(t / 600) % 2;
    return t >= 1 ? 1 : 0;
  }
  function vignette(id, t) {
    var f = vigFrame(t), fn = VIG[id] ? id : '_fallback', key = fn + ':' + f;
    if (vigCache[key] !== undefined) return vigCache[key];
    var cv = null;
    try {
      var L = new Layer(VW, VH);
      (VIG[id] || fallbackVig)(L, f);
      cv = toCanvas(L);
    } catch (e) {
      try { var L2 = new Layer(VW, VH); fallbackVig(L2, f); cv = toCanvas(L2); } catch (e2) { cv = null; }
    }
    vigCache[key] = cv;
    return cv;
  }
  function drawVignette(ctx, id, x, y, w, h, t) {
    if (!ctx) return;
    var cv = vignette(id, t);
    if (!cv) return;
    var prev = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, Math.round(x), Math.round(y), Math.round(w || VW), Math.round(h || VH));
    ctx.imageSmoothingEnabled = prev;
  }

  // a stable starting accessory for a player id (never 'none'), so two players in one team differ
  function defaultAcc(cid) {
    var h = 5381, str = String(cid == null ? '' : cid);
    for (var i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
    return ACCESSORIES[1 + (h % (ACCESSORIES.length - 1))].id;
  }

  // build every frame now (optional; frames also build on first use)
  function warm(teams) {
    var n = 0;
    (teams || TEAMS).forEach(function (tm) {
      for (var d = 0; d < 8; d++) for (var s = 0; s < 4; s++) for (var a = 0; a < ACCESSORIES.length; a++) { frame(tm, d, s, ACCESSORIES[a].id); n++; }
    });
    return n;
  }

  var api = {
    version: '1.0.0',
    SIZE: SIZE, FOOT_X: FOOT_X, FOOT_Y: FOOT_Y, VIGNETTE_W: VW, VIGNETTE_H: VH, STEP_PX: STEP_PX,
    TEAMS: TEAMS.slice(), ACCESSORIES: ACCESSORIES, VIGNETTES: Object.keys(VIG),
    frame: frame, draw: draw, vignette: vignette, drawVignette: drawVignette,
    dirFromVector: dirFromVector, stepFromDistance: stepFromDistance, defaultAcc: defaultAcc, warm: warm
  };
  root.DZSprites = api;
})(typeof window !== 'undefined' ? window : globalThis);
