/*
  DAY ZERO transport client. Classic script, one global: DZNet. Also loads in Node 18+.
  Talks to server.js with HTTP long-polling (DESIGN.md section 8).

  var conn = DZNet.connect({ room, cid, role, onMessage(msg){}, onStatus(status, detail){} });
      status is 'connecting' | 'online' | 'offline'
  conn.send(to, type, data)  -> Promise of { ok, seq, serverNow } or { ok:false, error }. Never rejects.
  conn.serverNow()           -> server clock estimate in ms
  conn.close()
  conn.cursor()              -> { epoch, seq }  save it with the game to resume exactly after a reload
  DZNet.makeCid(room, role)  -> random id kept in localStorage per room and role
  DZNet.info()               -> Promise of /api/info, or null (file:// or no server)
  DZNet.watchInfo(cb)        -> calls cb(info) whenever /api/info changes; returns stop()

  Options for connect (all optional except room): cid, role ('host' | 'phone', default phone),
  base (server origin, default same origin), resume ({ epoch, seq } from conn.cursor()),
  fetch (custom fetch, used by tests).
  Nothing here throws into the page: errors become 'offline' status and retries with backoff.
*/
(function (root) {
  'use strict';

  var VERSION = '1.1.0';
  var POLL_TIMEOUT_MS = 40000;  // server holds a poll up to 25 s; allow for a slow tunnel
  var SEND_TIMEOUT_MS = 10000;
  var SEND_RETRY_DELAYS = [300, 800, 1600, 3000];
  var VOLATILE_TIMEOUT_MS = 5000;
  var MAX_BODY = 64 * 1024;

  function now() { return Date.now(); }
  function hasLocation() { return !!(root.location && typeof root.location.protocol === 'string'); }
  function isFileMode() { return hasLocation() && root.location.protocol === 'file:'; }

  function warn() {
    try { if (root.console && root.console.warn) root.console.warn.apply(root.console, arguments); } catch (e) { /* ignore */ }
  }

  function safeCall(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    try { return fn.apply(null, args); } catch (e) { warn('[DZNet] handler error:', e); }
    return undefined;
  }

  /* ---------- storage that never throws (private mode, Node, blocked cookies) ---------- */
  var mem = {};
  function storage() {
    try {
      var s = root.localStorage;
      if (!s) return null;
      var k = '__dz_probe';
      s.setItem(k, '1');
      s.removeItem(k);
      return s;
    } catch (e) { return null; }
  }
  function storeGet(k) {
    var s = storage();
    try { if (s) return s.getItem(k); } catch (e) { /* fall through */ }
    return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null;
  }
  function storeSet(k, v) {
    mem[k] = v;
    var s = storage();
    try { if (s) s.setItem(k, v); } catch (e) { /* memory copy is enough */ }
  }

  function randomId(n) {
    var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var out = '';
    var c = root.crypto;
    if (c && typeof c.getRandomValues === 'function') {
      var buf = new Uint8Array(n);
      c.getRandomValues(buf);
      for (var i = 0; i < n; i++) out += chars.charAt(buf[i] % 36);
    } else {
      for (var j = 0; j < n; j++) out += chars.charAt(Math.floor(Math.random() * 36));
    }
    return out;
  }

  function cleanRoom(v) {
    if (v === null || v === undefined) return '';
    var s = String(v).trim().toUpperCase();
    return /^[A-Z0-9_-]{1,40}$/.test(s) ? s : '';
  }

  function roomFromLocation() {
    try {
      if (!hasLocation() || !root.location.search) return '';
      var m = /[?&]r=([^&#]*)/.exec(root.location.search);
      return m ? cleanRoom(decodeURIComponent(m[1])) : '';
    } catch (e) { return ''; }
  }

  function makeCid(room, role) {
    var r = cleanRoom(room) || roomFromLocation() || 'DEFAULT';
    var ro = role === 'host' ? 'host' : 'phone';
    var key = 'dz:cid:' + ro + ':' + r;
    var cid = storeGet(key);
    if (!cid || !/^[A-Za-z0-9_-]{4,64}$/.test(cid)) {
      cid = (ro === 'host' ? 'h' : 'p') + randomId(11);
      storeSet(key, cid);
    }
    return cid;
  }

  function delay(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

  function getFetch(custom) {
    if (typeof custom === 'function') return custom;
    if (typeof root.fetch === 'function') return function (u, o) { return root.fetch(u, o); };
    return null;
  }

  /* fetch with a timeout; resolves to the Response or rejects */
  function timedFetch(doFetch, url, opts, ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var o = {};
    for (var k in opts) if (Object.prototype.hasOwnProperty.call(opts, k)) o[k] = opts[k];
    if (ctrl) o.signal = ctrl.signal;
    var timer = null;
    var p;
    try { p = Promise.resolve(doFetch(url, o)); } catch (e) { p = Promise.reject(e); }
    var t = new Promise(function (resolve, reject) {
      timer = setTimeout(function () {
        if (ctrl) { try { ctrl.abort(); } catch (e) { /* ignore */ } }
        reject(new Error('timeout'));
      }, ms);
    });
    return Promise.race([p, t]).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
  }

  /* ---------- connect ---------- */
  function connect(opts) {
    opts = opts || {};
    var room = cleanRoom(opts.room) || roomFromLocation();
    var role = opts.role === 'host' ? 'host' : 'phone';
    var cid = (typeof opts.cid === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(opts.cid)) ? opts.cid : makeCid(room, role);
    var onMessage = typeof opts.onMessage === 'function' ? opts.onMessage : function () {};
    var onStatus = typeof opts.onStatus === 'function' ? opts.onStatus : function () {};
    var base = (opts.base === undefined || opts.base === null) ? '' : String(opts.base).replace(/\/+$/, '');
    var doFetch = getFetch(opts.fetch);

    var st = {
      closed: false,
      status: null,
      since: 0,
      epoch: null,
      immediate: true,      // next poll asks the server to answer at once (fast first contact)
      failures: 0,
      pollToken: 0,         // identifies the poll that is allowed to deliver results
      timer: null,
      offset: 0,
      samples: [],          // clock samples { off, rtt, at }
      lastPing: 0,
      listeners: []
    };
    if (opts.resume && typeof opts.resume === 'object' && opts.resume.epoch && Number(opts.resume.seq) >= 0) {
      st.epoch = String(opts.resume.epoch);
      st.since = Math.floor(Number(opts.resume.seq));
    }

    function setStatus(s, detail) {
      if (st.status === s) return;
      st.status = s;
      safeCall(onStatus, s, detail || null);
    }

    var api = {
      cid: cid,
      room: room,
      role: role,
      send: send,
      serverNow: serverNow,
      close: close,
      cursor: function () { return { epoch: st.epoch, seq: st.since }; },
      lastSeq: function () { return st.since; },
      status: function () { return st.status; },
      reconnect: function () { restartNow(); }
    };

    // No server (opened from file://), no room or no fetch: behave as a quiet offline link.
    if ((!base && isFileMode()) || !doFetch || !room) {
      st.closed = true;
      var reason = !room ? 'no-room' : (!doFetch ? 'no-fetch' : 'file');
      setTimeout(function () { setStatus('offline', { reason: reason }); }, 0);
      api.send = function () { return Promise.resolve({ ok: false, offline: true, error: reason }); };
      api.serverNow = now;
      api.close = function () {};
      return api;
    }

    /* ----- server clock ----- */
    function clockSample(serverTime, t0, t1) {
      if (typeof serverTime !== 'number' || !isFinite(serverTime)) return;
      var rtt = t1 - t0;
      if (rtt < 0 || rtt > 1500) return; // held polls and slow replies say little about the clock
      st.samples.push({ off: serverTime + rtt / 2 - t1, rtt: rtt, at: t1 });
      while (st.samples.length > 16) st.samples.shift();
      var best = null;
      for (var i = 0; i < st.samples.length; i++) {
        var s = st.samples[i];
        if (t1 - s.at > 300000) continue; // ignore samples older than 5 minutes
        if (!best || s.rtt < best.rtt) best = s;
      }
      if (best) st.offset = best.off;
    }
    function serverNow() { return now() + st.offset; }

    function ping() {
      st.lastPing = now();
      var t0 = now();
      return timedFetch(doFetch, base + '/api/time?_=' + t0, { method: 'GET', cache: 'no-store' }, 5000)
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (j) { if (j) clockSample(j.serverNow, t0, now()); })
        .catch(function () { /* ignore */ });
    }

    /* ----- polling ----- */
    function pollUrl() {
      return base + '/api/poll?room=' + encodeURIComponent(room) +
        '&cid=' + encodeURIComponent(cid) +
        '&role=' + role +
        '&since=' + st.since +
        (st.epoch ? '&epoch=' + encodeURIComponent(st.epoch) : '') +
        (st.immediate ? '&wait=0' : '') +
        '&_=' + now();
    }

    function backoff(n) {
      var cap = role === 'host' ? 2000 : 5000;
      var b = Math.min(cap, 400 * Math.pow(2, Math.min(n - 1, 6)));
      return Math.round(b * (0.5 + Math.random() * 0.5));
    }

    function schedule(ms) {
      if (st.closed) return;
      if (st.timer) clearTimeout(st.timer);
      st.timer = setTimeout(function () { st.timer = null; poll(); }, ms);
    }

    function handleBody(body, t0, t1) {
      if (!body || typeof body !== 'object') throw new Error('bad response');
      clockSample(body.serverNow, t0, t1);
      if (typeof body.epoch === 'string' && body.epoch !== st.epoch) {
        // New server run: its seq numbers start again from 1. The server has already
        // answered as if since were 0, so accept everything in this reply.
        st.epoch = body.epoch;
        st.since = 0;
      }
      var msgs = Array.isArray(body.messages) ? body.messages : [];
      for (var i = 0; i < msgs.length; i++) {
        var m = msgs[i];
        if (!m || typeof m.seq !== 'number') continue;
        if (m.seq <= st.since) continue; // already delivered (overlapping polls)
        st.since = m.seq;
        safeCall(onMessage, m);
        if (st.closed) return;
      }
      if (typeof body.latestSeq === 'number' && body.latestSeq > st.since) st.since = body.latestSeq;
    }

    function poll() {
      if (st.closed) return;
      var token = ++st.pollToken;
      var t0 = now();
      var url = pollUrl();
      timedFetch(doFetch, url, { method: 'GET', cache: 'no-store', headers: { Accept: 'application/json' } }, POLL_TIMEOUT_MS)
        .then(function (res) {
          if (!res.ok) {
            return res.json().catch(function () { return {}; }).then(function (j) {
              var e = new Error((j && (j.message || j.error)) || ('HTTP ' + res.status));
              e.status = res.status;
              e.code = j && j.error;
              throw e;
            });
          }
          return res.json();
        })
        .then(function (body) {
          if (st.closed || token !== st.pollToken) return;
          handleBody(body, t0, now());
          if (st.closed) return;
          st.failures = 0;
          st.immediate = false;
          setStatus('online');
          if (now() - st.lastPing > 60000) ping();
          schedule(0);
        })
        .catch(function (err) {
          if (st.closed || token !== st.pollToken) return;
          st.failures++;
          st.immediate = true;
          var detail = { reason: (err && err.code) || (err && err.message) || 'network', status: err && err.status, failures: st.failures };
          if (err && err.code === 'host-taken') warn('[DZNet] ' + err.message);
          setStatus(st.status === null || (st.status === 'connecting' && st.failures < 2) ? 'connecting' : 'offline', detail);
          if (st.failures >= 2) setStatus('offline', detail);
          schedule(backoff(st.failures));
        });
    }

    /* Start a fresh poll now (tab came back, network came back, or a send just worked). */
    function restartNow() {
      if (st.closed) return;
      st.pollToken++;     // the poll in flight can no longer deliver; its answer is ignored
      st.immediate = true;
      schedule(0);
    }

    /* ----- sending ----- */
    /*
      opts.volatile: for positions and emotes. One try, short timeout, no message id: a newer
      message replaces a lost one, and the server's duplicate table stays free for votes.
    */
    function send(to, type, data, opts) {
      if (st.closed) return Promise.resolve({ ok: false, error: 'closed' });
      var volatile = !!(opts && opts.volatile);
      var payload;
      try {
        var msg = { room: room, cid: cid, role: role, to: to, type: type, data: data === undefined ? {} : data };
        if (!volatile) msg.mid = randomId(12);
        payload = JSON.stringify(msg);
      } catch (e) {
        return Promise.resolve({ ok: false, error: 'data is not JSON-serialisable' });
      }
      if (payload.length > MAX_BODY) {
        warn('[DZNet] message "' + type + '" is ' + payload.length + ' bytes; the server limit is 64 KB, it will be refused.');
      }
      function attempt(n) {
        if (st.closed) return Promise.resolve({ ok: false, error: 'closed' });
        var t0 = now();
        return timedFetch(doFetch, base + '/api/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          cache: 'no-store'
        }, volatile ? VOLATILE_TIMEOUT_MS : SEND_TIMEOUT_MS).then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (body) {
            if (res.ok && body && body.ok) {
              clockSample(body.serverNow, t0, now());
              if (st.status !== 'online') restartNow(); // the network is back: do not wait for backoff
              return body;
            }
            var status = res.status;
            if (!volatile && (status === 429 || status >= 500) && n < SEND_RETRY_DELAYS.length) {
              return delay(SEND_RETRY_DELAYS[n]).then(function () { return attempt(n + 1); });
            }
            if (status === 413) warn('[DZNet] server refused "' + type + '": body over 64 KB');
            return { ok: false, status: status, error: (body && (body.message || body.error)) || ('HTTP ' + status) };
          });
        }, function (err) {
          // Network error or timeout. Retrying is safe: the server drops duplicates by message id.
          if (!volatile && n < SEND_RETRY_DELAYS.length && !st.closed) {
            return delay(SEND_RETRY_DELAYS[n]).then(function () { return attempt(n + 1); });
          }
          return { ok: false, error: String((err && err.message) || err || 'network error') };
        });
      }
      return attempt(0).catch(function (e) { return { ok: false, error: String(e) }; });
    }

    function close() {
      if (st.closed) return;
      st.closed = true;
      st.pollToken++;
      if (st.timer) clearTimeout(st.timer);
      st.timer = null;
      for (var i = 0; i < st.listeners.length; i++) {
        try { st.listeners[i][0].removeEventListener(st.listeners[i][1], st.listeners[i][2]); } catch (e) { /* ignore */ }
      }
      st.listeners = [];
    }

    function listen(target, ev, fn) {
      try {
        if (target && target.addEventListener) {
          target.addEventListener(ev, fn);
          st.listeners.push([target, ev, fn]);
        }
      } catch (e) { /* ignore */ }
    }

    // Phones sleep, switch networks and freeze background tabs. Come back fast when they wake.
    var doc = root.document;
    listen(doc, 'visibilitychange', function () {
      if (doc.visibilityState === 'visible') restartNow();
    });
    listen(root, 'online', restartNow);
    listen(root, 'pageshow', function (e) { if (e && e.persisted) restartNow(); });

    setStatus('connecting');
    ping().then(function () { if (!st.closed && st.samples.length < 3) setTimeout(ping, 400); });
    poll();
    return api;
  }

  /* ---------- server info (/api/info) ---------- */
  function info(base) {
    var b = (base === undefined || base === null) ? '' : String(base).replace(/\/+$/, '');
    var doFetch = getFetch();
    if ((!b && isFileMode()) || !doFetch) return Promise.resolve(null);
    return timedFetch(doFetch, b + '/api/info?_=' + now(), { method: 'GET', cache: 'no-store' }, 6000)
      .then(function (res) { return res.ok ? res.json() : null; })
      .catch(function () { return null; });
  }

  /* Calls cb(info) at start and whenever the tunnel status or URLs change. */
  function watchInfo(cb, opts) {
    opts = opts || {};
    var stopped = false;
    var last = null;
    var timer = null;
    function tick() {
      if (stopped) return;
      info(opts.base).then(function (j) {
        if (stopped) return;
        var key = j ? [j.tunnel, j.publicUrl, j.lanUrl].join('|') : 'null';
        if (key !== last) { last = key; safeCall(cb, j); }
        var settled = j && (j.tunnel === 'up' || j.tunnel === 'off');
        timer = setTimeout(tick, settled ? 10000 : 2000);
      });
    }
    tick();
    return function stop() { stopped = true; if (timer) clearTimeout(timer); };
  }

  /* The phone link for a room: the public tunnel if it is up, else the LAN address. */
  function joinUrl(inf, room) {
    var r = cleanRoom(room);
    var b = inf && (inf.publicUrl || inf.lanUrl);
    if (!b && hasLocation() && /^https?:/.test(root.location.protocol)) b = root.location.origin;
    return (b || '') + '/p?r=' + r;
  }

  function qrUrl(text, size) {
    return '/api/qr?text=' + encodeURIComponent(text) + (size ? '&size=' + Math.round(size) : '');
  }

  /*
    throttle(sendFn, gapMs): sends the newest value of a stream (a walker's position) at most once
    per gapMs, with one request in flight. Latest wins: a value still waiting is replaced by a newer
    one. push(v, true) sends as soon as the request in flight is done, without waiting for the gap
    (a mode change). The last value is always sent in the end, so the trailing position arrives.
    sendFn(v) must return a promise. stop() drops anything waiting and sends nothing more.
  */
  function throttle(sendFn, gapMs) {
    var t = { pending: null, urgent: false, inflight: false, lastAt: -Infinity, timer: null, stopped: false, sent: 0, replaced: 0 };
    function clock() { return Date.now(); }
    function arm() {
      if (t.stopped || t.inflight || t.timer || !t.pending) return;
      var wait = t.urgent ? 0 : Math.max(0, t.lastAt + gapMs - clock());
      if (wait <= 0) { fire(); return; }
      t.timer = setTimeout(function () { t.timer = null; arm(); }, wait);
    }
    function fire() {
      var v = t.pending;
      t.pending = null;
      t.urgent = false;
      t.inflight = true;
      t.lastAt = clock();
      t.sent++;
      var p;
      try { p = Promise.resolve(sendFn(v)); } catch (e) { p = Promise.resolve(null); }
      p.then(done, done);
    }
    function done() {
      t.inflight = false;
      arm();
    }
    return {
      push: function (v, urgent) {
        if (t.stopped) return;
        if (t.pending) t.replaced++;
        t.pending = v;
        if (urgent) {
          t.urgent = true;
          if (t.timer) { clearTimeout(t.timer); t.timer = null; }
        }
        arm();
      },
      stop: function () {
        t.stopped = true;
        t.pending = null;
        if (t.timer) { clearTimeout(t.timer); t.timer = null; }
      },
      busy: function () { return t.inflight || !!t.pending; },
      stats: function () { return { sent: t.sent, replaced: t.replaced, inflight: t.inflight, waiting: !!t.pending }; }
    };
  }

  root.DZNet = {
    version: VERSION,
    throttle: throttle,
    connect: connect,
    makeCid: makeCid,
    info: info,
    watchInfo: watchInfo,
    joinUrl: joinUrl,
    qrUrl: qrUrl,
    cleanRoom: cleanRoom
  };
})(typeof window !== 'undefined' ? window : globalThis);
