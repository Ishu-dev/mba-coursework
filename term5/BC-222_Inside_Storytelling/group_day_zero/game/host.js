/* DAY ZERO host (projector) app. Classic script. Uses DZContent, DZEngine, DZAudio, DZNet when present.
   Exposes window.DZHost for tests and debugging only. */
(function () {
  'use strict';

  var W = window, D = document;
  var STORE = 'dz-host-v1';
  var RING = (W.DZEngine && Array.isArray(W.DZEngine.TEAM_ORDER) && W.DZEngine.TEAM_ORDER.length) ? W.DZEngine.TEAM_ORDER.slice(0, 4) : ['kingfisher', 'myna', 'parakeet', 'bulbul'];
  /* ALL: the four teams the lobby offers and the presenter keys count by (1 to 4). RING: the teams in this
     game (game.teamIds once a game exists), which every in-game view iterates */
  var ALL = RING.slice();
  var SUITS = ['diamond', 'spade', 'heart', 'club'];
  var MINUS = '−';

  /* ================================================================ helpers */
  function $(s, r) { return (r || D).querySelector(s); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function h(tag, attrs, kids) {
    var el = D.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (p) {
        if (p.indexOf('--') === 0) el.style.setProperty(p, v[p]); else el.style[p] = v[p];
      });
      else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    add(el, kids);
    return el;
  }
  function add(el, kids) {
    if (kids === null || kids === undefined || kids === false) return el;
    (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? D.createTextNode(String(c)) : c);
    });
    return el;
  }
  function svgNode(markup) { var t = D.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstChild; }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fill(s, vars) { return String(s === null || s === undefined ? '' : s).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] !== undefined && vars[k] !== null ? vars[k] : m; }); }
  function hash(str) { var x = 2166136261; str = String(str); for (var i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
  function prng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function signed(n) { return n > 0 ? '+' + n : (n < 0 ? MINUS + Math.abs(n) : '0'); }
  function report(e) { try { console.error('[DZHost]', e && e.stack ? e.stack : e); } catch (x) { /* ignore */ } }
  function safe(fn, fallback) { try { return fn(); } catch (e) { report(e); return fallback; } }
  function nowMs() { return Date.now(); }
  function E() { return W.DZEngine; }
  function C() { return W.DZContent || {}; }

  /* ================================================================ copy */
  var DEFAULT_UI = {
    title: 'DAY ZERO', tagline: 'The last weeks before placements. One scoreboard.',
    joinPrompt: 'Scan. Pick a bird. Your vote stays secret.',
    offlineNote: 'Offline mode: teams call out their choice and the presenter sets it.',
    briefing: [], votingHint: 'Vote on your phone. Your team’s majority decides.',
    leaveLine: 'or leave the process', lockLine: 'VOTES LOCKED', dayZeroTitle: 'DAY ZERO', dayZeroTime: '6:00 AM',
    slotsLabel: 'Firms on campus', slotsDarkLabel: 'did not come', winnerLine: '{team} wins Day Zero',
    noWinnerLine: 'Nobody took an offer today.', flipLead: 'The board counted one thing.',
    flipTitle: 'What the board did not count', trustLabel: 'Batch Trust', firmsLine: '{n} firms skipped your batch.',
    argueLead: 'This game argues that', argueHint: 'Finish the sentence on your phone.', creditsTitle: 'DAY ZERO',
    suitsLine: 'The pictures on every option were Bartle’s player types.', noTypeLabel: 'No type yet',
    /* host-only labels; content.js may override any of these */
    chatTitle: 'PGP 62 | Placement Prep', memoHead: 'PLACEMENT COMMITTEE', memoKind: 'CIRCULAR',
    tickerLabel: 'RUMOURS', boardLabel: 'SHORTLISTS', daysLeft: 'DAY ZERO IN {n} DAYS', dayZeroNow: 'DAY ZERO',
    playersOne: 'player', playersMany: 'players', membersLabel: '{n} members', votedOf: '{n} of {m} voted',
    voteSplit: '{n} of {m}', noVotes: 'no votes', coinToss: 'coin toss', drifted: 'no votes: drifted',
    presenterCall: 'presenter call', setBadge: 'SET', typing: '{name} is typing', typingMany: '{n} people are typing',
    nextWeek: 'Week {n}', toDayZero: 'Day Zero', toFlip: 'continue', startHint: 'start', next: 'next',
    weekWord: 'WEEK', afterWeek: 'AFTER W{n}', finalBoard: 'FINAL', blocked: 'blocked',
    offersLabel: 'offers', offerOne: 'offer', bestCtc: 'best {ctc}', newFirm: 'new firm', newFirms: '+{n} new firms',
    noTaker: 'no taker', playedLike: 'Played like', bondsLabel: 'Bonds', selfLabel: 'Self',
    faceDown: 'Ten years later', suitsNobody: 'no team', notesEmpty: 'Answers from phones appear here.', answerOne: 'answer', answersMany: 'answers', shortlistsWord: 'shortlists',
    tunnelWait: 'starting the public link', lanOnly: 'same Wi-Fi only until the public link is up',
    lanOff: 'phones must be on this Wi-Fi', lanErr: 'no public link: phones must be on this Wi-Fi',
    roomLabel: 'ROOM', offline: 'OFFLINE', connecting: 'CONNECTING', addNote: 'Type a sentence, Enter to add, Esc to close',
    featHint: 'X hides this answer. Esc closes.', roundsLabel: 'ROUNDS', timerLabel: 'TIMER', soundLabel: 'SOUND',
    on: 'ON', off: 'OFF', modeOnline: 'online', modeOffline: 'offline mode', engineMissing: 'engine.js did not load',
    contentMissing: 'content.js did not load', winnerSub: '{n} offers, best {ctc}', leftWeek: 'left in week {n}',
    /* live corridor (week and voting) */
    inOf: '{n} of {m} in', hereOf: '{n} of {m} here', openVote: 'open the vote',
    walkHint: 'Walk into a place on your phone. Your team’s majority decides.', leaveMark: 'L',
    /* Day 1 and Day 2, after Day Zero */
    dayWord: 'DAY', daysLabel: 'DAY 1-2', nextDay: 'Day {n}', dayGroupPlaced: 'Placed', dayGroupUnplaced: 'Still interviewing',
    afterDay: 'AFTER D{n}', offerFloat: '+{n} OFFER', offersFloat: '+{n} OFFERS', daySlotsLabel: 'Firms on campus today',
    dayReturnedLabel: 'came back', dayNoneLine: 'Nobody still sitting got through today.', noOffer: 'no offer',
    talkLabel: 'TALK', restartLabel: 'Restart', restartTitle: 'Restart the game?', restartBody: 'Everyone stays in the room and picks a team again.', restartYes: 'Restart', restartNo: 'Cancel', playAgain: 'Play again', endGame: 'End', againTitle: 'Play again?', againBody: 'Back to the lobby. Players stay joined and keep their teams; the teams in play are picked again at the start.', againBack: 'Back to the lobby', thanksTitle: 'Thanks for playing', newsKicker: 'Seen by the batch', endingsTitle: 'Every way this could have ended', soundUnlock: 'Press any key or click for sound', callPress: 'press {r}', callOrL: 'or L', callNone: 'not in this round', notInGame: 'not in this game', nobodyPlayed: 'Nobody played {team}.',
    quietWeekNote: 'A quiet week', quietDayNote: 'A quiet day', effCtc: '+{n} LPA', effHelpOne: '+{n} firm today', effHelpMany: '+{n} firms today'
  };
  function ui(k) { var u = C().ui || {}; var v = u[k]; return (v !== undefined && v !== null && v !== '') ? v : DEFAULT_UI[k]; }

  var DEFAULT_TEAMS = [
    { id: 'kingfisher', name: 'Kingfisher', color: '#2EA8FF', dark: '#0B3A5C', shape: 'circle' },
    { id: 'myna', name: 'Myna', color: '#FFB020', dark: '#5C3E06', shape: 'triangle' },
    { id: 'parakeet', name: 'Parakeet', color: '#3DDC84', dark: '#0E4A2B', shape: 'square' },
    { id: 'bulbul', name: 'Bulbul', color: '#FF4D5E', dark: '#5C1119', shape: 'diamond' }
  ];
  function teamList() { var t = C().teams; return Array.isArray(t) && t.length ? t : DEFAULT_TEAMS; }
  function T(id) {
    var list = teamList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    for (var j = 0; j < DEFAULT_TEAMS.length; j++) if (DEFAULT_TEAMS[j].id === id) return DEFAULT_TEAMS[j];
    return { id: id, name: String(id), color: '#ECEFF3', dark: '#1C2330', shape: 'circle' };
  }
  /* player types (Bartle): the picture is the content symbol (an emoji); the old card-suit glyph is kept only to read saved labels */
  function suitInfo(s) {
    var su = C().suits || {}, x = su[s] || {};
    var d = { diamond: ['\uD83C\uDFC6', 'Achievers', '\u2666'], spade: ['\uD83E\uDDED', 'Explorers', '\u2660'], heart: ['\uD83D\uDC65', 'Socialisers', '\u2665'], club: ['\u2694\uFE0F', 'Killers', '\u2663'] }[s] || ['', '', ''];
    return { symbol: x.symbol || d[0], label: x.label || d[1], blurb: x.blurb || '', glyph: x.suitGlyph || d[2] };
  }
  /* which type a label starts with, and how long that picture is: emoji are more than one code unit, so match by prefix.
     Accepts the emoji with or without its variation selector, and the old suit glyph from states saved before the change. */
  function symbolSuit(str) {
    str = String(str || '');
    for (var i = 0; i < SUITS.length; i++) {
      var inf = suitInfo(SUITS[i]), cands = [inf.symbol, String(inf.symbol || '').replace(/\uFE0F/g, ''), inf.glyph];
      for (var j = 0; j < cands.length; j++) {
        var c = cands[j];
        if (!c || str.indexOf(c) !== 0) continue;
        var len = c.length;
        if (str.charAt(len) === '\uFE0F') len++;
        return { suit: SUITS[i], len: len };
      }
    }
    return null;
  }

  /* ================================================================ glyphs */
  var BIRD = {
    kingfisher: '<circle cx="40" cy="22" r="10"/><path d="M47 17.4 63.5 23 47 27.2z"/><ellipse cx="31" cy="35" rx="15.5" ry="11" transform="rotate(-28 31 35)"/><path d="M19.5 40.5 7.5 53.5l4.2 2.2 12.8-10.5z"/>',
    myna: '<circle cx="39" cy="20" r="9.5"/><path d="M46.5 16.3 56.8 20.8 46.5 24.6z"/><ellipse cx="32" cy="36" rx="14" ry="14"/><path d="M21 44 13.5 58.5l6 1.2L26.5 47z"/><rect x="28.4" y="48" width="2.8" height="11" rx="1.2"/><rect x="34.4" y="48" width="2.8" height="11" rx="1.2"/>',
    parakeet: '<circle cx="40" cy="16.5" r="8"/><path d="M45.6 12.4c5.8-.8 8.6 3.6 6.6 9.2-1.3-2.2-3.4-3.1-6.6-2.7z"/><ellipse cx="34" cy="31" rx="9.5" ry="13.5" transform="rotate(24 34 31)"/><path d="M28.3 39.3 12.6 62.6l4.6 1.3 17-20.8z"/>',
    bulbul: '<circle cx="40" cy="23" r="8.5"/><path d="M34 19.2 40.8 3.4 46.6 19.6z"/><path d="M47 20.5 55.8 23.5 47 26.5z"/><ellipse cx="31" cy="36" rx="14.5" ry="11" transform="rotate(-20 31 36)"/><path d="M19 40 6 54.5l5.1 1.9 12.6-11z"/>'
  };
  function birdSvg(id) { return '<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">' + (BIRD[id] || BIRD.kingfisher) + '</svg>'; }
  /* the player-type picture where a card suit used to be; the container sets the size */
  function suitSvg(s) { return '<span class="sym" aria-hidden="true">' + esc(suitInfo(s).symbol) + '</span>'; }
  var ICON = {
    next: '<path d="M6 5l9 7-9 7z"/><path d="M18 5v14"/>',
    back: '<path d="M18 5l-9 7 9 7z"/><path d="M6 5v14"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    ovr: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="18" r="2"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .9-1 1.6v.5"/><path d="M12 17h.01"/>',
    eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  function icon(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[n] || '') + '</svg>'; }
  function shapeEl(id) { var t = T(id); return h('i', { class: 'shape ' + (t.shape || 'circle'), style: { color: t.color } }); }
  /* illustrations from DZContent.art; every <img> hides itself when the file is missing */
  function art(kind, key) { var a = C().art || {}; var v = key ? (a[kind] || {})[key] : a[kind]; return typeof v === 'string' && v ? v : null; }
  function artImg(src, cls, onfail) {
    if (!src) return null;
    var img = h('img', { class: cls || '', alt: '', src: src, draggable: 'false', decoding: 'async' });
    img.addEventListener('error', function () { img.style.display = 'none'; img.classList.add('failed'); if (onfail) safe(onfail); });
    return img;
  }
  /* team emblem: the face portrait (DZContent.art.faces) over the team's emoji; older content without
     faces or emoji keeps the illustrated bird over the vector bird */
  function teamEmoji(id) { var t = T(id); return t.emoji ? String(t.emoji) : ''; }
  function glyphEl(id, cls) {
    var face = art('faces', id), emo = teamEmoji(id);
    if (face || emo || !BIRD[id]) {
      var fw = h('div', { class: (cls || 'g') + ' emb face', style: { color: T(id).color } }, h('span', { class: 'emb-emoji', 'aria-hidden': 'true' }, emo || String(T(id).name || '?').charAt(0)));
      if (face) {
        var fi = h('img', { class: 'emb-img', alt: '', src: face, draggable: 'false', decoding: 'async' });
        fi.addEventListener('load', function () { fw.classList.add('has-img'); });
        fi.addEventListener('error', function () { fi.style.display = 'none'; fw.classList.remove('has-img'); });
        fw.appendChild(fi);
        if (fi.complete && fi.naturalWidth > 0) fw.classList.add('has-img');
      }
      return fw;
    }
    var wrap = h('div', { class: (cls || 'g') + ' emb', style: { color: T(id).color }, html: birdSvg(id) });
    var src = art('birds', id);
    if (src) {
      var img = h('img', { class: 'emb-img', alt: '', src: src, draggable: 'false', decoding: 'async' });
      img.addEventListener('load', function () { wrap.classList.add('has-img'); });
      img.addEventListener('error', function () { img.style.display = 'none'; wrap.classList.remove('has-img'); });
      wrap.appendChild(img);
      if (img.complete && img.naturalWidth > 0) wrap.classList.add('has-img');
    }
    return wrap;
  }
  /* fetch and decode ahead, and keep the image referenced so the decoded copy is still there when it shows */
  var PRE = {};
  function preload(src) {
    if (!src || PRE[src]) return;
    var i = new Image(); i.decoding = 'async'; i.src = src; PRE[src] = i;
    if (i.decode) i.decode().catch(function () {});
  }

  /* ================================================================ audio */
  var A = {
    inited: false, level: null,
    init: function () {
      if (!W.DZAudio) return;
      safe(function () { W.DZAudio.init(); });
      if (!this.inited) { this.inited = true; this.setMuted(S.settings.sound === false); if (this.level !== null) this.ambient(this.level, true); }
    },
    play: function (n, o) { if (S.settings.sound === false || !W.DZAudio) return; safe(function () { W.DZAudio.play(n, o || {}); }); },
    ambient: function (lv, force) {
      if (this.level === lv && !force) return;
      this.level = lv;
      if (!W.DZAudio || !W.DZAudio.ambient) return;
      safe(function () { W.DZAudio.ambient(lv); });
    },
    setMuted: function (m) { if (!W.DZAudio || !W.DZAudio.setMuted) return; safe(function () { W.DZAudio.setMuted(!!m); }); }
  };
  function sfx(n, o) { A.play(n, o); }

  /* ================================================================ state */
  function makeRoom() { var L = 'ABCDEFGHJKLMNPQRSTUVWXYZ', r = ''; for (var i = 0; i < 4; i++) r += L[Math.floor(Math.random() * L.length)]; return r; }
  function fresh(keep) {
    keep = keep || {};
    return {
      v: 1, room: keep.room || makeRoom(), phase: 'lobby', sub: 0,
      settings: Object.assign({ rounds: 3, timer: 20, sound: true, rm: false, days: true, talk: true }, keep.settings || {}),
      stage: 'weeks', dayN: 0,
      members: keep.members || {}, acc: keep.acc || {}, game: null, vote: null, lastRes: null, resolved: false,
      dz: null, rev: null, notes: [], hidden: [], featured: null, argueOpen: false, noteSeq: 0
    };
  }
  function load() { try { var s = JSON.parse(W.localStorage.getItem(STORE)); if (s && s.v === 1 && s.room && s.settings) return s; } catch (e) { /* no storage */ } return null; }
  function save() { try { W.localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ } }
  /* for changes that come in streams (corridor telemetry): one write per couple of seconds */
  var saveSoonT = null;
  function saveSoon() { if (!saveSoonT) saveSoonT = setTimeout(function () { saveSoonT = null; save(); }, 2000); }
  var S = load() || fresh();
  function RM() { return !!S.settings.rm; }
  function G() { return S.game; }

  /* ================================================================ stage */
  var stage = $('#stage'), shakeEl = $('#shake'), world = $('#world'), faceBoard = $('#face-board');
  var full = $('#full'), center = $('#center'), life = $('#life'), overlays = $('#overlays'), fxLayer = $('#fx');
  var SCALE = 1;
  function fitStage() {
    var vw = W.innerWidth, vh = W.innerHeight;
    SCALE = Math.min(vw / 1920, vh / 1080) || 1;
    var x = (vw - 1920 * SCALE) / 2, y = (vh - 1080 * SCALE) / 2;
    stage.style.transform = 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px) scale(' + SCALE.toFixed(5) + ')';
  }
  function stageRect(el) {
    var r = el.getBoundingClientRect(), s = stage.getBoundingClientRect();
    return { x: (r.left - s.left) / SCALE, y: (r.top - s.top) / SCALE, w: r.width / SCALE, h: r.height / SCALE };
  }
  function setFull(on) { full.classList.toggle('on', !!on); }
  /* week and voting with the live corridor: chat and board slide out and the centre takes the full width */
  function setWide(on) { faceBoard.classList.toggle('wide', !!on); }
  function setFlipped(on) {
    world.classList.remove('flipping');
    world.classList.toggle('flipped', !!on);
    stage.classList.toggle('life-on', !!on);
  }

  /* ================================================================ corridor talk ("Bol")
     A phone sends a canned line; the host checks it, finds the nearest other phone on the map (within
     DZContent.talk.range, map space), records it in the engine, shows it on the map and tells the phones. */
  var Talk = {
    at: {}, soundAt: 0,
    on: function (cid, d) {
      var g = G(), en = E();
      if (!g || !en || !cid || !d || S.settings.talk === false) return false;
      if (S.phase !== 'week' && S.phase !== 'voting') return false;
      var team = S.members[cid];
      if (!team || RING.indexOf(team) === -1 || !g.teams[team] || g.teams[team].optedOut) return false;
      if (d.round !== undefined && d.round !== null && Number(d.round) !== curRound()) return false;
      var line = typeof en.talkLine === 'function' ? safe(function () { return en.talkLine(d.line); }, null) : null;
      if (!line || !line.text) return false;
      /* the server allows one per 3 s and the phone waits 4 s; this only guards the projector */
      var t = nowMs();
      if (this.at[cid] && t - this.at[cid] < 2500) return false;
      this.at[cid] = t;
      Live.seen[cid] = t;
      var to = this.target(cid);
      if (typeof en.noteTalk === 'function') safe(function () { en.noteTalk(g, cid, line.id, to); });
      var seq = Math.max(t, (S.talkSeq || 0) + 1);
      S.talkSeq = seq;
      S.talk = (S.talk || []).concat([{ id: seq, by: cid, from: team, to: to, toTeam: to ? (S.members[to] || null) : null, line: line.id, round: curRound() }]).slice(-16);
      saveSoon();
      var ctl = Live.ctl;
      if (ctl) {
        if (typeof ctl.say === 'function') safe(function () { ctl.say(cid, line.text, { to: to }); });
        else if (typeof ctl.emote === 'function') safe(function () { ctl.emote(cid, '\uD83D\uDCAC'); });
      }
      if (t - this.soundAt >= 350) { this.soundAt = t; sfx('chat', { tone: 'warm', volume: 0.22 }); }
      broadcast();
      return true;
    },
    /* the nearest other phone with a map position this round, inside the talk range; null = said to the corridor.
       Every record carries the round it was sent in, so a phone that stood here last week is never a target. */
    target: function (cid) {
      var me = Live.pos[cid], c = C().talk || {}, cur = curRound();
      if (Live.roundIdx !== cur) return null;
      if (!me || me.round !== cur || !me.p || !isFinite(me.p.x) || !isFinite(me.p.y)) return null;
      var range = Number(c.range) > 0 ? Number(c.range) : 160, best = null, bd = Infinity, g = G();
      Object.keys(Live.pos).forEach(function (o) {
        if (o === cid) return;
        var r = Live.pos[o], tm = S.members[o];
        if (!tm || RING.indexOf(tm) === -1 || !g || !g.teams[tm] || g.teams[tm].optedOut) return;
        if (!r || r.round !== cur || !r.p || !isFinite(r.p.x) || !isFinite(r.p.y)) return;
        var dd = Math.sqrt((r.p.x - me.p.x) * (r.p.x - me.p.x) + (r.p.y - me.p.y) * (r.p.y - me.p.y));
        if (dd <= range && dd < bd) { bd = dd; best = o; }
      });
      return best;
    }
  };

  /* ================================================================ sound unlock badge (lobby) */
  var Unlock = {
    el: null, t: null,
    running: function () { var st = safe(function () { return W.DZAudio && W.DZAudio._stats ? W.DZAudio._stats().state : 'none'; }, 'none'); return st === 'running'; },
    show: function (parent) {
      clearInterval(this.t); this.t = null;
      if (!W.DZAudio || this.running()) return;
      var self = this;
      this.el = h('div', { class: 'snd-unlock' }, [h('i', { class: 'snd-ic', 'aria-hidden': 'true' }), ui('soundUnlock')]);
      parent.appendChild(this.el);
      this.t = setInterval(function () {
        if (!self.el || !self.el.isConnected) { clearInterval(self.t); self.t = null; return; }
        if (self.running()) { var el = self.el; self.el = null; clearInterval(self.t); self.t = null; el.classList.add('gone'); setTimeout(function () { el.remove(); }, 400); return; }
        self.el.classList.toggle('muted', S.settings.sound === false);
      }, 400);
      this.el.classList.toggle('muted', S.settings.sound === false);
    }
  };

  /* ================================================================ timers shared by sequences */
  var Seq = {
    ids: [],
    later: function (ms, fn) { var self = this; var id = setTimeout(function () { self.ids = self.ids.filter(function (x) { return x !== id; }); safe(fn); }, Math.max(0, ms)); this.ids.push(id); return id; },
    cancel: function () { this.ids.forEach(clearTimeout); this.ids = []; }
  };

  /* ================================================================ director: skippable beats */
  var walkKill = null; /* tears down a walk replay still on screen */
  var Director = {
    beats: [], i: -1, t: null, running: false, done: null, speed: 1,
    run: function (beats, done, o) {
      this.cancel();
      o = o || {};
      /* fixed beats (the walk replay) keep their length; the rest share whatever time is left */
      var fixedT = 0, flexT = 0;
      beats.forEach(function (b) { if (b.fixed) fixedT += b.dur || 0; else flexT += b.dur || 0; });
      var room = (o.maxTotal || 0) - fixedT;
      this.speed = (o.maxTotal && flexT > room && room > 0) ? Math.max(o.minSpeed || 0.55, room / flexT) : 1;
      if (RM()) this.speed *= 0.7;
      this.beats = beats; this.i = -1; this.done = done || null; this.running = true;
      this.step();
    },
    step: function () {
      var self = this;
      this.i++;
      if (this.i >= this.beats.length) { this.finish(); return; }
      var b = this.beats[this.i];
      if (b.play) safe(function () { b.play(); });
      this.t = setTimeout(function () {
        if (b.settle) safe(function () { b.settle(false); });
        self.step();
      }, Math.round((b.dur || 0) * (b.fixed ? 1 : this.speed)));
    },
    /* end the current beat early, for beats that know when they are done; stale calls do nothing */
    advance: function (b) {
      if (!this.running || this.beats[this.i] !== b) return;
      clearTimeout(this.t);
      if (b.settle) safe(function () { b.settle(false); });
      this.step();
    },
    finish: function () {
      this.running = false; this.beats = [];
      var d = this.done; this.done = null;
      if (d) safe(d);
    },
    skip: function () {
      if (!this.running) return false;
      clearTimeout(this.t);
      Seq.cancel(); FX.clear(); Banner.clearAll(); Slam.clearAll();
      for (var k = Math.max(0, this.i); k < this.beats.length; k++) {
        var b = this.beats[k];
        if (b.settle) safe(function () { b.settle(true); });
      }
      this.i = this.beats.length;
      this.finish();
      return true;
    },
    cancel: function () {
      clearTimeout(this.t); Seq.cancel();
      if (walkKill) walkKill();
      this.running = false; this.beats = []; this.done = null;
    }
  };

  /* ================================================================ fx */
  function qbez(a, c, b, t) { var u = 1 - t; return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }; }
  var FX = {
    clear: function () { fxLayer.innerHTML = ''; },
    add: function (el) { fxLayer.appendChild(el); return el; },
    burst: function (x, y, color, n, o) {
      if (RM()) return;
      o = o || {};
      for (var i = 0; i < n; i++) {
        var p = this.add(h('div', { class: 'pt', style: { background: i % 4 === 3 && o.white ? '#fff' : color } }));
        var ang = (o.angle !== undefined ? o.angle : 0) + (Math.random() - 0.5) * (o.spread !== undefined ? o.spread : Math.PI * 2);
        var dist = (o.dist || 110) * (0.45 + Math.random() * 0.8);
        var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist;
        var g = o.gravity || 0;
        var rot = (Math.random() - 0.5) * 600;
        var sz = (o.size || 1) * (0.55 + Math.random() * 0.8);
        var dur = (o.dur || 700) * (0.75 + Math.random() * 0.55);
        var an = p.animate([
          { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + sz + ') rotate(0deg)', opacity: 1 },
          { transform: 'translate(' + (x + dx * 0.8) + 'px,' + (y + dy * 0.8 + g * 0.25) + 'px) scale(' + sz + ') rotate(' + (rot * 0.6) + 'deg)', opacity: 1, offset: 0.55 },
          { transform: 'translate(' + (x + dx) + 'px,' + (y + dy + g) + 'px) scale(' + (sz * 0.35) + ') rotate(' + rot + 'deg)', opacity: 0 }
        ], { duration: dur, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' });
        an.onfinish = (function (el) { return function () { el.remove(); }; })(p);
      }
    },
    float: function (x, y, text, color, o) {
      o = o || {};
      var el = this.add(h('div', { class: 'floatnum', style: { color: color, fontSize: (o.size || 72) + 'px' } }, text));
      var w = el.offsetWidth;
      var x0 = x - w / 2;
      var an = el.animate([
        { transform: 'translate(' + x0 + 'px,' + (y + 10) + 'px) scale(.6)', opacity: 0 },
        { transform: 'translate(' + x0 + 'px,' + (y - 30) + 'px) scale(1.08)', opacity: 1, offset: 0.25 },
        { transform: 'translate(' + x0 + 'px,' + (y - 60) + 'px) scale(1)', opacity: 1, offset: 0.7 },
        { transform: 'translate(' + x0 + 'px,' + (y - 92) + 'px) scale(.96)', opacity: 0 }
      ], { duration: o.dur || 1100, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' });
      an.onfinish = function () { el.remove(); };
    },
    ring: function (p, color, o) {
      o = o || {};
      var el = this.add(h('div', { class: 'impact', style: { borderColor: color } }));
      var an = el.animate([
        { transform: 'translate(' + p.x + 'px,' + p.y + 'px) scale(.2)', opacity: 1 },
        { transform: 'translate(' + p.x + 'px,' + p.y + 'px) scale(' + (o.scale || 1.5) + ')', opacity: 0 }
      ], { duration: o.dur || 420, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' });
      an.onfinish = function () { el.remove(); };
    },
    shake: function (amp, dur) {
      if (RM()) return;
      amp = amp || 10; dur = dur || 420;
      var kf = [], steps = 12;
      for (var i = 0; i <= steps; i++) {
        var t = i / steps, d = Math.pow(1 - t, 2);
        kf.push({ transform: 'translate(' + (Math.sin(t * 41) * amp * d).toFixed(2) + 'px,' + (Math.cos(t * 31) * amp * 0.6 * d).toFixed(2) + 'px)' });
      }
      kf[steps] = { transform: 'translate(0px,0px)' };
      shakeEl.animate(kf, { duration: dur, easing: 'linear' });
    },
    strike: function (a, b, color, onImpact) {
      var c = { x: Math.min(a.x, b.x) - 360, y: (a.y + b.y) / 2 };
      var d = 'M' + a.x.toFixed(1) + ',' + a.y.toFixed(1) + ' Q' + c.x.toFixed(1) + ',' + c.y.toFixed(1) + ' ' + b.x.toFixed(1) + ',' + b.y.toFixed(1);
      var s = this.add(svgNode('<svg class="fx-svg" viewBox="0 0 1920 1080"><path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="10" stroke-linecap="round" opacity=".85"/><path d="' + d + '" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg>'));
      var dur = RM() ? 120 : 360;
      var ease = 'cubic-bezier(.55,0,.85,.35)';
      Array.prototype.forEach.call(s.querySelectorAll('path'), function (p) {
        var len = p.getTotalLength();
        p.style.strokeDasharray = len + ' ' + len;
        p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: dur, easing: ease, fill: 'forwards' });
      });
      var head = this.add(h('div', { class: 'glow', style: { width: '44px', height: '44px', margin: '-22px 0 0 -22px', background: 'radial-gradient(circle, #fff 0 22%, ' + color + ' 40%, transparent 70%)' } }));
      var kf = [];
      for (var i = 0; i <= 14; i++) { var t = i / 14, pt = qbez(a, c, b, t); kf.push({ transform: 'translate(' + pt.x.toFixed(1) + 'px,' + pt.y.toFixed(1) + 'px) scale(' + (0.7 + t * 0.9).toFixed(2) + ')' }); }
      head.animate(kf, { duration: dur, easing: ease, fill: 'forwards' });
      Seq.later(dur, function () {
        head.remove();
        var an = s.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' });
        an.onfinish = function () { s.remove(); };
        if (onImpact) onImpact();
      });
    },
    trail: function (a, b, color, onArrive) {
      var c = { x: Math.min(a.x, b.x) - 230, y: (a.y + b.y) / 2 };
      var n = RM() ? 3 : 12, dur = RM() ? 300 : 1000;
      for (var i = 0; i < n; i++) {
        var g = this.add(h('div', { class: 'glow', style: { background: 'radial-gradient(circle, rgba(255,255,255,.95) 0 18%, ' + color + ' 38%, transparent 70%)' } }));
        var kf = [], wob = (i % 2 ? 1 : -1) * (10 + (i * 7) % 18);
        for (var k = 0; k <= 12; k++) {
          var t = k / 12, pt = qbez(a, c, b, t);
          var off = Math.sin(t * Math.PI) * wob;
          kf.push({ transform: 'translate(' + (pt.x + off).toFixed(1) + 'px,' + (pt.y - off * 0.4).toFixed(1) + 'px) scale(' + (0.6 + Math.sin(t * Math.PI) * 0.7).toFixed(2) + ')', opacity: k === 0 || k === 12 ? 0 : 1 });
        }
        var an = g.animate(kf, { duration: dur, delay: i * 55, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'both' });
        an.onfinish = (function (el) { return function () { el.remove(); }; })(g);
      }
      Seq.later(dur * 0.8, function () { if (onArrive) onArrive(); });
    }
  };

  /* ================================================================ banners and slams */
  var Banner = {
    live: [],
    show: function (kind, title, text, o) {
      o = o || {};
      var el = h('div', { class: 'banner ' + kind, style: o.style || null }, [
        h('div', { class: 'banner-title' }, title),
        text ? h('div', { class: 'banner-text' }, text) : null
      ]);
      overlays.appendChild(el);
      this.live.push(el);
      fitOneLine(el.firstChild, 64);
      if (!RM()) {
        el.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 260, easing: 'cubic-bezier(.16,1,.3,1)' });
        el.firstChild.animate([{ transform: 'translateX(-90px) skewX(-8deg)', opacity: 0 }, { transform: 'translateX(0) skewX(0)', opacity: 1 }], { duration: 520, delay: 80, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' });
        if (el.children[1]) el.children[1].animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 260, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
      }
      return el;
    },
    hide: function (el, animate) {
      if (!el) return;
      this.live = this.live.filter(function (x) { return x !== el; });
      if (!el.isConnected) return;
      if (animate && !RM()) {
        var an = el.animate([{ transform: 'scaleY(1)', opacity: 1 }, { transform: 'scaleY(0)', opacity: 0 }], { duration: 240, easing: 'cubic-bezier(.7,0,.84,0)', fill: 'forwards' });
        an.onfinish = function () { el.remove(); };
      } else el.remove();
    },
    clearAll: function () { this.live.forEach(function (el) { el.remove(); }); this.live = []; Array.prototype.forEach.call(D.querySelectorAll('.goldwash,.redwash'), function (x) { x.remove(); }); }
  };

  var Slam = {
    live: [],
    show: function (el) { overlays.appendChild(el); this.live.push(el); return el; },
    remove: function (el, animate) {
      if (!el) return;
      this.live = this.live.filter(function (x) { return x !== el; });
      if (!el.isConnected) return;
      if (animate && !RM()) { var an = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-out', fill: 'forwards' }); an.onfinish = function () { el.remove(); }; }
      else el.remove();
    },
    clearAll: function () { this.live.forEach(function (el) { el.remove(); }); this.live = []; }
  };

  var Toast = {
    el: null, t: null,
    show: function (text) {
      if (this.el) this.el.remove();
      clearTimeout(this.t);
      var el = this.el = h('div', { class: 'toast' }, text);
      stage.appendChild(el);
      el.animate([{ opacity: 0, transform: 'translate(-50%, 10px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 180, easing: 'cubic-bezier(.16,1,.3,1)' });
      var self = this;
      this.t = setTimeout(function () { var an = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }); an.onfinish = function () { el.remove(); if (self.el === el) self.el = null; }; }, 1500);
    }
  };

  /* ================================================================ network */
  var NET = { conn: null, status: 'offline', info: null, http: /^https?:$/.test(location.protocol), reachable: false, online: {}, qrUrl: null, infoT: null, lastSend: 0, sendT: null };

  function pollInfo() {
    clearTimeout(NET.infoT);
    if (!NET.http) { NET.reachable = false; setNetStatus('offline'); return; }
    var done = false;
    var to = setTimeout(function () { if (!done) { done = true; infoFail(); } }, 3500);
    fetch('/api/info', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('info ' + r.status); return r.json(); }).then(function (info) {
      if (done) return; done = true; clearTimeout(to);
      NET.info = info || {};
      var was = NET.reachable;
      NET.reachable = true;
      if (!NET.conn) connectNet();
      if (!was) renderOverride();
      updateQR();
      NET.infoT = setTimeout(pollInfo, NET.info.publicUrl ? 15000 : (NET.info.tunnel === 'starting' || !NET.info.tunnel ? 2000 : 8000));
    }).catch(function () { if (done) return; done = true; clearTimeout(to); infoFail(); });
  }
  function infoFail() {
    var was = NET.reachable;
    if (!NET.conn) { NET.reachable = false; setNetStatus('offline'); }
    if (was !== NET.reachable) renderOverride();
    updateQR();
    NET.infoT = setTimeout(pollInfo, 4000);
  }
  function connectNet() {
    if (NET.conn) return;
    if (!W.DZNet || !W.DZNet.connect) { setNetStatus('offline'); setTimeout(connectNet, 2000); return; }
    NET.conn = safe(function () {
      var o = { room: S.room, cid: 'HOST', role: 'host', onMessage: onNetRaw, onStatus: setNetStatus };
      if (S.netCursor && S.netCursor.epoch) o.resume = S.netCursor;
      return W.DZNet.connect(o);
    }, null);
    if (NET.conn) { setNetStatus('connecting'); broadcast(true); }
  }
  /* remember the transport cursor so a reload never replays old joins, votes or sentences */
  var cursorT = null;
  function onNetRaw(msg) {
    onNet(msg);
    if (NET.conn && NET.conn.cursor) {
      S.netCursor = safe(function () { return NET.conn.cursor(); }, null);
      if (!cursorT) cursorT = setTimeout(function () { cursorT = null; save(); }, 600);
    }
  }
  /* game log for the written note: fire and forget, never on file:// */
  function postLog(kind, data) {
    if (!NET.http) return;
    safe(function () {
      fetch('/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room: S.room, kind: kind, data: data }) }).catch(function () { /* optional endpoint */ });
    });
  }
  function setNetStatus(st) {
    NET.status = st || 'offline';
    if (NET.status === 'online') NET.reachable = true;
    var el = $('#netstat');
    if (el) el.className = 'mono ' + NET.status;
    updatePlayers();
    var lt = $('.lobby-net');
    if (lt) { lt.className = 'lobby-net ' + NET.status; }
  }
  function serverNow() { return NET.conn && NET.conn.serverNow ? safe(function () { return NET.conn.serverNow(); }, nowMs()) : nowMs(); }

  function onNet(msg) {
    if (!msg || !msg.type) return;
    var from = msg.from || (msg.data && msg.data.cid);
    var d = msg.data || {};
    if (from && from !== 'HOST' && from !== 'server') Live.seen[from] = nowMs();
    switch (msg.type) {
      case 'presence': if (d.cid) { NET.online[d.cid] = !!d.online; if (!d.online) Live.remove(d.cid); updatePlayers(); } break;
      case 'pos': Live.onPos(from, d); break;
      case 'emote': Live.onEmote(from, d); break;
      case 'talk': Talk.on(from, d); break;
      case 'hello': broadcast(); break;
      case 'join': noteAcc(from, d.acc); onJoin(from, d.teamId); break;
      case 'vote': onVote(from, d); break;
      case 'whisper': onWhisper(from, d); break;
      case 'sentence': onSentence(from, d.text); break;
      default: break;
    }
  }
  /* teams for a new game: each team with a player, in ring order, padded to two with the first empty
     teams; nobody joined at all (offline mode) keeps all four */
  function pickTeams() {
    var c = teamCounts();
    var withP = ALL.filter(function (id) { return c[id] > 0; });
    if (!withP.length) return ALL.slice();
    for (var i = 0; i < ALL.length && withP.length < 2; i++) if (withP.indexOf(ALL[i]) === -1) withP.push(ALL[i]);
    return ALL.filter(function (id) { return withP.indexOf(id) !== -1; });
  }
  function setRing(ids, force) {
    var next = (ids || []).filter(function (id) { return ALL.indexOf(id) !== -1; });
    if (!next.length) next = ALL.slice();
    var same = next.length === RING.length && next.every(function (id, i) { return RING[i] === id; });
    RING = next;
    stage.setAttribute('data-teams', String(RING.length));
    stage.style.setProperty('--nteams', String(RING.length));
    if (!same || force) Board.build();
  }
  function nobodyPlayed(id) {
    var c = teamCounts(), total = 0;
    Object.keys(c).forEach(function (k) { total += c[k]; });
    return total > 0 && !c[id];
  }
  /* accessories (DZContent.accessories ids): the latest pick per phone, from join and every position */
  function accOk(a) {
    if (typeof a !== 'string' || !a || a.length > 24 || !/^[a-z0-9_-]+$/.test(a)) return false;
    var list = C().accessories;
    return !Array.isArray(list) || !list.length || list.some(function (x) { return x && x.id === a; });
  }
  function noteAcc(cid, a) {
    if (!cid || !accOk(a)) return false;
    if (!S.acc) S.acc = {};
    if (S.acc[cid] === a) return false;
    S.acc[cid] = a;
    return true;
  }
  function ack(cid, what, ok, reason) { if (NET.conn && cid) safe(function () { NET.conn.send(cid, 'ack', reason ? { what: what, ok: !!ok, reason: reason } : { what: what, ok: !!ok }); }); }
  /* a vote locks this long after its last change (DZContent.rules.voteLockMs); 0 = no lock */
  function voteLockMs() { var r = C().rules || {}, v = Number(r.voteLockMs); return isFinite(v) && v > 0 ? v : 0; }

  function onJoin(cid, teamId) {
    if (!cid || ALL.indexOf(teamId) === -1) return;
    /* once a game exists only its teams take players; the phone shows its picker again, filtered */
    if (G() && RING.indexOf(teamId) === -1) { ack(cid, 'join', false); broadcast(); return; }
    var cur = S.members[cid];
    if (cur === teamId) { ack(cid, 'join', true); broadcast(); return; }
    if (S.phase !== 'lobby' && cur) { ack(cid, 'join', false); broadcast(); return; }
    S.members[cid] = teamId;
    save();
    sfx('join');
    updatePlayers();
    Lobby.counts(teamId);
    Board.members();
    ack(cid, 'join', true);
    broadcast();
  }
  function onVote(cid, d) {
    var g = G();
    if (!g || S.phase !== 'voting' || !cid) return;
    if (d.round !== undefined && d.round !== null && Number(d.round) !== curRound()) { ack(cid, 'vote', false); return; }
    var teamId = S.members[cid];
    if (!teamId || !g.teams[teamId] || g.teams[teamId].optedOut) { ack(cid, 'vote', false); return; }
    var since = S.vote && S.vote.openedAt ? Math.max(0, nowMs() - S.vote.openedAt) : 0;
    var lim = Math.max(S.vote && S.vote.duration || 0, since);
    var pt = Number(d.t);
    var tMs = d.t !== null && d.t !== undefined && d.t !== '' && isFinite(pt) && pt >= 0 && pt <= lim ? Math.round(pt) : since;
    /* each change restarts the lock; once it has run out the vote stands for this round (presenter overrides still work) */
    var lockMs = voteLockMs(), prevV = g.votes && g.votes[cid];
    if (!S.voteChg || S.voteChg.round !== curRound()) S.voteChg = { round: curRound(), at: {} };
    var lastChg = S.voteChg.at[cid];
    /* a phone that walked back out of its place before the lock takes the vote back */
    if (d.optionId === null || d.optionId === undefined || d.optionId === '') {
      if (!prevV) { ack(cid, 'vote', true); return; }
      if (lockMs && typeof lastChg === 'number' && nowMs() - lastChg >= lockMs) { ack(cid, 'vote', false, 'locked'); return; }
      safe(function () { E().clearVote(g, cid); });
      delete S.voteChg.at[cid];
      save();
      Board.votes(true, teamId);
      ack(cid, 'vote', true);
      broadcast();
      return;
    }
    if (lockMs && prevV && typeof lastChg === 'number' && nowMs() - lastChg >= lockMs) {
      if (prevV.optionId === d.optionId) ack(cid, 'vote', true);
      else ack(cid, 'vote', false, 'locked');
      return;
    }
    var ok = safe(function () { return E().castVote(g, cid, teamId, d.optionId, tMs); }, false);
    if (ok === false) { ack(cid, 'vote', false); return; }
    if (!prevV || prevV.optionId !== d.optionId) S.voteChg.at[cid] = nowMs();
    save();
    Board.votes(true, teamId);
    ack(cid, 'vote', true);
    broadcast();
  }
  function onWhisper(cid, d) {
    var g = G();
    if (!g || !cid) return;
    if (['week', 'voting', 'resolving'].indexOf(S.phase) === -1) return;
    var teamId = S.members[cid];
    if (!teamId || !g.teams[teamId] || !g.teams[teamId].optedOut) return;
    var line = safe(function () { return E().addWhisper(g, teamId, d.whisperId); }, null);
    if (!line) { ack(cid, 'whisper', false); return; }
    save();
    Chat.add(line, true);
    sfx('notify');
    ack(cid, 'whisper', true);
    broadcast();
  }
  var sentenceAt = {};
  function blockedText(text) {
    var list = (C().blocklist || []).map(function (w) { return String(w).toLowerCase(); }).filter(Boolean);
    if (!list.length) return false;
    var words = text.toLowerCase().split(/[^a-z0-9ऀ-ॿ]+/);
    for (var i = 0; i < words.length; i++) if (words[i] && list.indexOf(words[i]) !== -1) return true;
    return false;
  }
  function onSentence(cid, text) {
    if (!S.argueOpen) return;
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!text || blockedText(text)) { ack(cid, 'sentence', false); return; }
    var t = nowMs();
    if (cid && cid !== 'HOST' && sentenceAt[cid] && t - sentenceAt[cid] < 2500) { ack(cid, 'sentence', false); return; }
    sentenceAt[cid] = t;
    Argue.addNote({ text: text, cid: cid || 'HOST', team: S.members[cid] || null });
    ack(cid, 'sentence', true);
  }

  function playersCount() { return Object.keys(S.members).length; }
  function teamCounts() { var c = {}; ALL.forEach(function (id) { c[id] = 0; }); Object.keys(S.members).forEach(function (cid) { var t = S.members[cid]; if (c[t] !== undefined) c[t]++; }); return c; }
  function updatePlayers() {
    var n = playersCount();
    var pl = $('#players'), lab = $('#players-label');
    if (pl && lab) {
      if (!NET.reachable && NET.status !== 'online') { pl.textContent = ''; lab.textContent = n ? n + ' ' + (n === 1 ? ui('playersOne') : ui('playersMany')) + ', ' + ui('offline') : ui('offline'); }
      else { pl.textContent = String(n); lab.textContent = n === 1 ? ui('playersOne') : ui('playersMany'); }
    }
    var lp = $('.lobby-players');
    if (lp) lp.textContent = n + ' ' + (n === 1 ? ui('playersOne') : ui('playersMany'));
    var cs = $('#chat-sub');
    if (cs && !Chat.typingOn) cs.textContent = chatSubText();
  }

  /* ---- state broadcast to phones (throttled to 4 per second, immediate on phase change) */
  function phoneState() {
    var g = G();
    var en = E();
    var counts = teamCounts();
    var st = {
      phase: S.phase, sub: S.sub, room: S.room, rounds: g ? g.rounds : S.settings.rounds, roundIndex: g ? curRound() : 0, stage: S.stage || 'weeks',
      teams: ALL.map(function (id) { var t = T(id); var gt = g && g.teams[id]; return { id: id, name: t.name, color: t.color, members: counts[id], optedOut: !!(gt && gt.optedOut), shortlists: gt ? gt.shortlists : 0 }; }),
      members: S.members, scenario: null, voteEndsAt: null, paused: false, votes: {}, lastResult: null, outsider: null,
      teamsInPlay: g ? (g.teamIds || RING).slice() : undefined,
      talk: g ? (S.talk || []).slice(-16) : [], talkOn: S.settings.talk !== false, ended: !!S.ended,
      news: g ? (g.news || []).filter(function (e) { return S.phase !== 'resolving' || e.id <= (S.newsSeen || 0); }).slice(-3).map(function (e) {
        return { id: e.id, team: e.team, text: e.text, week: e.week === undefined ? null : e.week, day: e.day === undefined ? null : e.day, round: typeof e.day === 'number' && e.day > 0 ? (g.rounds || 0) + e.day : null };
      }) : [],
      whispers: [], dayZero: null, personal: null, argueOpen: !!S.argueOpen
    };
    if (!g || !en) return st;
    st.mood = safe(function () { return en.trustBand ? en.trustBand(g.trust) : trustBand(); }, trustBand());
    if ((S.phase === 'week' || S.phase === 'voting') && inDays()) {
      var dsc = safe(function () { return en.dayScenario(g); }, null);
      if (dsc) st.scenario = Object.assign({}, dsc, { hook: dsc.hook || null, art: dsc.art || null, statusByTeam: dsc.statusByTeam || {}, optionsByTeam: dsc.optionsByTeam || {}, options: dsc.options || [], leave: null });
    } else if (S.phase === 'week' || S.phase === 'voting') {
      var sc = safe(function () { return en.currentScenario(g); }, null);
      if (sc) {
        var by = {};
        RING.forEach(function (id) { by[id] = safe(function () { return en.phoneSetupFor(g, id); }, sc.setup); });
        var fr = {};
        RING.forEach(function (id) {
          if (!g.teams[id] || g.teams[id].optedOut) return;
          fr[id] = safe(function () { var f = en.friendOf ? en.friendOf(g, id) : null; return f ? (en.teamName ? en.teamName(f) : T(f).name) : null; }, null);
        });
        st.scenario = { id: sc.id, week: sc.week, title: sc.title, clock: sc.clock, hook: sc.hook || null, daysLeft: sc.daysLeft, setup: sc.setup, phoneSetupByTeam: by, friendByTeam: fr, options: sc.options, leave: sc.leaveOption, art: sc.art || null };
      }
    }
    if (S.phase === 'voting' && S.vote) {
      st.paused = !!S.vote.paused;
      st.voteEndsAt = S.vote.paused ? null : Math.round(serverNow() + Timer.remaining());
      Object.keys(g.votes || {}).forEach(function (cid) { st.votes[cid] = g.votes[cid].optionId; });
    }
    if (S.lastRes && ['resolving', 'week', 'voting'].indexOf(S.phase) !== -1) {
      var dec = (S.lastRes.events || []).filter(function (e) { return e.type === 'decisions'; })[0];
      var deltas = {};
      RING.forEach(function (id) { if (g.teams[id]) deltas[id] = (S.lastRes.after ? S.lastRes.after[id] : g.teams[id].shortlists) - (S.lastRes.before[id] || 0); });
      var offers = {};
      (S.lastRes.events || []).forEach(function (e) { if (e.type === 'dayoffer' && e.team) offers[e.team] = { n: e.n || 0, ctc: e.ctc || null, firms: (e.firms || []).slice(), placed: !!e.placed }; });
      st.lastResult = { week: S.lastRes.week, day: S.lastRes.day || 0, stage: S.lastRes.isDay ? 'day' : 'weeks', decisions: dec ? dec.decisions : {}, deltas: deltas, offers: offers };
    }
    st.outsider = safe(function () { return en.outsiderView ? en.outsiderView(g) : null; }, null);
    st.whispers = safe(function () { return en.whisperOptions(); }, []);
    if (S.dz && ['dayzero', 'flip', 'argue', 'credits'].indexOf(S.phase) !== -1) st.dayZero = { offers: S.dz.offers, ctc: S.dz.ctc, winner: S.dz.winner };
    if (['flip', 'argue', 'credits'].indexOf(S.phase) !== -1) {
      var p = safe(function () { return en.personal(g); }, null);
      if (p) { st.personal = {}; Object.keys(p).forEach(function (cid) { var x = p[cid]; st.personal[cid] = { primarySuit: x.primarySuit, bartleLabel: x.bartleLabel, blurb: x.blurb, suits: x.suits, traits: x.traits, traitOrder: x.traitOrder, why: x.why, said: x.said || null, heard: x.heard || 0, followed: x.followed, weeks: x.weeks }; }); }
    }
    return st;
  }
  function broadcast(immediate) {
    if (!NET.conn) return;
    var t = nowMs();
    function send() {
      NET.lastSend = nowMs(); NET.sendT = null;
      var st = safe(phoneState, null);
      if (st) safe(function () { var p = NET.conn.send('phones', 'state', st); if (p && p.catch) p.catch(function () { /* net.js retries */ }); });
    }
    if (immediate) { clearTimeout(NET.sendT); send(); return; }
    if (NET.sendT) return;
    var wait = Math.max(0, 250 - (t - NET.lastSend));
    if (wait === 0) send(); else NET.sendT = setTimeout(send, wait);
  }

  /* ================================================================ chrome: top bar, ticker, mood */
  function roundsTotal() { return G() ? G().rounds : S.settings.rounds; }
  function chrome(idx, label, animateDays) {
    var R = roundsTotal();
    var wt = $('#weektrack');
    wt.innerHTML = '';
    var extra = (G() && daysOn()) || inDays() ? 2 : 0;
    wt.style.setProperty('--wk', Math.min(84, Math.floor(528 / (R + extra + 1))) + 'px');
    for (var j = 0; j <= R + extra; j++) {
      var li = h('li', { class: (j >= R ? 'd0 ' : '') + (j < idx ? 'past' : (j === idx ? 'now' : '')) }, j === R ? 'D0' : (j > R ? 'D' + (j - R) : 'W' + (R - j)));
      wt.appendChild(li);
    }
    var cd = $('#countdown');
    if (idx > R) { cancelAnimationFrame(cdRaf); cdShown = 0; cd.textContent = ui('dayWord') + ' ' + (idx - R); }
    else if (idx >= R) { cancelAnimationFrame(cdRaf); cdShown = 0; cd.textContent = ui('dayZeroNow'); }
    else if (!animateDays) setCountdown((R - idx) * 7);
    $('#roomcode').textContent = ui('roomLabel') + ' ' + S.room;
    $('#board-week').textContent = label || '';
    updatePlayers();
  }
  var cdShown = null, cdRaf = null;
  function setCountdown(n, animate) {
    var cd = $('#countdown');
    var parts = String(ui('daysLeft')).split('{n}');
    function paint(v) { cd.innerHTML = esc(parts[0] || '') + '<b>' + v + '</b>' + esc(parts[1] || ''); }
    cancelAnimationFrame(cdRaf);
    if (!animate || cdShown === null || cdShown === n || RM()) { cdShown = n; paint(n); return; }
    var from = cdShown, t0 = performance.now(), dur = 700;
    (function tick() {
      var t = clamp((performance.now() - t0) / dur, 0, 1);
      var e = 1 - Math.pow(1 - t, 3);
      paint(Math.round(from + (n - from) * e));
      if (t < 1) cdRaf = requestAnimationFrame(tick); else cdShown = n;
    })();
  }
  function trustBand() { var tr = G() ? G().trust : 6; return tr >= 7 ? 'high' : (tr <= 3 ? 'low' : 'mid'); }
  var Ticker = {
    band: null,
    update: function (force) {
      var band = trustBand();
      faceBoard.setAttribute('data-mood', band);
      $('#tk-label').textContent = ui('tickerLabel');
      if (band === this.band && !force) return;
      this.band = band;
      var items = ((C().ticker || {})[band] || []).slice();
      if (!items.length) items = [' '];
      var strip = $('#tkstrip');
      var self = this;
      function build() {
        strip.innerHTML = '';
        for (var k = 0; k < 2; k++) items.forEach(function (t) { strip.appendChild(h('span', null, t)); });
        var w = strip.scrollWidth / 2;
        strip.style.setProperty('--tk-dur', Math.max(20, w / 80).toFixed(1) + 's');
        strip.style.animation = 'none'; void strip.offsetWidth; strip.style.animation = '';
        strip.style.opacity = '1';
      }
      if (strip.children.length && !RM()) { strip.style.opacity = '0'; setTimeout(function () { if (self.band === band) build(); }, 620); }
      else build();
    }
  };

  /* ================================================================ scoreboard */
  var Board = {
    rows: {}, shown: {}, out: {}, order: RING.slice(), ROW_H: 218, rafs: {},
    build: function () {
      var wrap = $('#rows');
      wrap.innerHTML = '';
      var self = this;
      Object.keys(this.rafs).forEach(function (id) { self.stopCount(id); });
      this.rows = {}; this.shown = {}; this.out = {}; this.order = RING.slice();
      $('#board-label').textContent = ui('boardLabel');
      RING.forEach(function (id) {
        var t = T(id);
        var num = h('div', { class: 'row-num num', style: { color: t.color } }, '0');
        var outTag = h('div', { class: 'row-outtag glitch', 'data-text': 'OUT' }, 'OUT');
        var barI = h('i');
        var bar = h('div', { class: 'row-bar', style: { color: t.color } }, barI);
        var voted = h('span', { class: 'row-voted' });
        var players = h('span', { class: 'row-players' });
        var set = h('span', { class: 'row-set hidden', style: { color: t.color } }, ui('setBadge'));
        var rank = h('span', { class: 'row-rank' });
        var flash = h('div', { class: 'row-flash' });
        var inner = h('div', { class: 'row-in' }, [
          h('div', { class: 'row-top' }, [shapeEl(id), h('span', { class: 'row-name' }, t.name), rank]),
          h('div', { class: 'row-mid' }, [glyphEl(id, 'row-glyph'), num, outTag]),
          h('div', { class: 'row-bot' }, [players, bar, voted, set]),
          flash
        ]);
        var el = h('div', { class: 'row', 'data-team': id }, inner);
        wrap.appendChild(el);
        self.rows[id] = { el: el, inner: inner, num: num, outTag: outTag, bar: barI, voted: voted, players: players, set: set, rank: rank, flash: flash };
        self.shown[id] = 0; self.out[id] = false;
      });
      this.layout();
      this.members();
    },
    stopCount: function (id) { if (this.rafs[id]) { cancelAnimationFrame(this.rafs[id]); this.rafs[id] = null; } },
    setNum: function (id, v) { this.stopCount(id); this.shown[id] = v; this.rows[id].num.textContent = String(v); this.ranks(); },
    countTo: function (id, to, dur) {
      var self = this, r = this.rows[id];
      this.stopCount(id);
      var from = this.shown[id] || 0;
      this.shown[id] = to;
      this.ranks();
      if (RM() || from === to) { r.num.textContent = String(to); return; }
      var t0 = performance.now();
      (function tick() {
        var t = clamp((performance.now() - t0) / dur, 0, 1);
        var e = 1 - Math.pow(1 - t, 3);
        r.num.textContent = String(Math.round(from + (to - from) * e));
        if (t < 1) self.rafs[id] = requestAnimationFrame(tick); else self.rafs[id] = null;
      })();
    },
    pop: function (id, amt) {
      if (RM()) return;
      this.rows[id].num.animate([{ transform: 'scale(1)' }, { transform: 'scale(' + (amt || 1.22) + ')', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    },
    dip: function (id) {
      var r = this.rows[id];
      if (!RM()) r.num.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(14px)', offset: 0.3 }, { transform: 'translateY(0)' }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' });
      r.flash.animate([{ opacity: 0.0, background: 'rgba(170,179,191,.0)' }, { opacity: 1, background: 'rgba(170,179,191,.14)', offset: 0.2 }, { opacity: 0, background: 'rgba(170,179,191,.0)' }], { duration: 600 });
    },
    impact: function (id) {
      var r = this.rows[id];
      r.flash.animate([
        { opacity: 1, background: 'rgba(255,255,255,.5)' },
        { opacity: 1, background: 'rgba(255,60,70,.42)', offset: 0.16 },
        { opacity: 0, background: 'rgba(255,60,70,0)' }
      ], { duration: 640, easing: 'cubic-bezier(.16,1,.3,1)' });
      if (!RM()) r.inner.animate([
        { transform: 'translateX(0)' }, { transform: 'translateX(-18px)', offset: 0.12 }, { transform: 'translateX(14px)', offset: 0.3 },
        { transform: 'translateX(-9px)', offset: 0.5 }, { transform: 'translateX(5px)', offset: 0.7 }, { transform: 'translateX(0)' }
      ], { duration: 480, easing: 'ease-out' });
    },
    glow: function (id, color) {
      var r = this.rows[id];
      r.flash.animate([{ opacity: 0, background: color }, { opacity: 0.55, background: color, offset: 0.35 }, { opacity: 0, background: color }], { duration: 900, easing: 'ease-out' });
    },
    layout: function () {
      var self = this;
      var y0 = Math.max(0, 4 - this.order.length) * this.ROW_H / 2;
      this.order.forEach(function (id, i) { if (self.rows[id]) self.rows[id].el.style.transform = 'translateY(' + (y0 + i * self.ROW_H) + 'px)'; });
      this.ranks();
    },
    ranks: function () {
      var self = this;
      var act = RING.filter(function (id) { return !self.out[id]; }).sort(function (a, b) { return (self.shown[b] || 0) - (self.shown[a] || 0); });
      var rank = 0, prev = null;
      RING.forEach(function (id) { self.rows[id].el.classList.remove('lead'); self.rows[id].rank.textContent = ''; });
      act.forEach(function (id, i) {
        if (prev === null || self.shown[id] !== prev) rank = i + 1;
        prev = self.shown[id];
        self.rows[id].rank.textContent = String(rank);
        if (rank === 1 && self.shown[id] > 0) self.rows[id].el.classList.add('lead');
      });
    },
    setOrder: function (order) {
      var self = this;
      var o = (order || []).filter(function (id) { return RING.indexOf(id) !== -1; });
      RING.forEach(function (id) { if (o.indexOf(id) === -1) o.push(id); });
      this.order = o;
      RING.forEach(function (id) { self.rows[id].el.style.transition = RM() ? 'none' : ''; });
      this.layout();
    },
    setOut: function (id, on, hard) {
      this.out[id] = !!on;
      var r = this.rows[id];
      r.el.classList.toggle('out', !!on);
      r.outTag.classList.toggle('hard', !!hard);
      if (hard) Seq.later(1600, function () { r.outTag.classList.remove('hard'); });
      this.ranks();
    },
    snap: function (vals, outs, order) {
      var self = this;
      RING.forEach(function (id) {
        self.stopCount(id);
        self.shown[id] = vals && vals[id] !== undefined ? vals[id] : 0;
        self.rows[id].num.textContent = String(self.shown[id]);
        self.out[id] = !!(outs && outs[id]);
        self.rows[id].el.classList.toggle('out', self.out[id]);
        self.rows[id].outTag.classList.remove('hard');
      });
      this.order = (order && order.length) ? order.slice() : RING.slice();
      RING.forEach(function (id) { if (self.order.indexOf(id) === -1) self.order.push(id); });
      RING.forEach(function (id) { self.rows[id].el.style.transition = 'none'; });
      this.layout();
      void $('#rows').offsetWidth;
      RING.forEach(function (id) { self.rows[id].el.style.transition = ''; });
    },
    syncFromGame: function (g) {
      if (!g || !E()) { this.snap(null, null, RING); return; }
      var st = safe(function () { return E().standings(g); }, []);
      var vals = {}, outs = {};
      RING.forEach(function (id) { if (g.teams[id]) { vals[id] = g.teams[id].shortlists; outs[id] = g.teams[id].optedOut; } });
      this.snap(vals, outs, st.map(function (s) { return s.teamId; }));
    },
    members: function () {
      var c = teamCounts(), self = this;
      RING.forEach(function (id) { var n = c[id]; self.rows[id].players.textContent = n + ' ' + (n === 1 ? ui('playersOne') : ui('playersMany')); });
      if (S.phase === 'voting') this.votes(false); else Side.update();
    },
    setVoting: function (on) { var self = this; RING.forEach(function (id) { self.rows[id].el.classList.toggle('voting', !!on); }); if (on) this.votes(false); },
    votes: function (pulseTeam, teamId) {
      var g = G(); if (!g || !E()) return;
      var tal = safe(function () { return E().tally(g); }, {});
      var c = teamCounts(), self = this;
      RING.forEach(function (id) {
        var r = self.rows[id];
        var n = tal[id] ? tal[id].total : 0, m = Math.max(c[id], n);
        r.voted.textContent = m > 0 ? fill(ui('votedOf'), { n: n, m: m }) : '';
        r.bar.style.width = (m > 0 ? (100 * n / m) : 0) + '%';
        r.bar.parentNode.style.visibility = m > 0 ? '' : 'hidden';
        var ov = g.overrides && g.overrides[id];
        r.set.classList.toggle('hidden', !ov);
      });
      if (pulseTeam && teamId && self.rows[teamId] && !RM()) self.rows[teamId].bar.parentNode.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(2.2)' }, { transform: 'scaleY(1)' }], { duration: 300, easing: 'ease-out' });
      Side.update();
    }
  };
  function rowPoint(id, where) {
    var r = stageRect(Board.rows[id].el);
    if (where === 'num') return { x: r.x + r.w - 100, y: r.y + r.h * 0.5 };
    return { x: r.x + 26, y: r.y + r.h * 0.5 };
  }

  /* ================================================================ chat */
  function senderTeam(name) { return RING[hash(name) % RING.length]; }
  function teamNameRe() {
    var names = [];
    teamList().forEach(function (t) { [t.name, String(t.name || '').replace(/^Team\s+/i, '')].forEach(function (n) { if (n && names.indexOf(n) === -1) names.push(n); }); });
    names.sort(function (a, b) { return b.length - a.length; });
    names = names.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    return names.length ? new RegExp('\\b(' + names.join('|') + ')\\b', 'g') : null;
  }
  function highlightTeams(text) {
    var safeText = esc(text);
    var re = teamNameRe();
    if (!re) return safeText;
    return safeText.replace(re, function (m) { var t = teamList().filter(function (x) { return x.name === m || String(x.name || '').replace(/^Team\s+/i, '') === m; })[0]; return '<b style="color:' + (t ? t.color : 'inherit') + '">' + m + '</b>'; });
  }
  function chatSubText() {
    var n = playersCount();
    if (n > 0) return fill(ui('membersLabel'), { n: n });
    var s = ((C().chat || {}).senders || []).slice(0, 6);
    return s.length ? s.join(', ') + ', …' : '';
  }
  function weekChip(week) {
    if (!week) return ui('dayZeroNow');
    var g = G(), clock = '';
    if (g && g.scenarioIds) {
      var sid = g.scenarioIds[g.rounds - week];
      var r = ((C().rounds) || []).filter(function (x) { return x.id === sid; })[0];
      if (r && r.clock) clock = r.clock;
    }
    var day = String(clock).split(',')[0].trim();
    return ui('weekWord') + ' ' + week + (day ? ' · ' + day : '');
  }
  var Chat = {
    list: $('#chatlist'), typingEl: $('#chat-typing'), max: 26, lastWeek: undefined, added: {}, typingOn: false, typingT: null,
    clear: function () { this.list.innerHTML = ''; this.lastWeek = undefined; this.added = {}; },
    node: function (line, o) {
      o = o || {};
      var tone = line.tone || 'neutral';
      var el = h('div', { class: 'msg tone-' + tone + (o.burst ? ' burst' : '') });
      if (tone === 'system') {
        add(el, h('div', { class: 'bub' }, [h('div', { class: 'txt', html: highlightTeams(line.text) })]));
        return el;
      }
      var av;
      if (tone === 'outsider') av = h('div', { class: 'av', html: icon('eye') });
      else { var st = senderTeam(line.sender || '?'); av = h('div', { class: 'av', style: { background: T(st).color } }, String(line.sender || '?').trim().charAt(0).toUpperCase()); }
      var whoColor = tone === 'outsider' ? null : T(senderTeam(line.sender || '?')).color;
      add(el, [av, h('div', { class: 'bub' }, [
        h('div', { class: 'who', style: whoColor ? { color: whoColor } : null }, line.sender || ''),
        h('div', { class: 'txt', html: highlightTeams(line.text) })
      ])]);
      return el;
    },
    chip: function (text, anim) {
      var el = h('div', { class: 'wkchip mono' }, text);
      this.list.appendChild(el);
      if (anim) this.flipIn(el);
      this.trim();
    },
    flipIn: function (el) {
      if (RM()) return;
      var hh = el.offsetHeight + 14;
      this.list.animate([{ transform: 'translateY(' + hh + 'px)' }, { transform: 'translateY(0)' }], { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)' });
      el.animate([{ opacity: 0, transform: 'translateY(10px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    },
    add: function (line, anim, o) {
      var el = this.node(line, o);
      this.list.appendChild(el);
      if (anim) this.flipIn(el);
      this.trim();
      return el;
    },
    trim: function () { while (this.list.children.length > this.max) this.list.removeChild(this.list.firstChild); },
    ensureWeek: function (week, anim) { if (this.lastWeek === week) return; this.lastWeek = week; this.chip(weekChip(week), anim); },
    rebuild: function (g, exclude) {
      this.clear();
      if (!g) return;
      var log = g.chatLog || [];
      var upto = Math.max(0, log.length - (exclude || 0));
      var start = Math.max(0, upto - 22);
      for (var i = start; i < upto; i++) {
        var l = log[i];
        if (l.week !== this.lastWeek) { this.lastWeek = l.week; this.chip(weekChip(l.week), false); }
        this.add(l, false);
      }
    },
    say: function (ev, key, o) {
      if (this.added[key]) return;
      o = o || {};
      var self = this;
      if (ev.week !== undefined && ev.week !== this.lastWeek) this.ensureWeek(ev.week, true);
      this.typing(ev.tone === 'system' ? null : ev.sender, 340);
      Seq.later(RM() ? 0 : 330, function () {
        if (self.added[key]) return;
        self.added[key] = true;
        self.add(ev, true, o);
        sfx('chat', { tone: ev.tone || 'neutral' });
      });
    },
    ensure: function (ev, key) { if (this.added[key]) return; this.added[key] = true; this.add(ev, false); this.typing(null, 0); },
    typing: function (name, ms, many) {
      var el = this.typingEl, sub = $('#chat-sub');
      clearTimeout(this.typingT);
      if (!name && !many) { el.classList.remove('on'); this.typingOn = false; if (sub) sub.textContent = chatSubText(); return; }
      var text = many ? fill(ui('typingMany'), { n: many }) : fill(ui('typing'), { name: name });
      el.innerHTML = '';
      add(el, [h('span', { class: 'dots' }, [h('i'), h('i'), h('i')]), h('span', null, text)]);
      el.classList.add('on');
      this.typingOn = true;
      if (sub) sub.textContent = text + '…';
      var self = this;
      if (ms) this.typingT = setTimeout(function () { self.typing(null, 0); }, ms + 380);
    }
  };
  var Murmur = {
    t: null,
    start: function () {
      this.stop();
      var self = this;
      var names = (C().chat || {}).senders || [];
      if (!names.length) return;
      (function loop() {
        self.t = setTimeout(function () {
          if (S.phase !== 'voting') return;
          var r = Math.random();
          if (r < 0.25) Chat.typing(null, 1800, 2 + Math.floor(Math.random() * 4));
          else Chat.typing(names[Math.floor(Math.random() * names.length)], 1400 + Math.random() * 1200);
          loop();
        }, 2600 + Math.random() * 3200);
      })();
    },
    stop: function () { clearTimeout(this.t); this.t = null; Chat.typing(null, 0); }
  };

  /* ================================================================ voting timer */
  var Timer = {
    t: null, lastSec: null,
    remaining: function () { var v = S.vote; if (!v) return 0; return v.paused ? Math.max(0, v.remaining) : Math.max(0, v.endsAt - nowMs()); },
    start: function () {
      this.stop();
      var self = this;
      this.lastSec = Math.ceil(this.remaining() / 1000);
      this.t = setInterval(function () { self.tick(); }, 100);
      this.paint();
    },
    stop: function () { clearInterval(this.t); this.t = null; },
    tick: function () {
      if (S.phase !== 'voting' || !S.vote) { this.stop(); return; }
      var r = this.remaining();
      var sec = Math.ceil(r / 1000);
      if (!S.vote.paused && sec !== this.lastSec) {
        this.lastSec = sec;
        if (sec > 0) {
          sfx(sec <= 5 ? 'tickFinal' : 'tick', sec <= 5 ? { n: sec } : null);
          var ring = $('.ring');
          if (ring && sec <= 5 && !RM()) { ring.classList.remove('beat'); void ring.offsetWidth; ring.classList.add('beat'); }
        }
      }
      this.paint();
      if (r <= 0 && !S.vote.paused) { this.stop(); lockVotes(); }
    },
    paint: function () {
      var ring = $('.ring'); if (!ring || !S.vote) return;
      var r = this.remaining(), dur = S.vote.duration || 30000;
      var sec = Math.ceil(r / 1000);
      var prg = ring.querySelector('.prg');
      var C2 = 2 * Math.PI * 48;
      prg.style.strokeDashoffset = (C2 * (1 - clamp(r / dur, 0, 1))).toFixed(2);
      ring.querySelector('.rnum').textContent = String(sec);
      ring.classList.toggle('urgent', sec <= 5);
      ring.classList.toggle('paused', !!S.vote.paused);
    },
    togglePause: function () {
      var v = S.vote; if (!v || S.phase !== 'voting') return;
      if (v.paused) { v.paused = false; v.endsAt = nowMs() + v.remaining; Toast.show('Timer running'); }
      else { v.remaining = Math.max(0, v.endsAt - nowMs()); v.paused = true; Toast.show('Timer paused'); }
      save(); this.paint(); broadcast(true);
    },
    addMs: function (ms) {
      var v = S.vote; if (!v || S.phase !== 'voting') return;
      if (v.paused) v.remaining = clamp(v.remaining + ms, 0, 600000);
      else v.endsAt = clamp(v.endsAt + ms, nowMs(), nowMs() + 600000);
      v.duration = Math.max(v.duration, this.remaining());
      save(); this.lastSec = Math.ceil(this.remaining() / 1000); this.paint(); broadcast(true);
      Toast.show((ms > 0 ? '+' : MINUS) + Math.abs(ms / 1000) + ' s');
      if (this.remaining() <= 0 && !v.paused) { this.stop(); lockVotes(); }
    }
  };

  /* ================================================================ live corridor
     Week and voting: every phone's walker, drawn by DZWalk.live on the projector. Phones send 'pos'
     (about 2.5 a second while they move) and 'emote'. The newest position per phone is kept here as
     well, so the view can be rebuilt (intro to live, back from voting) with everyone in place.
     Anything missing or throwing in DZWalk.live sends the round back to the classic voting layout. */
  function isIn(mode) { return mode === 'inside' || mode === 'entering'; }
  /* the corridor engine: DZMap (top-down map) when it has the call, else DZWalk; same API */
  function mapApi(fn) {
    if (W.DZMap && typeof W.DZMap[fn] === 'function') return W.DZMap;
    if (W.DZWalk && typeof W.DZWalk[fn] === 'function') return W.DZWalk;
    return null;
  }
  function shortStr(v, n) { return v === undefined || v === null || v === '' ? null : String(v).slice(0, n); }
  var Live = {
    ctl: null, el: null, roundIdx: -1, open: false, mood: null, failed: false,
    pos: {}, seen: {}, inView: {}, emoteAt: {}, ovr: {}, enterTs: [], emoteTs: [], sweepT: null, uOf: null,
    available: function () { return !!mapApi('live'); },
    /* a new round forgets the old corridor */
    forRound: function (idx) {
      if (idx === this.roundIdx) return;
      this.destroy();
      this.roundIdx = idx; this.pos = {}; this.emoteAt = {}; this.uOf = null; this.failed = false;
    },
    teams: function () {
      var g = G();
      return RING.filter(function (id) { return g && g.teams[id] && !g.teams[id].optedOut; }).map(function (id) { var t = T(id); return { id: id, color: t.color, name: t.name }; });
    },
    moodNow: function () { var g = G(); return (g && safe(function () { return E().trustBand(g.trust); }, null)) || trustBand(); },
    mount: function (host, sc, open) {
      this.destroy();
      var g = G();
      if (!g || !host || !sc) return false;
      this.forRound(curRound());
      if (this.failed || !this.available()) return false;
      var self = this, ctl = null, mood = this.moodNow();
      try {
        ctl = mapApi('live').live(host, { sceneId: sc.id, options: sc.options, leave: sc.leaveOption, mood: mood, friendName: null, teams: this.teams(), open: !!open, reducedMotion: RM() });
      } catch (e) { ctl = null; if (W.console) W.console.error(e); }
      if (!ctl || typeof ctl.set !== 'function') {
        if (ctl && typeof ctl.destroy === 'function') safe(function () { ctl.destroy(); });
        host.innerHTML = '';
        this.failed = true;
        return false;
      }
      this.ctl = ctl; this.el = host; this.open = !!open; this.mood = mood; this.inView = {}; this.ovr = {};
      Object.keys(this.pos).forEach(function (cid) { self.put(cid, self.pos[cid]); });
      this.syncOverrides();
      this.sweepT = setInterval(function () { self.sweep(); }, 5000);
      return true;
    },
    put: function (cid, rec) {
      var ctl = this.ctl;
      if (!ctl) return;
      safe(function () { ctl.set(cid, rec); });
      this.inView[cid] = rec.team;
    },
    /* pos {round, u, mode, item, near, face}: members of teams still in the process, this round only */
    onPos: function (cid, d) {
      var g = G();
      if (!g || !cid || !d || (S.phase !== 'week' && S.phase !== 'voting')) return;
      if (d.round === undefined || d.round === null || Number(d.round) !== curRound()) return;
      var team = S.members[cid];
      if (!team || !g.teams[team] || g.teams[team].optedOut) return;
      if ((d.p === undefined || d.p === null) && (d.u === undefined || d.u === null)) return;
      this.forRound(curRound());
      noteAcc(cid, d.acc);
      var rec = { team: team, round: curRound(), acc: (S.acc && S.acc[cid]) || null, p: d.p, u: d.u, mode: shortStr(d.mode, 16) || 'free', item: shortStr(d.item, 40), near: shortStr(d.near, 40), face: Number(d.face) < 0 ? -1 : 1 };
      var prev = this.pos[cid];
      this.pos[cid] = rec;
      this.seen[cid] = nowMs();
      this.persist();
      if (typeof E().noteMove === 'function') {
        var dist = 0;
        if (prev && rec.p && prev.p && isFinite(rec.p.x) && isFinite(rec.p.y) && isFinite(prev.p.x) && isFinite(prev.p.y)) dist = Math.sqrt(Math.pow(rec.p.x - prev.p.x, 2) + Math.pow(rec.p.y - prev.p.y, 2));
        else if (prev && isFinite(rec.u) && isFinite(prev.u) && typeof rec.u === 'number' && typeof prev.u === 'number') dist = Math.abs(rec.u - prev.u);
        safe(function () { E().noteMove(g, cid, { near: rec.near, dist: Math.round(dist * 1000) / 1000 }); });
        saveSoon();
      }
      if (this.ctl) {
        this.put(cid, rec);
        if (rec.item && isIn(rec.mode) && !(prev && prev.item === rec.item && isIn(prev.mode))) this.cue('enter', team);
      }
      if (!prev) Side.update();
    },
    onEmote: function (cid, d) {
      var g = G();
      if (!g || !cid || !d || (S.phase !== 'week' && S.phase !== 'voting')) return;
      var team = S.members[cid];
      if (!team || !g.teams[team] || g.teams[team].optedOut) return;
      var em = (C().emotes || []).filter(function (e) { return e && e.id === d.kind; })[0];
      if (!em || !em.glyph) return;
      var t = nowMs();
      if (this.emoteAt[cid] && t - this.emoteAt[cid] < 1500) return;
      this.emoteAt[cid] = t;
      this.seen[cid] = t;
      if (typeof E().noteEmote === 'function') { safe(function () { E().noteEmote(g, cid); }); saveSoon(); }
      var ctl = this.ctl;
      if (!ctl || typeof ctl.emote !== 'function') return;
      safe(function () { ctl.emote(cid, em.glyph); });
      this.cue('emote', team);
    },
    /* soft cues, capped: a place entered (4 a second), an emote (3 a second) */
    cue: function (kind, team) {
      var t = nowMs(), enter = kind === 'enter', arr = enter ? this.enterTs : this.emoteTs;
      while (arr.length && t - arr[0] > 1000) arr.shift();
      if (arr.length >= (enter ? 4 : 3)) return;
      arr.push(t);
      if (enter) sfx('join', { team: team, volume: 0.32 });
      else sfx('chat', { tone: 'neutral', volume: 0.28 });
    },
    remove: function (cid) {
      var had = !!this.pos[cid];
      delete this.pos[cid];
      if (had) this.persist();
      if (this.ctl && this.inView[cid] !== undefined) { var ctl = this.ctl; safe(function () { ctl.remove(cid); }); }
      delete this.inView[cid];
      if (had) Side.update();
    },
    /* a phone still polling stays; one gone quiet for 60 s is taken out */
    sweep: function () {
      var t = nowMs(), self = this;
      Object.keys(this.pos).forEach(function (cid) {
        if (NET.online[cid] === true) return;
        if (t - (self.seen[cid] || 0) > 60000) self.remove(cid);
      });
    },
    setOpen: function (on) {
      this.open = !!on;
      var ctl = this.ctl;
      if (ctl && typeof ctl.setOpen === 'function') safe(function () { ctl.setOpen(!!on); });
    },
    setMood: function () {
      var m = this.moodNow(), ctl = this.ctl;
      if (m === this.mood || !ctl || typeof ctl.setMood !== 'function') return;
      this.mood = m;
      safe(function () { ctl.setMood(m); });
    },
    lock: function () { var ctl = this.ctl; if (ctl && typeof ctl.lock === 'function') safe(function () { ctl.lock(); }); },
    destroy: function () {
      clearInterval(this.sweepT); this.sweepT = null;
      var ctl = this.ctl;
      this.ctl = null; this.el = null; this.inView = {}; this.ovr = {};
      if (ctl && typeof ctl.destroy === 'function') safe(function () { ctl.destroy(); });
    },
    /* where each place sits along the corridor in walk.js layout units (item 0 at 0, the next at 1, ...) */
    itemU: function () {
      if (this.uOf) return this.uOf;
      var sc = scenarioNow(), out = {};
      if (sc && mapApi('live') === W.DZWalk && typeof W.DZWalk.buildScene === 'function') safe(function () {
        var b = W.DZWalk.buildScene({ sceneId: sc.id, options: sc.options, leave: sc.leaveOption }, 196, 132);
        var x0 = b.items.length ? b.items[0].x : 0, gap = b.gap || 196;
        b.items.forEach(function (it) { out[it.id] = (it.x - x0) / gap; });
      });
      this.uOf = out;
      return out;
    },
    /* a presenter call stands the team's walker in the chosen place (offline mode has no phones) */
    syncOverrides: function () {
      var g = G(), ctl = this.ctl, self = this;
      if (!ctl || !g) return;
      var uOf = this.itemU();
      RING.forEach(function (id) {
        var key = 'ovr-' + id, o = g.overrides && g.overrides[id];
        if (!o || !g.teams[id] || g.teams[id].optedOut) {
          if (self.ovr[id]) { delete self.ovr[id]; safe(function () { ctl.remove(key); }); }
          return;
        }
        if (self.ovr[id] === o) return;
        self.ovr[id] = o;
        var rec = { team: id, mode: 'inside', item: o, near: o, face: 1, label: T(id).name, override: true };
        if (uOf[o] !== undefined) rec.u = uOf[o];
        safe(function () { ctl.set(key, rec); });
      });
    },
    /* the newest positions survive a projector refresh mid-vote: a phone standing still sends nothing new */
    persistT: null,
    persist: function () {
      var self = this;
      if (this.persistT) return;
      this.persistT = setTimeout(function () {
        self.persistT = null;
        try { W.localStorage.setItem(STORE + '-pos', JSON.stringify({ round: self.roundIdx, at: nowMs(), pos: self.pos })); } catch (e) { /* storage full or blocked */ }
      }, 1000);
    },
    restore: function () {
      var g = G(), self = this, o = null;
      if (!g || (S.phase !== 'week' && S.phase !== 'voting')) return;
      try { o = JSON.parse(W.localStorage.getItem(STORE + '-pos') || 'null'); } catch (e) { o = null; }
      if (!o || o.round !== curRound() || !(nowMs() - o.at < 600000)) return;
      this.forRound(curRound());
      var t = nowMs();
      Object.keys(o.pos || {}).forEach(function (cid) { var r = o.pos[cid]; if (r && r.team && S.members[cid] === r.team) { r.round = o.round; self.pos[cid] = r; self.seen[cid] = t; } });
    },
    info: function () {
      var ctl = this.ctl;
      return {
        available: this.available(), mounted: !!ctl, failed: this.failed, round: this.roundIdx, open: this.open,
        buffered: Object.keys(this.pos).length, inView: Object.keys(this.inView).length, overrides: Object.keys(this.ovr).length,
        posRounds: Object.keys(this.pos).reduce(function (a, cid) { var r = this.pos[cid].round; if (a.indexOf(r) === -1) a.push(r); return a; }.bind(this), []),
        stats: ctl && typeof ctl.stats === 'function' ? safe(function () { return ctl.stats(); }, null) : null
      };
    }
  };

  /* side panel of the live layout: per-team progress and a compact score */
  var Side = {
    update: function () {
      var root = center.querySelector('.live'), g = G();
      if (!root || !g || !E()) return;
      var voting = S.phase === 'voting';
      var tal = voting ? safe(function () { return E().tally(g); }, {}) : {};
      var c = teamCounts(), here = {};
      Object.keys(Live.pos).forEach(function (cid) { var t = Live.pos[cid].team; here[t] = (here[t] || 0) + 1; });
      RING.forEach(function (id) {
        var el = root.querySelector('.lv-team[data-team="' + id + '"]'), td = g.teams[id];
        if (!el) return;
        if (!td) { el.classList.add('gone'); return; }
        var pr = '', frac = 0, n, m;
        if (td.optedOut) pr = fill(ui('leftWeek'), { n: td.leftWeek || '' });
        else if (voting) { n = tal[id] ? tal[id].total : 0; m = Math.max(c[id] || 0, n); pr = m > 0 ? fill(ui('inOf'), { n: n, m: m }) : ''; frac = m > 0 ? n / m : 0; }
        else { n = here[id] || 0; m = Math.max(c[id] || 0, n); pr = m > 0 ? fill(ui('hereOf'), { n: n, m: m }) : ''; frac = m > 0 ? n / m : 0; }
        if (el.classList.contains('chip') && !td.optedOut) pr = m > 0 ? n + '/' + m : '';
        el.classList.toggle('out', !!td.optedOut);
        var prEl = el.querySelector('.pr');
        if (prEl.textContent !== pr) prEl.textContent = pr;
        el.querySelector('.bar').style.visibility = pr && !td.optedOut ? '' : 'hidden';
        el.querySelector('.bar i').style.width = Math.round(clamp(frac, 0, 1) * 100) + '%';
        var num = el.querySelector('.sc'), v = String(td.shortlists);
        if (num.textContent !== v) num.textContent = v;
        el.querySelector('.set').classList.toggle('hidden', !(g.overrides && g.overrides[id]) || !!td.optedOut);
      });
    }
  };

  /* ================================================================ screens */
  function briefLines() { var b = ui('briefing'); return Array.isArray(b) ? b : []; }
  function ambientWeek(week) { A.ambient(clamp(6 - (week || 5), 1, 5)); }

  /* ---------------- lobby */
  var Lobby = {
    prev: {},
    render: function () {
      setFlipped(false); setFull(true);
      center.innerHTML = '';
      full.innerHTML = '';
      A.ambient(1);
      var title = String(ui('title')).split(' ');
      var scr = h('div', { class: 'fscreen lobby' }, [
        artImg(art('title'), 'lobby-art'),
        h('div', { class: 'lobby-shade' }),
        h('div', { class: 'lobby-top' }, [
          h('span', null, [ui('roomLabel') + ' ', h('b', null, S.room)]),
          h('span', { class: 'lobby-net-wrap' }, [h('span', { class: 'lobby-mode' }, NET.reachable ? ui('modeOnline') : ui('modeOffline')), h('span', { class: 'lobby-net ' + NET.status }), h('span', { class: 'lobby-players' }, '')])
        ]),
        h('div', { class: 'lobby-title' }, title.length > 1 ? [h('span', null, title[0]), h('span', { class: 'z' }, title.slice(1).join(' '))] : [h('span', null, title[0])]),
        h('div', { class: 'lobby-tag' }, ui('tagline')),
        h('div', { class: 'qr-card' }),
        h('div', { class: 'lobby-teams' }, ALL.map(function (id) {
          var t = T(id);
          return h('div', { class: 'lt', 'data-team': id, style: { color: t.color } }, [
            glyphEl(id),
            h('div', { class: 'n', style: { color: 'var(--fg)' } }, [shapeEl(id), /^Team\s+/i.test(t.name || '')
              ? h('span', { class: 'tn2' }, [h('small', null, String(t.name).split(/\s+/)[0]), h('span', null, String(t.name).replace(/^Team\s+/i, ''))])
              : t.name]),
            h('div', { class: 'c num' }, '0'),
            h('div', { class: 'pips' })
          ]);
        })),
        h('div', { class: 'lobby-set' }, [
          this.seg(ui('roundsLabel'), [3, 4, 5], S.settings.rounds, function (v) { S.settings.rounds = v; }),
          this.seg(ui('timerLabel'), [20, 30, 45], S.settings.timer, function (v) { S.settings.timer = v; }, ' s'),
          this.seg(ui('soundLabel'), [true, false], S.settings.sound !== false, function (v) { S.settings.sound = v; A.setMuted(!v); }, null, function (v) { return v ? ui('on') : ui('off'); }),
          this.seg(ui('daysLabel'), [true, false], S.settings.days !== false, function (v) { S.settings.days = v; }, null, function (v) { return v ? ui('on') : ui('off'); }),
          this.seg(ui('talkLabel'), [true, false], S.settings.talk !== false, function (v) { S.settings.talk = v; broadcast(); }, null, function (v) { return v ? ui('on') : ui('off'); }),
          h('span', { class: 'spacer' }),
          h('span', { class: 'go' }, [h('kbd', null, 'SPACE'), ' ' + ui('startHint')])
        ])
      ]);
      full.appendChild(scr);
      Unlock.show(scr);
      NET.qrUrl = null;
      updateQR();
      this.prev = {};
      this.counts();
      updatePlayers();
    },
    seg: function (label, values, cur, onPick, suffix, fmt) {
      var wrap = h('span', { class: 'seg' }, [h('span', { class: 'seg-l' }, label)]);
      values.forEach(function (v) {
        var b = h('button', { class: v === cur ? 'on' : '', type: 'button' }, fmt ? fmt(v) : String(v) + (suffix || ''));
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          A.init();
          onPick(v); save();
          Array.prototype.forEach.call(wrap.querySelectorAll('button'), function (x) { x.classList.remove('on'); });
          b.classList.add('on');
          b.blur();
        });
        wrap.appendChild(b);
      });
      return wrap;
    },
    counts: function (popTeam) {
      if (S.phase !== 'lobby') return;
      var c = teamCounts(), self = this;
      ALL.forEach(function (id) {
        var box = D.querySelector('.lt[data-team="' + id + '"]');
        if (!box) return;
        var n = c[id];
        box.querySelector('.c').textContent = String(n);
        var pips = box.querySelector('.pips');
        while (pips.children.length < Math.min(n, 30)) pips.appendChild(h('i'));
        while (pips.children.length > Math.min(n, 30)) pips.removeChild(pips.lastChild);
        if (popTeam === id && self.prev[id] !== undefined && n > self.prev[id] && !RM()) {
          box.querySelector('.c').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 480, easing: 'cubic-bezier(.34,1.56,.64,1)' });
          var last = pips.lastChild;
          if (last) last.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.6)', offset: 0.5 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
        }
        self.prev[id] = n;
      });
    }
  };
  /* under the QR: nothing once the public link is up, otherwise say why phones need this Wi-Fi */
  function qrSub(info) {
    if (info.publicUrl) return '';
    if (info.tunnel === 'starting') return ui('lanOnly');
    return info.tunnel === 'error' ? ui('lanErr') : ui('lanOff');
  }
  function updateQR() {
    if (S.phase !== 'lobby') return;
    var lm = $('.lobby-mode'); if (lm) lm.textContent = NET.reachable ? ui('modeOnline') : ui('modeOffline');
    var card = $('.qr-card'); if (!card) return;
    if (!NET.http || !NET.reachable) {
      if (card.dataset.mode === 'offline') return;
      card.dataset.mode = 'offline'; NET.qrUrl = null;
      card.innerHTML = '';
      add(card, h('div', { class: 'offline-card' }, [h('div', { class: 'oc-k' }, ui('offline')), h('div', { class: 'oc-t' }, ui('offlineNote'))]));
      return;
    }
    var info = NET.info || {};
    var base = info.publicUrl || info.lanUrl || (location.origin && location.origin.indexOf('http') === 0 ? location.origin : '');
    if (!base) return;
    var url = String(base).replace(/\/+$/, '') + '/p?r=' + S.room;
    if (NET.qrUrl === url && card.dataset.mode === 'qr') { var sb = card.querySelector('.qr-sub'); if (sb) sb.textContent = qrSub(info); return; }
    NET.qrUrl = url;
    card.dataset.mode = 'qr';
    card.innerHTML = '';
    var img = h('img', { alt: '', src: '/api/qr?text=' + encodeURIComponent(url) });
    var box = h('div', { class: 'qr-box' }, img);
    img.addEventListener('error', function () { if (!box.querySelector('.qr-wait')) box.appendChild(h('div', { class: 'qr-wait' }, url.replace(/^https?:\/\//, ''))); });
    add(card, [box, h('div', { class: 'qr-url' }, url.replace(/^https?:\/\//, '')), h('div', { class: 'qr-join' }, ui('joinPrompt')), h('div', { class: 'qr-sub' }, qrSub(info))]);
    fitOneLine(card.querySelector('.qr-url'), 16);
    if (!RM()) box.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 400, easing: 'cubic-bezier(.16,1,.3,1)' });
  }

  /* ---------------- briefing */
  function renderBriefing(animateNew) {
    setFlipped(false); setFull(true);
    A.ambient(1);
    var lines = briefLines();
    var n = clamp(S.sub, 1, Math.max(1, lines.length));
    full.innerHTML = '';
    var box = h('div', { class: 'brief' });
    lines.forEach(function (l, i) {
      var el = h('div', { class: 'bl' + (i < n - 1 ? ' dim' : '') + (i >= n ? ' hide-l' : '') }, [h('div', { class: 'bl-h' }, l.head || ''), l.body ? h('div', { class: 'bl-b' }, l.body) : null]);
      if (i >= n) el.style.visibility = 'hidden';
      box.appendChild(el);
    });
    var prog = h('div', { class: 'brief-prog' }, lines.map(function (l, i) { return h('i', { class: i < n ? 'on' : '' }); }));
    full.appendChild(h('div', { class: 'fscreen' }, [box, h('div', { class: 'brief-foot' }, [prog, h('span', null, [h('kbd', null, 'SPACE'), ' ' + ui('next')])])]));
    var scale = 1;
    box.style.setProperty('--bs', '1');
    for (var k = 0; k < 20 && box.scrollHeight > box.clientHeight + 2; k++) { scale -= 0.04; box.style.setProperty('--bs', scale.toFixed(2)); }
    if (animateNew && lines[n - 1]) {
      var el = box.children[n - 1];
      sfx('whoosh');
      if (!RM()) el.animate([{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.16,1,.3,1)' });
    }
  }

  /* ---------------- week (memo) */
  function scenarioNow() {
    var g = G();
    if (!g || !E()) return null;
    if (inDays()) return daySc();
    return safe(function () { return E().currentScenario(g); }, null);
  }

  /* ---------------- Day 1 and Day 2: after Day Zero, before the flip. The week, voting and resolving
     phases are reused with S.stage = 'day'; placed and unplaced teams each get their own four options. */
  function inDays() { return S.stage === 'day'; }
  function daysOn() { var en = E(); return S.settings.days !== false && !!en && typeof en.dayScenario === 'function' && typeof en.resolveDay === 'function'; }
  function daySc() {
    var g = G(), en = E();
    if (!g || !en || typeof en.dayScenario !== 'function') return null;
    var d = safe(function () { return en.dayScenario(g); }, null);
    if (!d) return null;
    var sc = Object.assign({}, d), n = Number(d.day) || (d.id === 'day2' ? 2 : (d.id === 'day1' ? 1 : (S.dayN || 1)));
    sc.day = n; sc.isDay = true; sc.week = 0; sc.leaveOption = null; sc.options = d.options || [];
    sc.index = g.rounds + n;   /* weeks are 0..rounds-1, Day Zero is rounds, then D1 and D2 */
    return sc;
  }
  /* the day still to play (after Day Zero or after a day), or null when the days are off or done */
  function nextDay() {
    if (!daysOn()) return null;
    var g = G(), en = E();
    if (typeof en.isDaysDone === 'function' && safe(function () { return en.isDaysDone(g); }, false)) return null;
    return daySc();
  }
  function goDay() {
    S.stage = 'day';
    var sc = daySc();
    if (!sc || !daysOn()) { goFlip(); return; }
    S.dayN = sc.day; S.vote = null; S.resolved = false;
    Ovr.forced = null; Ovr.sel = null;
    go('week', 0, true);
  }
  /* the round key phones echo back with votes and positions */
  function curRound() { var g = G(); if (!g) return 0; return inDays() ? g.rounds + (S.dayN || 1) : g.roundIndex; }
  function scWord(sc) { return sc && sc.isDay ? ui('dayWord') + ' ' + sc.day : ui('weekWord') + ' ' + (sc ? sc.week : ''); }
  function scShort(sc) { return sc && sc.isDay ? 'D' + sc.day : 'W' + (sc ? sc.week : ''); }
  function teamOptions(sc, id) { return (sc && sc.optionsByTeam && sc.optionsByTeam[id]) || (sc ? sc.options : []) || []; }
  /* placed and unplaced teams with their own options; teams that left are outsiders */
  function dayGroups(sc) {
    var st = (sc && sc.statusByTeam) || {}, out = [];
    [['placed', ui('dayGroupPlaced')], ['unplaced', ui('dayGroupUnplaced')]].forEach(function (p) {
      var teams = RING.filter(function (id) { return st[id] === p[0]; });
      if (!teams.length) return;
      var opts = (sc.options || []).filter(function (o) { return o.who === p[0]; });
      if (!opts.length) opts = teamOptions(sc, teams[0]);
      out.push({ who: p[0], label: p[1], teams: teams, options: opts });
    });
    return out;
  }
  /* ---------------- week intro: the memo art big, title, clock and the one-line hook.
     The setup paragraph is read aloud from the run-of-show, so it is not on the projector. */
  var INTRO_HOLD = 3600; /* after the intro beats; with them, about 6 s from the card landing */
  function buildIntro(sc) {
    var R = roundsTotal();
    var card = h('div', { class: 'intro' + (sc.art ? ' has-art' : '') });
    var img = artImg(sc.art, 'intro-art', function () { card.classList.remove('has-art'); fitIntro(card); });
    add(card, [
      h('div', { class: 'intro-pic' }, img),
      h('div', { class: 'intro-tx' }, [
        h('div', { class: 'memo-head' }, [h('span', null, ui('memoHead')), h('span', null, ui('memoKind') + ' ' + (sc.isDay ? scShort(sc) : (sc.index + 1) + '/' + R))]),
        h('div', { class: 'intro-clock' }, [h('span', { class: 'ck' }, sc.clock || ''), h('i', { class: 'caret' })]),
        h('div', { class: 'intro-title' }, sc.title || ''),
        sc.hook ? h('div', { class: 'intro-hook' }, sc.hook) : null
      ]),
      h('div', { class: 'stamp' }, scWord(sc))
    ]);
    return card;
  }
  function fitIntro(card) {
    var tx = card.querySelector('.intro-tx'), title = card.querySelector('.intro-title'), hook = card.querySelector('.intro-hook');
    var wide = !card.classList.contains('has-art');
    var ts = wide ? 120 : 84, hs = wide ? 66 : 54;
    title.style.fontSize = ts + 'px'; if (hook) hook.style.fontSize = hs + 'px';
    for (var k = 0; k < 16 && (tx.scrollHeight > tx.clientHeight + 1 || title.scrollWidth > title.clientWidth + 1); k++) {
      ts -= 3; hs -= 2;
      title.style.fontSize = ts + 'px'; if (hook) hook.style.fontSize = hs + 'px';
    }
  }
  function setHint(parent, html) {
    var old = parent.querySelector('.hint'); if (old) old.remove();
    if (!html) return;
    var el = h('div', { class: 'hint', html: html });
    parent.appendChild(el);
    if (!RM()) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 120, fill: 'backwards' });
  }
  function kbdHint(label) { return '<kbd>SPACE</kbd> ' + esc(label); }

  function renderWeek(animate) {
    var sc = scenarioNow();
    if (!sc) { goDayZero(); return; }
    var g = G();
    setFlipped(false); setFull(false);
    Overlay.closeTransient();
    var days = sc.isDay ? null : (sc.daysLeft !== undefined && sc.daysLeft !== null ? sc.daysLeft : sc.week * 7);
    var intro = S.sub !== 1;
    var anim = animate && !RM() && intro;
    chrome(sc.index, scShort(sc), anim);
    if (days !== null) { if (anim) setCountdown(cdShown && cdShown > days ? cdShown : days + 7); else setCountdown(days); }
    Board.syncFromGame(g); Board.setVoting(false);
    Chat.rebuild(g);
    if (!sc.isDay) Chat.ensureWeek(sc.week, false);
    Ticker.update();
    if (sc.isDay) A.ambient('dayzero'); else ambientWeek(sc.week);
    setWide(true);
    Live.forRound(curRound());
    if (!intro) {
      if (liveLayout(sc, false, animate)) { renderOverride(); return; }
      S.sub = 0; save();
    }
    Live.destroy();
    center.innerHTML = '';
    var cs = h('div', { class: 'cstage intro-stage' });
    center.appendChild(cs);
    var card = buildIntro(sc);
    cs.appendChild(card);
    fitIntro(card);
    prewarmLive(sc);
    var ck = card.querySelector('.ck'), stamp = card.querySelector('.stamp'), hook = card.querySelector('.intro-hook');
    var clockText = sc.clock || '';
    var done = function () { setHint(cs, kbdHint(ui('openVote'))); Seq.later(INTRO_HOLD, weekToLive); };
    renderOverride();
    if (!anim) { done(); return; }
    ck.textContent = '';
    card.style.opacity = '0';
    stamp.style.opacity = '0';
    if (hook) hook.style.opacity = '0';
    var slam;
    var dl = String(ui('daysLeft')).split('{n}');
    Director.run([
      { dur: 1500, play: function () {
        sfx('whoosh');
        slam = Slam.show(h('div', { class: 'slam' }, h('div', { class: 'slam-in' }, [
          h('div', { class: 'slam-t' }, scWord(sc)),
          h('div', { class: 'slam-c', html: days === null ? esc(sc.clock || '') : esc(dl[0] || '') + '<b>' + days + '</b>' + esc(dl[1] || '') })
        ])));
        var t = slam.querySelector('.slam-t');
        t.animate([{ transform: 'scale(1.55)', opacity: 0 }, { transform: 'scale(.97)', opacity: 1, offset: 0.55 }, { transform: 'scale(1)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.7,0,.84,0)' });
        slam.querySelector('.slam-c').animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 380, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
        Seq.later(380, function () { FX.shake(7, 320); });
        Seq.later(1180, function () { Slam.remove(slam, true); });
      }, settle: function () { Slam.remove(slam); } },
      { dur: 700, play: function () {
        card.style.opacity = '1';
        sfx('cardFlip');
        if (days !== null) setCountdown(days, true);
        card.animate([{ transform: 'translateY(120px) rotate(1.2deg)', opacity: 0 }, { transform: 'translateY(-6px) rotate(-.2deg)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 720, easing: 'cubic-bezier(.16,1,.3,1)' });
      }, settle: function () { card.style.opacity = '1'; } },
      { dur: Math.min(1400, 60 + clockText.length * 42), play: function () {
        var i = 0;
        (function typeNext() {
          if (i > clockText.length) return;
          ck.textContent = clockText.slice(0, i);
          if (i % 2 === 0 && i < clockText.length) sfx('type');
          i++;
          Seq.later(40, typeNext);
        })();
      }, settle: function () { ck.textContent = clockText; } },
      { dur: hook ? 700 : 0, play: function () {
        if (!hook) return;
        hook.style.opacity = '';
        hook.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.16,1,.3,1)' });
      }, settle: function () { if (hook) hook.style.opacity = ''; } },
      { dur: 900, play: function () {
        stamp.style.opacity = '';
        stamp.animate([{ transform: 'rotate(-18deg) scale(2.3)', opacity: 0 }, { transform: 'rotate(-9deg) scale(1)', opacity: 0.9 }], { duration: 210, easing: 'cubic-bezier(.7,0,.84,0)' });
        Seq.later(200, function () {
          sfx('stamp');
          card.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(5px) scale(.997)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
          FX.shake(4, 220);
        });
      }, settle: function () { stamp.style.opacity = ''; if (days !== null) setCountdown(days); } }
    ], done);
  }
  /* intro to live: the corridor takes over while the Reader is still reading */
  function weekToLive() {
    if (S.phase !== 'week' || S.sub === 1 || Director.running) return;
    var sc = scenarioNow();
    if (!sc || !liveLayout(sc, false, true, true)) return;
    S.sub = 1; save();
    renderOverride();
  }

  /* ---------------- live layout: strip on top, the corridor below it, places and teams on the side */
  var RING_C = 2 * Math.PI * 48;
  function ringEl(cls) {
    return h('div', { class: 'ring' + (cls ? ' ' + cls : ''), html: '<svg viewBox="0 0 112 112"><circle class="trk" cx="56" cy="56" r="48" fill="none" stroke-width="8"/><circle class="prg" cx="56" cy="56" r="48" fill="none" stroke-width="8" stroke-linecap="butt" stroke-dasharray="' + RING_C.toFixed(2) + '" stroke-dashoffset="0"/></svg><div class="rnum"></div><div class="rpause">PAUSED</div>' });
  }
  function buildLive(sc) {
    var top = h('div', { class: 'lv-top' }, [
      h('div', { class: 'lv-stamp' }, scShort(sc)),
      h('div', { class: 'lv-head' }, [
        h('div', { class: 'lv-title' }, [h('span', { class: 't' }, sc.title || ''), h('span', { class: 'ck' }, sc.clock || '')]),
        sc.hook ? h('div', { class: 'lv-hook' }, sc.hook) : null
      ]),
      ringEl('lv-ring idle')
    ]);
    var stageEl = h('div', { class: 'lv-stage' }, [h('div', { class: 'lv-walk' }), h('div', { class: 'lv-hint' })]);
    var opts = h('div', { class: 'lv-opts' });
    (sc.options || []).forEach(function (o) { opts.appendChild(optRow(o, true)); });
    var lv = sc.leaveOption || {};
    opts.appendChild(h('div', { class: 'lv-opt lv-leave', 'data-opt': 'leave' }, [
      h('div', { class: 'lv-l' }, h('b', null, ui('leaveMark'))),
      h('div', { class: 'lv-tx' }, [h('div', { class: 'lv-lab' }, lv.label || ''), lv.visible ? h('div', { class: 'lv-vis' }, lv.visible) : null])
    ]));
    var teams = h('div', { class: 'lv-teams' });
    RING.forEach(function (id) {
      var t = T(id);
      teams.appendChild(h('div', { class: 'lv-team', 'data-team': id, style: { borderTopColor: t.color } }, [
        glyphEl(id, 'lv-glyph'),
        h('div', { class: 'lv-tn' }, [
          h('div', { class: 'nm' }, [h('span', null, t.name), h('span', { class: 'set hidden', style: { color: t.color } }, ui('setBadge'))]),
          h('div', { class: 'pr' }),
          h('div', { class: 'bar' }, h('i', { style: { background: t.color } }))
        ]),
        h('div', { class: 'sc num', style: { color: t.color } }, '0')
      ]));
    });
    return h('div', { class: 'live' + (sc.isDay ? ' day' : ''), 'data-round': String(curRound()) }, [top, stageEl, sc.isDay ? buildDaySide(sc) : h('div', { class: 'lv-side' }, [opts, teams])]);
  }
  /* one place: letter and suit, the option's square picture when it has one (pic), label and effect line */
  function optRow(o, pic) {
    var src = pic ? art('options', o.id) : null, row;
    var img = src ? artImg(src, 'lv-pic', function () { row.classList.remove('has-pic'); }) : null;
    row = h('div', { class: 'lv-opt' + (img ? ' has-pic' : ''), 'data-opt': o.id }, [
      h('div', { class: 'lv-l' }, [h('b', null, o.letter), h('i', { class: 'lv-suit', html: suitSvg(o.suit) })]),
      img,
      h('div', { class: 'lv-tx' }, [h('div', { class: 'lv-lab' }, o.label || ''), o.visible ? h('div', { class: 'lv-vis' }, o.visible) : null])
    ]);
    return row;
  }
  function teamChip(id) {
    var t = T(id);
    return h('div', { class: 'lv-team chip', 'data-team': id, style: { borderTopColor: t.color } }, [
      glyphEl(id, 'lv-glyph'),
      h('div', { class: 'lv-tn' }, [
        h('div', { class: 'nm' }, [h('span', null, t.name), h('span', { class: 'set hidden', style: { color: t.color } }, ui('setBadge'))]),
        h('div', { class: 'pr' }),
        h('div', { class: 'bar' }, h('i', { style: { background: t.color } }))
      ]),
      h('div', { class: 'sc num', style: { color: t.color } }, '0')
    ]);
  }
  /* Day 1 and Day 2: "Placed" and "Still interviewing", each headed by its teams, each with its own options */
  function buildDaySide(sc) {
    var groups = dayGroups(sc);
    return h('div', { class: 'lv-side day g' + groups.length }, groups.map(function (gr) {
      return h('div', { class: 'lv-grp', 'data-who': gr.who }, [
        h('div', { class: 'lv-gh' }, [h('div', { class: 'gt' }, gr.label), h('div', { class: 'gteams' }, gr.teams.map(teamChip))]),
        h('div', { class: 'lv-opts' }, gr.options.map(function (o) { return optRow(o, false); }))
      ]);
    }));
  }
  function fitSide(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.lv-opt'), function (row) {
      var lab = row.querySelector('.lv-lab'), vis = row.querySelector('.lv-vis');
      var ls = parseFloat(getComputedStyle(lab).fontSize) || 34, vs = vis ? parseFloat(getComputedStyle(vis).fontSize) || 25 : 0;
      var minL = root.classList.contains('day') ? 27 : 30;
      for (var k = 0; k < 12 && row.scrollHeight > row.clientHeight + 1; k++) {
        if (ls > minL) { ls -= 1; lab.style.fontSize = ls + 'px'; } else if (vis && vs > 20) { vs -= 1; vis.style.fontSize = vs + 'px'; } else break;
      }
    });
    var hk = root.querySelector('.lv-hook');
    if (hk) { var hs = 38; for (var k = 0; k < 8 && hk.scrollHeight > hk.clientHeight + 1; k++) { hs -= 2; hk.style.fontSize = hs + 'px'; } }
  }
  /* closed (week) or open (voting): the walkers can only go in once it is open */
  function liveOpen(root, open, animate) {
    var was = root.classList.contains('open');
    root.classList.toggle('open', !!open);
    Live.setOpen(open);
    Live.setMood();
    var hint = root.querySelector('.lv-hint');
    if (open) { hint.className = 'lv-hint say'; hint.textContent = ui('walkHint'); }
    else { hint.className = 'lv-hint key'; hint.innerHTML = kbdHint(ui('openVote')); }
    var ring = root.querySelector('.lv-ring');
    ring.classList.toggle('idle', !open);
    if (!open) {
      ring.classList.remove('urgent', 'paused', 'beat');
      ring.querySelector('.prg').style.strokeDashoffset = '0';
      ring.querySelector('.rnum').textContent = String(S.settings.timer || 20);
    }
    Side.update();
    if (open && !was && animate && !RM()) {
      sfx('whoosh');
      ring.animate([{ transform: 'scale(.82)' }, { transform: 'scale(1.08)', offset: 0.6 }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.34,1.4,.64,1)' });
      Array.prototype.forEach.call(root.querySelectorAll('.lv-opt'), function (el, i) {
        el.animate([{ backgroundColor: 'rgba(255,255,255,.16)' }, { backgroundColor: 'rgba(255,255,255,0)' }], { duration: 700, delay: 60 + i * 70, easing: 'ease-out', fill: 'backwards', composite: 'add' });
      });
      hint.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' });
    }
  }
  /* builds (or reuses) the live layout; false when DZWalk.live is missing or failed this round */
  function liveLayout(sc, open, animate, keepOld) {
    var g = G();
    if (!g || !sc || !Live.available()) return false;
    Live.forRound(curRound());
    if (Live.failed) return false;
    var root = center.querySelector('.live');
    if (root && Live.ctl && root.getAttribute('data-round') === String(curRound())) {
      liveOpen(root, open, animate);
      return true;
    }
    var old = keepOld ? Array.prototype.slice.call(center.children) : [];
    if (!keepOld) center.innerHTML = '';
    root = buildLive(sc);
    center.appendChild(root);
    if (!Live.mount(root.querySelector('.lv-walk'), sc, open)) { root.remove(); return false; }
    fitSide(root);
    liveOpen(root, open, false);
    var anim = animate && !RM();
    old.forEach(function (el) {
      if (!anim) { el.remove(); return; }
      el.style.pointerEvents = 'none';
      var a = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], { duration: 320, easing: 'ease-in', fill: 'forwards' });
      a.onfinish = function () { el.remove(); };
      Seq.later(500, function () { el.remove(); });
    });
    if (anim) {
      sfx('whoosh');
      root.querySelector('.lv-top').animate([{ transform: 'translateY(-60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: 80, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
      root.querySelector('.lv-stage').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 520, delay: 160, easing: 'ease-out', fill: 'backwards' });
      Array.prototype.forEach.call(root.querySelectorAll('.lv-opt, .lv-team'), function (el, i) {
        el.animate([{ transform: 'translateX(70px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 200 + i * 55, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
      });
    }
    return true;
  }
  function staticLayout(sc, open) {
    center.innerHTML = '';
    var root = buildLive(sc);
    root.classList.add('static');
    var img = artImg(sc.art, 'lv-art');
    if (img) root.querySelector('.lv-walk').appendChild(img);
    center.appendChild(root);
    fitSide(root);
    liveOpen(root, open, false);
    return root;
  }
  /* the live view of the next vote builds its corridor in idle time as soon as the scene is known */
  var LIVE_W = 1220, LIVE_H = 1080 - 84 - 56 - 156 - 64;
  function prewarmLive(sc) {
    var M = mapApi('prewarm');
    if (!sc || !M || !mapApi('live')) return;
    var mood = Live.moodNow(), cols = Live.teams().map(function (t) { return t.color; });
    safe(function () { M.prewarm(sc.id, LIVE_W, LIVE_H, { live: true, mood: mood, scale: SCALE, colors: cols, options: sc.options, leave: sc.leaveOption }); });
  }
  /* the resolve replay builds its corridor in idle time while people vote, so it starts without a long frame */
  function prewarmReplay(sc) {
    var M = mapApi('prewarm');
    if (!sc || !M) return;
    var mood = Live.moodNow();
    safe(function () { M.prewarm(sc.id, 1920, 1080 - 84 - 56, { replay: true, mood: mood, scale: SCALE, options: sc.options, leave: sc.leaveOption }); });
  }

  /* ---------------- voting */
  function goVoting() {
    var sc = scenarioNow();
    if (!sc) return;
    var dur = (S.settings.timer || 20) * 1000;
    S.vote = { duration: dur, endsAt: nowMs() + dur, remaining: dur, paused: false, openedAt: nowMs() };
    go('voting', 0, true);
  }
  function renderVoting(animate) {
    var sc = scenarioNow();
    if (!sc) { goDayZero(); return; }
    if (!S.vote) { var dur = (S.settings.timer || 20) * 1000; S.vote = { duration: dur, endsAt: nowMs() + dur, remaining: dur, paused: false, openedAt: nowMs() }; save(); }
    setFlipped(false); setFull(false);
    chrome(sc.index, scShort(sc));
    Board.syncFromGame(G()); Board.setVoting(true);
    Chat.rebuild(G()); if (!sc.isDay) Chat.ensureWeek(sc.week, false);
    Ticker.update();
    if (sc.isDay) A.ambient('dayzero'); else ambientWeek(sc.week);
    prewarmReplay(sc);
    if (liveLayout(sc, true, animate)) {
      setWide(true);
      Timer.start();
      renderOverride();
      return;
    }
    if (sc.isDay) {
      /* the days have no classic layout: the same strip and side panel, the day's art in place of the corridor */
      setWide(true); Live.destroy();
      staticLayout(sc, true);
      Timer.start();
      renderOverride();
      return;
    }
    setWide(false);
    Live.destroy();
    center.innerHTML = '';
    var cs = h('div', { class: 'cstage voting' + (Ovr.shown() ? ' ovr-on' : '') });
    center.appendChild(cs);
    var C2 = 2 * Math.PI * 48;
    var ring = h('div', { class: 'ring', html: '<svg viewBox="0 0 112 112"><circle class="trk" cx="56" cy="56" r="48" fill="none" stroke-width="8"/><circle class="prg" cx="56" cy="56" r="48" fill="none" stroke-width="8" stroke-linecap="butt" stroke-dasharray="' + C2.toFixed(2) + '" stroke-dashoffset="0"/></svg><div class="rnum"></div><div class="rpause">PAUSED</div>' });
    var head = h('div', { class: 'vhead' }, [
      h('div', { class: 'vhead-stamp' }, 'W' + sc.week),
      h('div', { class: 'vhead-title' }, [h('div', null, sc.title || ''), h('div', { class: 'vhead-hint' }, ui('votingHint'))]),
      ring
    ]);
    cs.appendChild(head);
    var grid = h('div', { class: 'opts' });
    (sc.options || []).forEach(function (o) {
      grid.appendChild(h('div', { class: 'opt', 'data-opt': o.id }, [
        h('div', { class: 'opt-letter' }, o.letter),
        h('div', { class: 'opt-label' }, o.label),
        o.visible ? h('div', { class: 'opt-vis' }, o.visible) : null,
        h('div', { class: 'opt-suit', html: suitSvg(o.suit) })
      ]));
    });
    cs.appendChild(grid);
    var lv = sc.leaveOption || {};
    cs.appendChild(h('div', { class: 'leave' }, [h('span', { class: 'leave-l' }, ui('leaveLine')), lv.visible ? h('span', { class: 'leave-v' }, lv.visible) : null]));
    fitOptions(grid);
    Timer.start();
    Murmur.start();
    renderOverride();
    if (animate && !RM()) {
      head.animate([{ transform: 'translateY(-40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.16,1,.3,1)' });
      Array.prototype.forEach.call(grid.children, function (el, i) {
        el.animate([{ transform: 'translateY(30px) scale(.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: 120 + i * 70, easing: 'cubic-bezier(.34,1.3,.64,1)', fill: 'backwards' });
      });
      sfx('whoosh');
    }
  }
  function fitOptions(grid) {
    Array.prototype.forEach.call(grid.querySelectorAll('.opt-label'), function (el) {
      var s = parseFloat(getComputedStyle(el).fontSize) || 36;
      for (var k = 0; k < 10 && (el.scrollHeight > el.clientHeight + 1); k++) { s -= 2; el.style.fontSize = s + 'px'; }
    });
  }

  /* ---------------- lock and resolve */
  function lockVotes() {
    if (S.phase !== 'voting' || !G()) return;
    var g = G(), en = E();
    Timer.stop(); Murmur.stop();
    Live.lock();
    var sc = scenarioNow();
    if (!sc) return;
    var before = {}, beforeOut = {};
    RING.forEach(function (id) { if (g.teams[id]) { before[id] = g.teams[id].shortlists; beforeOut[id] = g.teams[id].optedOut; } });
    var beforeOrder = safe(function () { return en.standings(g).map(function (s) { return s.teamId; }); }, RING.slice());
    var chatBefore = (g.chatLog || []).length;
    var trustBefore = g.trust;
    var res = safe(function () { return sc.isDay ? en.resolveDay(g) : en.resolveRound(g); }, null);
    if (!res) return;
    S.game = res.game || g;
    var after = {};
    RING.forEach(function (id) { if (S.game.teams[id]) after[id] = S.game.teams[id].shortlists; });
    S.lastRes = { week: sc.week, index: sc.index, title: sc.title, events: res.events || [], before: before, beforeOut: beforeOut, beforeOrder: beforeOrder, after: after, chatBefore: chatBefore, trustBefore: trustBefore, scene: { id: sc.id, options: sc.options, leaveOption: sc.leaveOption },
      isDay: !!sc.isDay, day: sc.day || 0, label: scWord(sc), short: scShort(sc) };
    S.vote = null; S.resolved = false;
    Overlay.closeTransient();
    S.phase = 'resolving'; S.sub = 0;
    save(); broadcast(true);
    Controls.sync();
    renderOverride();
    postLog(sc.isDay ? 'day' + sc.day : 'week', { game: S.game });
    var nsc = sc.isDay ? nextDay() : scenarioNow();
    if (nsc) { preload(nsc.art); prewarmLive(nsc); } else if (!sc.isDay) preload(art('dayzero'));
    var slam;
    Director.run([{ dur: 1150, play: function () {
      sfx('lock');
      slam = Slam.show(h('div', { class: 'slam lock' }, [h('div', { class: 'shutter top' }), h('div', { class: 'shutter bot' }), h('div', { class: 'slam-in', style: { position: 'relative' } }, h('div', { class: 'slam-t' }, ui('lockLine')))]));
      if (!RM()) {
        slam.querySelector('.shutter.top').animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 260, easing: 'cubic-bezier(.7,0,.84,0)' });
        slam.querySelector('.shutter.bot').animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 260, easing: 'cubic-bezier(.7,0,.84,0)' });
        slam.querySelector('.slam-t').animate([{ transform: 'scale(1.25)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 260, delay: 200, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
        Seq.later(250, function () { FX.shake(8, 300); });
      }
      Seq.later(900, function () { Slam.remove(slam, true); });
    }, settle: function () { Slam.remove(slam); } }], function () { renderResolving(true); });
  }

  var Dec = {
    els: {},
    build: function (parent, decisions) {
      this.els = {};
      var box = h('div', { class: 'decs' });
      var self = this;
      RING.forEach(function (id) {
        var d = decisions[id]; if (!d) return;
        var t = T(id);
        var leave = d.optionId === 'leave';
        var segs = [];
        var votes = d.votes || {}, total = d.total || 0;
        Object.keys(votes).sort(function (a, b) { return (votes[b] - votes[a]) || ((b === d.optionId) - (a === d.optionId)); }).forEach(function (oid) {
          if (votes[oid] > 0) segs.push(h('i', { class: oid === d.optionId ? 'win' : '', style: { flex: String(votes[oid]) } }));
        });
        var chosen = votes[d.optionId] || 0;
        var splitText = d.drift ? ui('noVotes') : (total > 0 ? fill(ui('voteSplit'), { n: chosen, m: total }) : (d.override ? ui('presenterCall') : ui('noVotes')));
        var badges = [];
        if (d.tieBreak) badges.push(ui('coinToss'));
        if (d.drift) badges.push(ui('drifted'));
        if (d.override && total > 0) badges.push(ui('presenterCall'));
        var el = h('div', { class: 'dec pending' + (leave ? ' left' : ''), style: { background: leave ? 'transparent' : t.dark, borderColor: leave ? 'rgba(255,255,255,.3)' : hexA(t.color, 0.45) } }, [
          h('div', { class: 'dec-team' }, [glyphEl(id), h('div', { class: 'n' }, [shapeEl(id), t.name])]),
          h('div', { class: 'dec-letter', style: { color: d.drift ? 'var(--fg-3)' : t.color } }, leave ? 'L' : (d.letter && d.letter !== '-' ? d.letter : '·')),
          h('div', { class: 'dec-body' }, [
            h('div', { class: 'dec-label' }, d.label || ''),
            h('div', { class: 'dec-split', style: { color: t.color } }, [segs.length ? h('div', { class: 'split' }, segs) : null, h('span', { style: { color: 'var(--fg-2)' } }, splitText)])
          ]),
          badges.length ? h('div', { class: 'badges' }, badges.map(function (b) { return h('span', { class: 'badge' }, b); })) : null
        ]);
        box.appendChild(el);
        self.els[id] = el;
      });
      parent.appendChild(box);
      Array.prototype.forEach.call(box.querySelectorAll('.dec-label'), function (el) {
        var s = 34;
        for (var k = 0; k < 6 && el.scrollHeight > el.clientHeight + 1; k++) { s -= 2; el.style.fontSize = s + 'px'; }
      });
    },
    reveal: function (id, animate) {
      var el = this.els[id];
      if (!el || !el.classList.contains('pending')) return;
      el.classList.remove('pending');
      if (animate && !RM()) {
        sfx('cardFlip');
        el.animate([{ transform: 'rotateX(-88deg)', opacity: 0.2 }, { transform: 'rotateX(10deg)', opacity: 1, offset: 0.65 }, { transform: 'rotateX(0deg)', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }
  };
  function hexA(hex, a) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return 'rgba(255,255,255,' + a + ')';
    var n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function renderResolving(animate) {
    var R = S.lastRes, g = G();
    if (!R || !g) { goWeek(); return; }
    setFlipped(false); setFull(false);
    Overlay.closeTransient();
    Murmur.stop();
    Live.destroy(); setWide(false);
    chrome(R.index, R.isDay ? fill(ui('afterDay'), { n: R.day }) : fill(ui('afterWeek'), { n: R.week }));
    Board.setVoting(false);
    Ticker.update();
    if (R.isDay) A.ambient('dayzero'); else ambientWeek(R.week);
    center.innerHTML = '';
    var cs = h('div', { class: 'cstage' + (R.isDay ? ' day' : '') });
    center.appendChild(cs);
    cs.appendChild(h('div', { class: 'rhead' }, [h('span', { class: 'rhead-week' }, R.label || (ui('weekWord') + ' ' + R.week)), h('span', { class: 'rhead-title' }, R.title || '')]));
    var dec = R.events.filter(function (e) { return e.type === 'decisions'; })[0];
    Dec.build(cs, dec ? dec.decisions : {});
    var finish = function () {
      S.resolved = true; save(); broadcast();
      Board.syncFromGame(g);
      Ticker.update();
      var nextSc = R.isDay ? nextDay() : scenarioNow();
      var nextLabel = R.isDay ? (nextSc ? fill(ui('nextDay'), { n: nextSc.day }) : ui('toFlip')) : (nextSc ? fill(ui('nextWeek'), { n: nextSc.week }) : ui('toDayZero'));
      setHint(cs, kbdHint(nextLabel));
      $('.hint', cs) && $('.hint', cs).classList.add('pulse');
    };
    if (R.isDay) DaySlots.build(cs, R);
    if (!animate || S.resolved) {
      Object.keys(Dec.els).forEach(function (id) { Dec.reveal(id, false); });
      if (R.isDay) DaySlots.settleAll(R);
      Board.syncFromGame(g);
      Chat.rebuild(g);
      finish();
      return;
    }
    var chatEvents = R.events.filter(function (e) { return e.type === 'chat'; }).length;
    Chat.rebuild(g, chatEvents);
    if (!R.isDay) Chat.ensureWeek(R.week, false);
    Board.snap(R.before, R.beforeOut, R.beforeOrder);
    var beatsR = resolveBeats(R, cs);
    var walkOn = beatsR.length && beatsR[0].fixed === true;
    Director.run(beatsR, finish, { maxTotal: walkOn ? 28500 : 24000, minSpeed: 0.55 });
  }

  /* the walk spans the whole stage between the top bar and the ticker: walk.js fits the corridor to the width,
     so the full 1920 px makes the figures about 1.8 times larger than the centre column would */
  function walkBeat(R, ev0, parent) {
    var M = mapApi('replay');
    if (!M || !ev0 || !R.scene || !parent) return null;
    var wrap = null, inst = null, gone = false;
    function destroy() {
      if (gone) return; gone = true;
      if (walkKill === destroy) walkKill = null;
      if (inst && typeof inst.destroy === 'function') safe(function () { inst.destroy(); });
      inst = null;
      if (wrap) wrap.remove();
    }
    /* fixed length, so the speed-up never cuts the walk short; onDone ends it early, 5.4 s is the cap */
    var beat = { dur: 5400, fixed: true, play: function () {
      var teams = RING.filter(function (id) { return ev0.decisions[id]; }).map(function (id) { var t = T(id); return { id: id, name: t.name, color: t.color, optionId: ev0.decisions[id].optionId }; });
      if (walkKill) walkKill();
      wrap = h('div', { class: 'walk-wrap' });
      ($('#face-board') || parent).appendChild(wrap);
      walkKill = destroy;
      var mood = safe(function () { return E().trustBand ? E().trustBand(R.trustBefore !== undefined ? R.trustBefore : G().trust) : 'mid'; }, 'mid');
      inst = safe(function () {
        return M.replay(wrap, { sceneId: R.scene.id, options: R.scene.options, leave: R.scene.leaveOption, mood: mood, friendName: null, teams: teams, duration: 4500, reducedMotion: RM(), onDone: function () { Seq.later(180, function () { Director.advance(beat); }); } });
      }, null);
      /* replay failed outright: no dead air, go straight to the effects */
      if (!inst && !wrap.firstChild) { destroy(); Seq.later(0, function () { Director.advance(beat); }); return; }
      if (!RM()) wrap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    }, settle: function (skipped) {
      if (skipped || RM() || !wrap) { destroy(); return; }
      var w = wrap;
      var an = w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-in', fill: 'forwards' });
      an.onfinish = destroy;
      Seq.later(400, destroy);
    } };
    return beat;
  }
  function resolveBeats(R, parent) {
    var beats = [];
    var vals = Object.assign({}, R.before);
    var ev0 = R.events.filter(function (e) { return e.type === 'decisions'; })[0];
    var meltdown = R.events.some(function (e) { return e.type === 'combo' && e.id === 'meltdown'; });
    var wb = walkBeat(R, ev0, parent);
    if (wb) beats.push(wb);
    if (ev0) RING.forEach(function (id) {
      if (!ev0.decisions[id]) return;
      beats.push({ dur: wb ? 420 : 640, play: function () { Dec.reveal(id, true); }, settle: function () { Dec.reveal(id, false); } });
    });
    beats.push({ dur: 420 });
    R.events.forEach(function (ev, idx) {
      var key = 'e' + idx;
      if (ev.type === 'combo') beats.push(comboBeat(ev));
      else if (ev.type === 'effect' && ev.kind === 'gain') {
        vals[ev.team] = (vals[ev.team] || 0) + (ev.amount || 0);
        var vg = vals[ev.team];
        beats.push({ dur: 900, play: function () { effGain(ev, vg); }, settle: function () { Board.setNum(ev.team, vg); } });
      } else if (ev.type === 'effect' && ev.kind === 'hit') {
        vals[ev.to] = (vals[ev.to] || 0) + (ev.amount || 0);
        var vh = vals[ev.to];
        beats.push({ dur: 1250, play: function () { effHit(ev, vh); }, settle: function () { Board.setNum(ev.to, vh); } });
      } else if (ev.type === 'effect' && ev.kind === 'gift') {
        vals[ev.to] = (vals[ev.to] || 0) + (ev.amount || 0);
        var vf = vals[ev.to];
        beats.push({ dur: 1300, play: function () { effGift(ev, vf); }, settle: function () { Board.setNum(ev.to, vf); } });
      } else if (ev.type === 'effect' && ev.kind === 'leave') {
        beats.push({ dur: 2000, play: function () { effLeave(ev); }, settle: function () { Board.setOut(ev.team, true); } });
      } else if (ev.type === 'chat') {
        beats.push({ dur: 820, play: function () { Chat.say(ev, key, { burst: meltdown && ev.tone === 'hostile' }); }, settle: function () { Chat.ensure(ev, key); } });
      } else if (ev.type === 'standings') {
        beats.push({ dur: 1150, play: function () { Board.setOrder(ev.order); sfx('whoosh'); }, settle: function () { Board.setOrder(ev.order); } });
      } else if (ev.type === 'effect' && ev.kind === 'day') {
        beats.push({ dur: 760, play: function () { dayEffect(ev, true); }, settle: function () { dayEffect(ev, false); } });
      } else if (ev.type === 'dayslots') {
        var nSl = (ev.lit || []).length + (ev.dark || []).length;
        beats.push({ dur: 500 + nSl * 190, play: function () { DaySlots.light(ev, true); }, settle: function () { DaySlots.light(ev, false); } });
      } else if (ev.type === 'dayoffer') {
        beats.push({ dur: 1500, play: function () { DaySlots.offer(ev, true); }, settle: function () { DaySlots.offer(ev, false); } });
      } else if (ev.type === 'public') {
        beats.push({ dur: 700, play: function () { News.push(ev); }, settle: function () { News.push(ev); } });
      }
    });
    return beats;
  }

  function dayEffect(ev, animate) {
    var card = Dec.els[ev.team];
    if (!card || card.querySelector('.dec-eff')) return;
    var body = card.querySelector('.dec-body') || card;
    var parts = [ev.label || ''];
    if (ev.ctc) parts.push(fill(ui('effCtc'), { n: ev.ctc }));
    if (ev.help) parts.push(fill(ev.help === 1 ? ui('effHelpOne') : ui('effHelpMany'), { n: ev.help }));
    var line = h('div', { class: 'dec-eff', style: { color: T(ev.team).color } }, parts.filter(Boolean).join(', '));
    body.appendChild(line);
    card.classList.add('has-eff');
    if (!animate || RM()) return;
    sfx('notify', { team: ev.team, volume: 0.5 });
    line.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' });
    if (ev.help) Board.glow(ev.team, 'rgba(232,196,105,.3)');
  }
  /* Day 1 and Day 2 results: the day's firms (a small Day Zero), then the offers to unplaced teams */
  var DaySlots = {
    els: {}, box: null, offered: {},
    build: function (parent, R) {
      this.els = {}; this.offered = {};
      var ev = (R.events || []).filter(function (e) { return e.type === 'dayslots'; })[0];
      this.box = null;
      if (!ev) return;
      var self = this;
      var back = ev.returned || [];
      var tiles = (ev.lit || []).map(function (f) { return { firm: f, lit: true }; }).concat((ev.dark || []).map(function (f) { return { firm: f, lit: false }; }));
      var grid = h('div', { class: 'dslots-grid' }, tiles.map(function (tl) {
        var came = back.indexOf(tl.firm) !== -1;
        var el = h('div', { class: 'slot small' + (came ? ' back' : '') }, [h('div', { class: 'sf' }, tl.firm), h('div', { class: 'sd' }, tl.lit ? (came ? ui('dayReturnedLabel') : '') : ui('slotsDarkLabel'))]);
        self.els[tl.firm] = { el: el, lit: tl.lit };
        return el;
      }));
      var anyOffer = (R.events || []).some(function (e) { return e.type === 'dayoffer' && (e.n || 0) > 0; });
      var hadSitting = (R.events || []).some(function (e) { return e.type === 'dayoffer'; });
      this.none = hadSitting && !anyOffer ? h('div', { class: 'dslots-none' }, ui('dayNoneLine')) : null;
      grid.style.setProperty('--n', String(Math.min(6, Math.max(1, tiles.length))));
      this.box = h('div', { class: 'dslots' }, [h('div', { class: 'dslots-k' }, ui('daySlotsLabel')), grid, this.none]);
      parent.appendChild(this.box);
      fitFirms(grid);
    },
    light: function (ev, animate) {
      var self = this, list = (ev.lit || []).map(function (f) { return [f, true]; }).concat((ev.dark || []).map(function (f) { return [f, false]; }));
      if (this.box) this.box.classList.add('on');
      list.forEach(function (p, i) {
        var o = self.els[p[0]];
        if (!o) return;
        var go = function () {
          o.el.classList.add(p[1] ? 'lit' : 'dark');
          if (animate && !RM()) {
            sfx(p[1] ? 'slot' : 'slotDark', { i: Math.min(12, i) });
            o.el.animate([{ transform: 'scale(.9)', opacity: 0.4 }, { transform: 'scale(1.05)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.34,1.4,.64,1)' });
          }
        };
        if (animate && !RM()) Seq.later(200 + i * 170, go); else go();
      });
    },
    offer: function (ev, animate) {
      var id = ev.team, t = T(id), n = ev.n || 0;
      if (this.offered[id + ':' + (ev.firms || []).join(',')]) return;
      this.offered[id + ':' + (ev.firms || []).join(',')] = true;
      var self = this;
      var card = Dec.els[id];
      if (n <= 0) {
        this.outcome(card, h('div', { class: 'dec-offer none' }, ui('noOffer')), animate);
        if (this.none) this.none.classList.add('on');
        if (animate && !RM()) sfx('slotDark', { i: 0 });
        return;
      }
      (ev.firms || []).forEach(function (f) { var o = self.els[f]; if (o) { o.el.classList.add('taken'); o.el.style.setProperty('--tc', t.color); o.el.classList.add('to'); } });
      this.outcome(card, h('div', { class: 'dec-offer', style: { color: t.color } }, fill(n === 1 ? ui('offerFloat') : ui('offersFloat'), { n: n }) + (ev.ctc ? ', ' + ev.ctc : '')), animate);
      if (!animate || RM()) return;
      sfx('offer', { team: id });
      var p = rowPoint(id, 'num');
      if (ev.placed) Board.glow(id, 'rgba(232,196,105,.6)'); else Board.glow(id, 'rgba(232,196,105,.4)');
      Board.pop(id, 1.15);
      FX.burst(p.x, p.y, '#E8C469', 16, { dist: 160, size: 1.2, white: true });
      FX.float(p.x - 60, p.y - 70, fill(n === 1 ? ui('offerFloat') : ui('offersFloat'), { n: n }), '#E8C469', { size: 54 });
      if (card) card.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    },
    outcome: function (card, line, animate) {
      if (!card || card.querySelector('.dec-offer')) return;
      (card.querySelector('.dec-body') || card).appendChild(line);
      card.classList.add('has-offer');
      if (animate && !RM()) line.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' });
    },
    settleAll: function (R) {
      var self = this;
      (R.events || []).forEach(function (ev) { if (ev.type === 'dayslots') self.light(ev, false); else if (ev.type === 'dayoffer') self.offer(ev, false); });
    }
  };

  function comboBeat(ev) {
    var kind = ev.id === 'meltdown' ? 'meltdown' : (ev.id === 'pact' ? 'pact' : (ev.id === 'grind' ? 'grind' : (ev.id === 'shield' ? 'shield' : 'covered')));
    var dur = kind === 'meltdown' || kind === 'pact' ? 3100 : 2600;
    var el, wash;
    return {
      dur: dur,
      play: function () {
        el = Banner.show(kind, ev.title || '', ev.text || '');
        sfx(kind === 'meltdown' ? 'meltdown' : (kind === 'pact' ? 'pact' : 'combo'));
        if (kind === 'meltdown') {
          FX.shake(16, 700);
          var chat = $('#chat'); chat.classList.remove('shaking'); void chat.offsetWidth; chat.classList.add('shaking');
          Chat.typing(null, 2400, 7);
          wash = h('div', { class: 'redwash' }); faceBoard.appendChild(wash);
          wash.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0.6, offset: 0.6 }, { opacity: 0 }], { duration: dur, easing: 'ease-out', fill: 'forwards' });
        }
        if (kind === 'pact') {
          wash = h('div', { class: 'goldwash' }); faceBoard.appendChild(wash);
          wash.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0.85, offset: 0.7 }, { opacity: 0 }], { duration: dur, easing: 'ease-out', fill: 'forwards' });
          RING.forEach(function (id, i) { if (!Board.out[id]) Seq.later(300 + i * 120, function () { Board.glow(id, 'rgba(232,196,105,.5)'); }); });
          var b = { x: 960, y: 520 };
          FX.burst(b.x, b.y, '#E8C469', 26, { dist: 520, dur: 1200, size: 1.3, white: true });
        }
        if (kind === 'grind' || kind === 'covered' || kind === 'shield') FX.shake(3, 240);
        Seq.later(dur - 300, function () { Banner.hide(el, true); });
      },
      settle: function () { Banner.hide(el); if (wash) wash.remove(); $('#chat').classList.remove('shaking'); }
    };
  }
  function effGain(ev, v) {
    var amt = ev.amount || 0, id = ev.team, t = T(id);
    Board.countTo(id, v, 460);
    var p = rowPoint(id, 'num');
    if (amt > 0) {
      sfx(amt >= 3 ? 'bigGain' : 'gain', { amount: Math.min(2, amt), team: id });
      Board.pop(id, amt >= 3 ? 1.34 : 1.2);
      FX.burst(p.x, p.y, t.color, amt >= 3 ? 18 : 10, { dist: amt >= 3 ? 170 : 120, size: amt >= 3 ? 1.3 : 1 });
      FX.float(p.x - 30, p.y - 64, '+' + amt, t.color, { size: amt >= 3 ? 86 : 70 });
    } else if (amt < 0) {
      sfx('loss');
      Board.dip(id);
      FX.float(p.x - 30, p.y - 64, MINUS + Math.abs(amt), '#AAB3BF');
    } else {
      sfx('gain');
      FX.float(p.x - 30, p.y - 64, '+0', '#747E8C', { size: 56 });
    }
  }
  function effHit(ev, v) {
    var a = rowPoint(ev.from, 'left'), b = rowPoint(ev.to, 'left');
    var color = T(ev.from).color;
    FX.strike(a, b, color, function () {
      var p = rowPoint(ev.to, 'num');
      if ((ev.amount || 0) < 0) {
        sfx('hit', { team: ev.to });
        Board.impact(ev.to);
        Board.countTo(ev.to, v, 380);
        FX.ring(b, '#ffffff', { scale: 1.7 });
        FX.burst(b.x, b.y, '#FF5A4F', 12, { dist: 140, angle: Math.PI, spread: Math.PI * 1.2 });
        FX.float(p.x - 30, p.y - 64, MINUS + Math.abs(ev.amount), '#FF5A4F', { size: 84 });
        FX.shake(11, 420);
      } else {
        sfx('loss');
        FX.ring(b, '#ffffff', { scale: 2.4, dur: 600 });
        FX.float(p.x - 40, p.y - 64, ui('blocked'), '#ECEFF3', { size: 46 });
      }
    });
  }
  function effGift(ev, v) {
    var a = rowPoint(ev.from, 'left'), b = rowPoint(ev.to, 'left');
    sfx('gift', { team: ev.to });
    FX.trail(a, b, T(ev.from).color, function () {
      var p = rowPoint(ev.to, 'num');
      Board.countTo(ev.to, v, 700);
      Board.glow(ev.to, hexA(T(ev.from).color, 0.28));
      Board.pop(ev.to, 1.12);
      if ((ev.amount || 0) > 0) FX.float(p.x - 30, p.y - 64, '+' + ev.amount, T(ev.from).color, { size: 64 });
    });
  }
  function effLeave(ev) {
    var r = Board.rows[ev.team];
    sfx('leave');
    if (!RM()) r.inner.animate([{ opacity: 1 }, { opacity: 0.2, offset: 0.15 }, { opacity: 1, offset: 0.25 }, { opacity: 0.1, offset: 0.45 }, { opacity: 0.8, offset: 0.55 }, { opacity: 0.3, offset: 0.8 }, { opacity: 1 }], { duration: 760, easing: 'steps(1, end)' });
    Seq.later(700, function () {
      sfx('glitch');
      Board.setOut(ev.team, true, true);
      FX.shake(6, 300);
    });
  }

  /* ---------------- Day Zero */
  function goDayZero() {
    var g = G(); if (!g) return;
    if (!S.dz) {
      var d = safe(function () { return E().dayZero(g); }, null);
      if (!d) return;
      S.game = d.game || g; S.dz = d.result;
      postLog('dayzero', { game: S.game });
    }
    go('dayzero', 0, true);
    var d1 = nextDay();
    if (d1) { preload(d1.art); prewarmLive(d1); }
  }
  function dzTiles(R) {
    var lit = R.litFirms || [], dark = R.darkFirms || [], bonus = R.bonusFirms || [];
    var tiles = [];
    lit.forEach(function (f) { tiles.push({ firm: f, state: bonus.indexOf(f) !== -1 ? 'bonus' : 'lit' }); });
    dark.forEach(function (f) { tiles.push({ firm: f, state: 'dark' }); });
    return tiles;
  }
  function dzCountHtml(R, litSoFar) {
    var expected = R.expected || 10;
    if ((R.bonusFirmsCount || 0) > 0 && litSoFar > expected) return '<span class="num">' + litSoFar + '</span><small> ' + esc(fill(ui('newFirms'), { n: litSoFar - expected })) + '</small>';
    return '<span class="num">' + litSoFar + '</span><small> / ' + expected + '</small>';
  }
  function renderDayZero(animate) {
    var R = S.dz, g = G();
    if (!R || !g) { goWeek(); return; }
    setFlipped(false); setFull(true);
    Overlay.closeTransient(); Murmur.stop();
    chrome(roundsTotal(), ui('finalBoard'));
    Board.syncFromGame(g); Chat.rebuild(g);
    A.ambient('dayzero');
    full.innerHTML = '';
    var tiles = dzTiles(R);
    var cols = Math.max(5, Math.ceil(tiles.length / 2));
    var scr = h('div', { class: 'dz' }, [artImg(art('dayzero'), 'dz-art'), h('div', { class: 'dz-shade' })]);
    var dawn = h('div', { class: 'dz-dawn' });
    var countV = h('div', { class: 'v' });
    var head = h('div', { class: 'dz-head' }, [
      h('div', { style: { display: 'flex', alignItems: 'flex-end' } }, [h('div', { class: 'dz-title' }, ui('dayZeroTitle')), h('div', { class: 'dz-time' }, ui('dayZeroTime'))]),
      h('div', { class: 'dz-count' }, [h('div', { class: 'k' }, ui('slotsLabel')), countV])
    ]);
    var grid = h('div', { class: 'slots', style: { gridTemplateColumns: 'repeat(' + cols + ', 1fr)' } });
    var tileEls = tiles.map(function (tl) {
      var el = h('div', { class: 'slot' }, [h('div', { class: 'sf' }, tl.firm), h('div', { class: 'sd' }, tl.state === 'dark' ? ui('slotsDarkLabel') : (tl.state === 'bonus' ? ui('newFirm') : ''))]);
      grid.appendChild(el);
      return el;
    });
    Seq.later(0, function () { fitFirms(grid); });
    var teamsBox = h('div', { class: 'dz-teams' });
    var cols4 = {};
    RING.forEach(function (id) {
      var t = T(id), out = g.teams[id] && g.teams[id].optedOut;
      var n = h('div', { class: 'dzt-n num', style: { color: t.color } }, '0');
      var lab = h('div', { class: 'dzt-l' }, ui('offersLabel'));
      var ctc = h('div', { class: 'dzt-c' }, '');
      var col = h('div', { class: 'dzt' + (out ? ' out' : ''), 'data-team': id }, [h('div', { class: 'dzt-h' }, [glyphEl(id), h('div', { class: 'n' }, t.name)]), n, lab, ctc]);
      teamsBox.appendChild(col);
      cols4[id] = { col: col, n: n, ctc: ctc, lab: lab, count: 0 };
      if (out) { n.className = 'dzt-n glitch'; n.setAttribute('data-text', 'OUT'); n.textContent = 'OUT'; n.style.color = ''; lab.textContent = fill(ui('leftWeek'), { n: g.teams[id].leftWeek || '' }); }
    });
    add(scr, [dawn, head, grid, teamsBox]);
    full.appendChild(scr);
    var evs = R.events || [];
    var chats = evs.filter(function (e) { return e.type === 'chat'; });
    var tail = R.winner && chats.length ? chats[chats.length - 1] : null;
    var early = tail ? chats.slice(0, -1) : chats;
    var winEv = evs.filter(function (e) { return e.type === 'winner'; })[0] || { team: R.winner, line: R.winner ? fill(ui('winnerLine'), { team: T(R.winner).name }) : ui('noWinnerLine') };
    var offerEvs = evs.filter(function (e) { return e.type === 'offer'; });

    function setTile(i, final) {
      var tl = tiles[i], el = tileEls[i];
      el.classList.remove('lit', 'dark', 'bonus');
      el.classList.add(tl.state === 'dark' ? 'dark' : 'lit');
      if (tl.state === 'bonus') el.classList.add('bonus');
    }
    function setCount(n) { countV.innerHTML = dzCountHtml(R, n); }
    function finalTeams() {
      RING.forEach(function (id) {
        var c = cols4[id];
        if (g.teams[id] && g.teams[id].optedOut) return;
        c.count = (R.offers && R.offers[id]) || 0;
        c.n.textContent = String(c.count);
        c.lab.textContent = c.count === 1 ? ui('offerOne') : ui('offersLabel');
        c.ctc.textContent = R.ctc && R.ctc[id] ? fill(ui('bestCtc'), { ctc: R.ctc[id] }) : '';
      });
      var taken = {};
      (R.offerList || []).forEach(function (o) { taken[o.firm] = true; });
      tiles.forEach(function (tl, i) { if (tl.state !== 'dark' && !taken[tl.firm]) tileEls[i].classList.add('taken'); });
    }
    var winEl = null;
    function showWinner(animateIt) {
      var wt = winEv.team ? T(winEv.team) : null;
      var sub = wt && R.offers ? fill(ui('winnerSub'), { n: R.offers[winEv.team] || 0, ctc: (R.ctc && R.ctc[winEv.team]) || '' }) : '';
      winEl = Banner.show('winner', winEv.line || '', sub, { style: { background: wt ? wt.color : '#ECEFF3', top: '268px', height: '270px' } });
      if (winEv.team) cols4[winEv.team].col.classList.add('win');
      if (animateIt) {
        sfx('fanfare');
        if (wt) {
          FX.burst(960, 400, wt.color, 40, { dist: 700, dur: 1500, size: 1.5, gravity: 260, white: true });
          Seq.later(220, function () { FX.burst(520, 420, wt.color, 18, { dist: 380, dur: 1300, size: 1.2, gravity: 220 }); FX.burst(1400, 420, wt.color, 18, { dist: 380, dur: 1300, size: 1.2, gravity: 220 }); });
          FX.shake(6, 360);
        }
      }
    }
    function finalState() {
      dawn.style.opacity = '1';
      tiles.forEach(function (tl, i) { setTile(i, true); });
      setCount(R.slots);
      finalTeams();
      if (!winEl || !winEl.isConnected) { Banner.clearAll(); showWinner(false); }
      Notif.clear();
      S.sub = 1; save();
      var dn = nextDay();
      setHint(full.querySelector('.dz') || full, kbdHint(dn ? fill(ui('nextDay'), { n: dn.day }) : ui('toFlip')));
    }
    setCount(0);
    if (!animate || S.sub >= 1 || RM()) { finalState(); if (RM() && animate) { sfx('fanfare'); } return; }

    var beats = [];
    beats.push({ dur: 1700, play: function () {
      sfx('dayzeroIntro');
      dawn.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 3000, easing: 'ease-out', fill: 'forwards' });
      head.firstChild.animate([{ opacity: 0, transform: 'translateY(40px)' }, { opacity: 1, transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)' });
      if (early[0]) Seq.later(900, function () { Notif.show(early[0]); });
    }, settle: function () { dawn.style.opacity = '1'; } });
    var litSoFar = 0;
    tiles.forEach(function (tl, i) {
      var isDark = tl.state === 'dark';
      if (!isDark) litSoFar++;
      var cnt = litSoFar;
      beats.push({ dur: isDark ? 560 : (tl.state === 'bonus' ? 420 : 230), play: function () {
        var el = tileEls[i];
        if (isDark) {
          sfx('slotDark');
          el.animate([{ opacity: 1 }, { opacity: 0.4, offset: 0.2 }, { opacity: 1, offset: 0.35 }, { opacity: 0.5, offset: 0.6 }, { opacity: 1 }], { duration: 520, easing: 'steps(1,end)' });
          setTile(i);
        } else {
          sfx('slot', { i: Math.min(12, i) });
          setTile(i);
          setCount(cnt);
          el.animate([{ transform: 'scale(.92)', opacity: 0.3 }, { transform: 'scale(1.03)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.34,1.56,.64,1)' });
          if (tl.state === 'bonus') { var r = stageRect(el); FX.burst(r.x + r.w / 2, r.y + r.h / 2, '#E8C469', 10, { dist: 90 }); }
        }
      }, settle: function () { setTile(i); if (!isDark) setCount(cnt); } });
    });
    early.slice(1).forEach(function (c) { beats.push({ dur: 700, play: function () { Notif.show(c); } }); });
    var firmIndex = {};
    tiles.forEach(function (tl, i) { firmIndex[tl.firm] = i; });
    offerEvs.forEach(function (oe) {
      var id = oe.team, c = cols4[id];
      if (!c) return;
      if (oe.optedOut || (g.teams[id] && g.teams[id].optedOut)) {
        beats.push({ dur: 900, play: function () { sfx('glitch'); c.n.classList.add('hard'); Seq.later(800, function () { c.n.classList.remove('hard'); }); } });
        return;
      }
      var firms = oe.firms && oe.firms.length ? oe.firms : [];
      if (!firms.length && oe.n > 0) for (var k = 0; k < oe.n; k++) firms.push('');
      if (!firms.length) {
        beats.push({ dur: 700, play: function () { sfx('loss'); c.col.animate([{ opacity: 1 }, { opacity: 0.5 }, { opacity: 1 }], { duration: 500 }); c.lab.textContent = ui('offersLabel'); } });
        return;
      }
      firms.forEach(function (firm, k) {
        var ctcNow = k === 0 ? oe.ctc : null;
        beats.push({ dur: 520, play: function () {
          var from = tileEls[firmIndex[firm]] ? stageRect(tileEls[firmIndex[firm]]) : { x: 860, y: 300, w: 200, h: 100 };
          var to = stageRect(c.n);
          var card = FX.add(h('div', { class: 'note-card' }, [
            h('div', { class: 'ic', style: { background: T(id).color } }, initials(firm || T(id).name)),
            h('div', { class: 't1' }, firm || T(id).name),
            h('div', { class: 't2' }, T(id).name + (ctcNow ? ' · ' + ctcNow : ''))
          ]));
          var x0 = from.x + from.w / 2 - 200, y0 = from.y + from.h / 2 - 44, x1 = to.x + 10, y1 = to.y + 10;
          var an = card.animate([
            { transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(.7)', opacity: 0 },
            { transform: 'translate(' + x0 + 'px,' + (y0 - 30) + 'px) scale(1)', opacity: 1, offset: 0.25 },
            { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.5)', opacity: 0.9, offset: 0.92 },
            { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.3)', opacity: 0 }
          ], { duration: RM() ? 200 : 760, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' });
          an.onfinish = function () { card.remove(); };
          Seq.later(RM() ? 180 : 620, function () {
            c.count++;
            c.n.textContent = String(c.count);
            c.lab.textContent = c.count === 1 ? ui('offerOne') : ui('offersLabel');
            if (ctcNow) c.ctc.textContent = fill(ui('bestCtc'), { ctc: ctcNow });
            sfx('offer');
            if (!RM()) c.n.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
            var ti = tileEls[firmIndex[firm]]; if (ti) ti.classList.add('taken');
          });
        }, settle: function () {} });
      });
      beats.push({ dur: 240 });
    });
    beats.push({ dur: 3400, play: function () { finalTeams(); showWinner(true); if (tail) Seq.later(1600, function () { Notif.show(tail); }); } });
    Director.run(beats, finalState, { maxTotal: 30000, minSpeed: 0.6 });
  }
  function initials(s) { var w = String(s || '').replace(/[^A-Za-z0-9& ]/g, '').split(/\s+/).filter(function (x) { return x && x !== '&'; }); return ((w[0] || '?').charAt(0) + (w[1] ? w[1].charAt(0) : '')).toUpperCase(); }

  var Notif = {
    els: [],
    show: function (line) {
      var el = h('div', { class: 'dz-notif' }, [
        h('div', { class: 'dn-ic', html: '' }),
        h('div', { class: 'dn-b' }, [h('div', { class: 'dn-t' }, ui('chatTitle')), h('div', { class: 'dn-m', html: (line.tone === 'system' ? '' : '<b>' + esc(line.sender || '') + ':</b> ') + highlightTeams(line.text) })])
      ]);
      overlays.appendChild(el);
      this.els.push(el);
      sfx('notify');
      if (!RM()) el.animate([{ transform: 'translate(-50%, 170px)' }, { transform: 'translate(-50%, -8px)', offset: 0.7 }, { transform: 'translate(-50%, 0)' }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' });
      var self = this;
      setTimeout(function () {
        if (!el.isConnected) return;
        var an = el.animate([{ transform: 'translate(-50%, 0)', opacity: 1 }, { transform: 'translate(-50%, 170px)', opacity: 0 }], { duration: 360, easing: 'cubic-bezier(.7,0,.84,0)', fill: 'forwards' });
        an.onfinish = function () { el.remove(); self.els = self.els.filter(function (x) { return x !== el; }); };
      }, 3000);
    },
    clear: function () { this.els.forEach(function (el) { el.remove(); }); this.els = []; }
  };

  /* ---------------- the flip */
  function goFlip() {
    var g = G(); if (!g) return;
    if (!S.rev) S.rev = safe(function () { return E().reveal(g); }, null);
    if (!S.rev) return;
    S.stage = 'end';
    (S.rev.teams || []).forEach(function (td) { preload(td.epilogue && td.epilogue.art); });
    go('flip', 0, true);
  }
  function renderFlip(animate) {
    if (S.sub === 0 && !animate) S.sub = 1;
    if (S.sub === 0) {
      setFlipped(false); setFull(false);
      Overlay.closeTransient(); Notif.clear();
      chrome(roundsTotal(), ui('finalBoard'));
      Board.syncFromGame(G()); Chat.rebuild(G());
      Ticker.update();
      center.innerHTML = '';
      var lead = h('div', { class: 'fliplead' }, [h('div', { class: 'fliplead-t' }, ui('flipLead'))]);
      center.appendChild(lead);
      A.ambient(0);
      Director.run([
        { dur: 1100, play: function () { lead.firstChild.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 1000, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }); } },
        { dur: 1800, play: function () { sfx('heartbeat'); } },
        { dur: RM() ? 300 : 1550, play: function () {
          Life.build(1, false, true);
          sfx('flip');
          A.ambient('warm');
          if (RM()) { setFlipped(true); return; }
          world.classList.add('flipping');
          stage.classList.add('life-on');
        }, settle: function () { setFlipped(true); } }
      ], function () {
        S.sub = 1; save(); broadcast(true);
        sfx('warm');
        Life.play(1);
      });
      return;
    }
    setFlipped(true);
    A.ambient('warm');
    Life.build(S.sub, animate);
    if (animate) Life.play(S.sub); else { Life.final(S.sub); lifeHint(); }
  }
  function flipNext() {
    if (S.sub < 1) return;
    /* step 8, after the cards: the endings tree; Space settles its reveal, then moves on */
    if (S.sub === 8 && Endings.running) { Endings.settle(); return; }
    if (S.sub === 7 && Endings.ok()) { S.sub = 8; save(); broadcast(); Life.advance(7, 8); return; }
    if (S.sub >= 7) { goArgue(); return; }
    var prev = S.sub;
    S.sub++;
    save(); broadcast();
    Life.advance(prev, S.sub);
  }

  /* ---------------- THE LIFE screens */
  function sNum(i, k) { return prng(hash('dz' + i + ':' + k)); }
  function wobblePath(pts, seed, amp) {
    var r = prng(seed), d = 'M' + pts[0].x.toFixed(1) + ',' + pts[0].y.toFixed(1);
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len, ny = dx / len;
      var j1 = (r() - 0.5) * 2 * amp, j2 = (r() - 0.5) * 2 * amp;
      var c1 = { x: a.x + dx / 3 + nx * j1, y: a.y + dy / 3 + ny * j1 };
      var c2 = { x: a.x + 2 * dx / 3 + nx * j2, y: a.y + 2 * dy / 3 + ny * j2 };
      d += ' C' + c1.x.toFixed(1) + ',' + c1.y.toFixed(1) + ' ' + c2.x.toFixed(1) + ',' + c2.y.toFixed(1) + ' ' + b.x.toFixed(1) + ',' + b.y.toFixed(1);
    }
    return d;
  }
  function handLine(x1, y1, x2, y2, seed, cls) { return '<path class="' + cls + '" d="' + wobblePath([{ x: x1, y: y1 }, { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, { x: x2, y: y2 }], seed, 2.2) + '"/>'; }
  function wrapWords(text, maxChars) {
    var words = String(text || '').split(/\s+/), lines = [], cur = '';
    words.forEach(function (w) { if ((cur + ' ' + w).trim().length > maxChars && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
    if (cur) lines.push(cur);
    return lines;
  }
  function svgText(x, y, lines, cls, anchor, lh) {
    return '<text class="' + cls + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + (anchor || 'middle') + '">' + lines.map(function (l, i) { return '<tspan x="' + x.toFixed(1) + '" dy="' + (i === 0 ? 0 : (lh || 32)) + '">' + esc(l) + '</tspan>'; }).join('') + '</text>';
  }

  var Life = {
    cur: null, token: 0,
    clear: function () { life.innerHTML = ''; },
    build: function (sub, animate, pre) {
      this.token++;
      Endings.stop();
      this.clear();
      if (sub === 1) this.trust(pre || animate);
      else if (sub >= 2 && sub <= 6) this.cards(sub, false);
      else if (sub === 7) this.suits(animate);
      else if (sub === 8) Endings.build();
    },
    final: function (sub) {
      if (sub === 1) this.trustFinal();
      else if (sub === 8) Endings.settle();
    },
    play: function (sub) {
      if (sub === 1) this.trustPlay();
      else if (sub >= 2 && sub <= 6) { /* built in advance() */ }
      else if (sub === 7) this.suitsPlay();
      else if (sub === 8) Endings.play();
    },
    advance: function (prev, sub) {
      Director.cancel(); FX.clear();
      if (sub === 2) { this.fadeSwap(function () { Life.cards(2, true); }); return; }
      if (sub >= 3 && sub <= 6) { this.cardStep(prev, sub); return; }
      if (sub === 7) { this.fadeSwap(function () { Life.suits(true); Life.suitsPlay(); }); return; }
      if (sub === 8) { Endings.running = true; this.fadeSwap(function () { Endings.build(); Endings.play(); }); return; }
      this.build(sub, true); this.play(sub);
    },
    fadeSwap: function (buildNew) {
      var tok = ++this.token;
      var old = life.firstChild;
      if (!old || RM()) { this.clear(); buildNew(); return; }
      var an = old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-20px)' }], { duration: 260, easing: 'cubic-bezier(.7,0,.84,0)', fill: 'forwards' });
      an.onfinish = function () {
        if (tok !== Life.token) return;
        Life.clear(); buildNew();
        var nw = life.firstChild;
        if (nw) nw.animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' });
      };
    },

    /* --- a. Batch Trust */
    trust: function (undrawn) {
      var rev = S.rev, hist = (rev && rev.trust && rev.trust.history) || [];
      var max = (rev && rev.trust && rev.trust.max) || 10;
      var scr = h('div', { class: 'lscreen trust' });
      scr.appendChild(h('div', { class: 'l-title' }, ui('flipTitle')));
      scr.appendChild(h('div', { class: 'l-sub' }, ui('trustLabel')));
      var Wd = 1700, Hd = 520, x0 = 150, x1 = 1600, yTop = 70, yBot = 430;
      var n = Math.max(1, hist.length);
      var pts = hist.map(function (p, i) { return { x: n === 1 ? (x0 + x1) / 2 : x0 + i * (x1 - x0) / (n - 1), y: yBot - (clamp(p.value, 0, max) / max) * (yBot - yTop), p: p }; });
      var s = '<svg class="chart" viewBox="0 0 ' + Wd + ' ' + Hd + '">';
      [0, 5, 10].forEach(function (v, i) {
        var y = yBot - (v / max) * (yBot - yTop);
        s += handLine(x0 - 40, y, x1 + 50, y + (i - 1) * 1.5, 31 + i, v === 0 ? 'ax' : 'gridl');
        s += '<text x="' + (x0 - 70) + '" y="' + (y + 10) + '" text-anchor="end" style="font-size:30px">' + v + '</text>';
      });
      s += handLine(x0 - 40, yBot + 8, x0 - 38, yTop - 30, 77, 'ax');
      pts.forEach(function (pt) {
        s += svgText(pt.x, yBot + 64, [pt.p.label || (pt.p.week ? ui('weekWord') + ' ' + pt.p.week : '')], 'xl', 'middle');
      });
      if (pts.length > 1) {
        s += '<path class="ln2" d="' + wobblePath(pts.map(function (p) { return { x: p.x + 2.5, y: p.y - 2 }; }), 901, 7) + '"/>';
        s += '<path class="ln" d="' + wobblePath(pts, 77, 5) + '"/>';
      }
      pts.forEach(function (pt, i) {
        s += '<g class="pt-g" data-i="' + i + '"><circle class="pt-c" cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="12"/>';
        s += '<text class="pt-v" x="' + pt.x.toFixed(1) + '" y="' + (pt.y - 26).toFixed(1) + '" text-anchor="middle">' + pt.p.value + '</text></g>';
      });
      /* hand-written notes: try a few spots around each point and keep the one that clears the line,
         the other points and the notes already placed */
      var CW = 13.8, LH = 31, placed = [];
      var lineYAt = function (x) {
        if (pts.length < 2) return pts.length ? pts[0].y : yBot;
        if (x <= pts[0].x) return pts[0].y;
        for (var k = 1; k < pts.length; k++) {
          if (x <= pts[k].x) { var a = pts[k - 1], b = pts[k]; return a.y + (b.y - a.y) * (x - a.x) / ((b.x - a.x) || 1); }
        }
        return pts[pts.length - 1].y;
      };
      var hits = function (a, b) { return !(a.r < b.l || a.l > b.r || a.b < b.t || a.t > b.b); };
      pts.forEach(function (pt, i) {
        var p = pt.p;
        if (!p.note) return;
        var drop = (p.delta || 0) < 0;
        var note = p.day && p.note === ui('quietWeekNote') ? ui('quietDayNote') : p.note;
        var label = (i > 0 && p.delta) ? signed(p.delta) + ' ' + note : note;
        var best = null;
        [20, 16, 25].forEach(function (maxc) {
          var lines = wrapWords(label, maxc).slice(0, 4);
          var w = Math.max.apply(null, lines.map(function (l) { return l.length; })) * CW;
          var hgt = lines.length * LH;
          ['middle', 'start', 'end'].forEach(function (anc) {
            /* above and below clear the value label; high and low sit beside the point, level with it */
            (anc === 'middle' ? ['above', 'below'] : ['above', 'below', 'high', 'low']).forEach(function (side) {
              var level = side === 'high' || side === 'low', gap = level ? 34 : 22;
              var l = anc === 'middle' ? pt.x - w / 2 : (anc === 'start' ? pt.x + gap : pt.x - gap - w);
              var t = side === 'above' ? pt.y - 58 - hgt : side === 'below' ? pt.y + 32 : side === 'high' ? pt.y - hgt + 6 : pt.y - 8;
              var box = { l: l, r: l + w, t: t, b: t + hgt };
              var cost = 0;
              if (box.l < x0 - 30 || box.r > Wd - 12) cost += 5000;
              if (box.t < -6 || box.b > yBot - 8) cost += 5000;
              for (var x = box.l - 10; x <= box.r + 10; x += 6) { var ly = lineYAt(x); if (ly > box.t - 16 && ly < box.b + 12) cost += 25; }
              pts.forEach(function (q) { if (hits(box, { l: q.x - 30, r: q.x + 30, t: q.y - 54, b: q.y + 16 })) cost += 800; });
              placed.forEach(function (pb) { if (hits(box, { l: pb.l - 14, r: pb.r + 14, t: pb.t - 10, b: pb.b + 10 })) cost += 900; });
              if (anc !== 'middle') cost += 3;
              if (level) cost += 1;
              if ((side === 'above' || side === 'high') === drop) cost += 2;
              cost += Math.max(0, lines.length - 2) * 1.5;
              if (!best || cost < best.cost) best = { cost: cost, lines: lines, anc: anc, box: box };
            });
          });
        });
        placed.push(best.box);
        var nx = best.anc === 'middle' ? pt.x : (best.anc === 'start' ? best.box.l : best.box.r);
        s += '<g class="note-g" data-i="' + i + '">' + svgText(nx, best.box.t + 24, best.lines, 'note' + (drop ? ' drop' : ''), best.anc, LH) + '</g>';
      });
      s += '</svg>';
      var chart = svgNode(s);
      scr.appendChild(chart);
      var fl = String(rev ? rev.firmsLine || '' : '');
      var m = /(\d+)/.exec(fl);
      var firms = h('div', { class: 'firms' }, h('div', { class: 'firms-l', html: m ? esc(fl.slice(0, m.index)) + '<span class="circled">' + m[1] + '<svg viewBox="0 0 100 60" preserveAspectRatio="none"><path d="' + 'M50 4 C78 2 97 14 96 30 C95 48 72 57 48 56 C22 55 3 46 4 29 C5 13 26 5 56 6' + '" fill="none" stroke="#A8402F" stroke-width="3.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg></span>' + esc(fl.slice(m.index + m[1].length)) : esc(fl) }));
      var jun = h('div', { class: 'juniors' }, rev ? rev.juniorsLine || '' : '');
      scr.appendChild(h('div', { class: 'trust-foot' }, [firms, jun]));
      life.appendChild(scr);
      this.tr = { scr: scr, chart: chart, pts: pts, firms: firms, jun: jun };
      if (undrawn) {
        Array.prototype.forEach.call(chart.querySelectorAll('.ln, .ln2'), function (p) { var len = p.getTotalLength(); p.style.strokeDasharray = len + ' ' + len; p.style.strokeDashoffset = String(len); });
        Array.prototype.forEach.call(chart.querySelectorAll('.pt-g, .note-g'), function (g) { g.style.opacity = '0'; });
        firms.style.opacity = '0'; jun.style.opacity = '0';
      }
    },
    trustFinal: function () {
      var tr = this.tr; if (!tr) return;
      Array.prototype.forEach.call(tr.chart.querySelectorAll('.ln, .ln2'), function (p) { p.style.strokeDashoffset = '0'; });
      Array.prototype.forEach.call(tr.chart.querySelectorAll('.pt-g, .note-g'), function (g) { g.style.opacity = '1'; });
      tr.firms.style.opacity = '1'; tr.jun.style.opacity = '1';
      var c = tr.firms.querySelector('.circled path'); if (c) c.style.strokeDashoffset = '0';
    },
    trustPlay: function () {
      var tr = this.tr; if (!tr) return;
      if (RM()) { this.trustFinal(); return; }
      var dur = 2600, n = tr.pts.length;
      var self = this;
      var beats = [{ dur: dur + 300, play: function () {
        Array.prototype.forEach.call(tr.chart.querySelectorAll('.ln, .ln2'), function (p) {
          var len = parseFloat(p.style.strokeDasharray) || p.getTotalLength();
          p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: dur, easing: 'cubic-bezier(.45,0,.4,1)', fill: 'forwards' });
        });
        tr.pts.forEach(function (pt, i) {
          var at = n === 1 ? 0 : dur * (i / (n - 1)) * 0.96;
          Seq.later(at, function () {
            var g = tr.chart.querySelector('.pt-g[data-i="' + i + '"]');
            if (g) { g.style.opacity = '1'; g.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.34,1.56,.64,1)' }); }
            if (i > 0) sfx((pt.p.delta || 0) < 0 ? 'loss' : 'reveal', { volume: 0.5 });
          });
          Seq.later(at + 260, function () {
            var ng = tr.chart.querySelector('.note-g[data-i="' + i + '"]');
            if (ng) { ng.style.opacity = '1'; ng.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' }); }
          });
        });
      }, settle: function () { Array.prototype.forEach.call(tr.chart.querySelectorAll('.ln, .ln2, .pt-g, .note-g'), function (x) { x.getAnimations().forEach(function (a) { a.finish(); }); }); Array.prototype.forEach.call(tr.chart.querySelectorAll('.ln, .ln2'), function (p) { p.style.strokeDashoffset = '0'; }); Array.prototype.forEach.call(tr.chart.querySelectorAll('.pt-g, .note-g'), function (g) { g.style.opacity = '1'; }); } },
      { dur: 1500, play: function () {
        tr.firms.style.opacity = '1';
        sfx('reveal');
        tr.firms.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)' });
        var c = tr.firms.querySelector('.circled path');
        if (c) { c.style.strokeDasharray = '400 400'; c.style.strokeDashoffset = '400'; c.animate([{ strokeDashoffset: 400 }, { strokeDashoffset: 0 }], { duration: 700, delay: 500, easing: 'cubic-bezier(.45,0,.4,1)', fill: 'forwards' }); }
      }, settle: function () { tr.firms.style.opacity = '1'; var c = tr.firms.querySelector('.circled path'); if (c) { c.getAnimations().forEach(function (a) { a.finish(); }); c.style.strokeDashoffset = '0'; } } },
      { dur: 900, play: function () { tr.jun.style.opacity = '1'; tr.jun.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)' }); }, settle: function () { tr.jun.style.opacity = '1'; } }];
      Director.run(beats, function () { self.trustFinal(); lifeHint(); });
    },

    /* --- b. ten years later cards */
    teamsData: function () {
      var rev = S.rev || {}; var list = rev.teams || [];
      return RING.map(function (id) { return list.filter(function (t) { return t.teamId === id; })[0]; }).filter(Boolean);
    },
    photo: function (td, cls) {
      var t = T(td.teamId);
      var src = td.epilogue && td.epilogue.art;
      var ph = h('div', { class: cls + (src ? ' has-art' : ''), style: { '--tc': t.color } }, glyphEl(td.teamId, 'g'));
      if (src) ph.appendChild(artImg(src, 'ph-art', function () { ph.classList.remove('has-art'); }));
      return ph;
    },
    cardFace: function (td) {
      var t = T(td.teamId);
      return h('div', { class: 'pc-face pc-front' }, [
        Life.photo(td, 'pc-photo'),
        h('div', { class: 'pc-name' }, [shapeEl(td.teamId), t.name]),
        h('div', { class: 'pc-head' }, (td.epilogue && td.epilogue.heading) || ''),
        h('div', { class: 'pc-meters' }, [meter(ui('bondsLabel'), td.bonds, 8, 21 + RING.indexOf(td.teamId)), meter(ui('selfLabel'), td.self, 8, 31 + RING.indexOf(td.teamId))]),
        nobodyPlayed(td.teamId) ? h('div', { class: 'pc-bart nobody' }, h('div', { class: 'pc-pl' }, fill(ui('nobodyPlayed'), { team: t.name })))
          : h('div', { class: 'pc-bart' }, [h('div', { class: 'pc-pl', html: esc(ui('playedLike')) + ' <b>' + bartleHtml(td.bartleLabel) + '</b>' }), suitBars(td.traits || td.suits)])
      ]);
    },
    cards: function (sub, animate) {
      var data = this.teamsData();
      var scr = h('div', { class: 'lscreen cardsview' });
      scr.appendChild(h('div', { class: 'l-title', style: { fontSize: '64px', top: '46px' } }, ui('faceDown')));
      var row = h('div', { class: 'cards' });
      var focus = sub <= 5 ? sub - 2 : -1;
      var gap = 50, x0 = Math.max(0, (1720 - (data.length * 392 + (data.length - 1) * gap)) / 2);
      var els = data.map(function (td, i) {
        var r = sNum(i, 'rot')();
        var el = h('div', { class: 'pc' + (td.optedOut ? ' left' : '') + ((i <= focus || sub === 6) ? ' up' : ''), style: { left: (x0 + i * (392 + gap)) + 'px', transform: 'rotate(' + ((r - 0.5) * 3.2).toFixed(2) + 'deg)' } }, h('div', { class: 'pc-in' }, [
          h('div', { class: 'pc-face pc-back' }, h('div', { class: 'bk' }, ui('faceDown'))),
          Life.cardFace(td)
        ]));
        row.appendChild(el);
        return el;
      });
      scr.appendChild(row);
      life.appendChild(scr);
      this.cv = { scr: scr, row: row, els: els, data: data, big: null, backdrop: null };
      if (focus >= 0 && data[focus]) {
        if (animate) {
          if (!RM()) els.forEach(function (el, i) { el.animate([{ opacity: 0, transform: el.style.transform + ' translateY(60px)' }, { opacity: 1, transform: el.style.transform }], { duration: 520, delay: i * 90, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }); });
          var self = this;
          els[focus].classList.remove('up');
          Director.run([{ dur: RM() ? 100 : 750 }, { dur: 1300, play: function () { self.openBig(focus, true); }, settle: function () { self.openBig(focus, false); } }], lifeHint);
        } else this.openBig(focus, false);
      } else lifeHint();
    },
    openBig: function (i, animate) {
      var cv = this.cv; if (!cv || !cv.data[i]) return;
      var td = cv.data[i], t = T(td.teamId), slot = cv.els[i];
      if (cv.big && cv.big.dataset.i === String(i)) { if (!animate) { slot.classList.add('up'); cv.big.getAnimations().forEach(function (a) { a.finish(); }); } return; }
      this.closeBig(false);
      cv.els.forEach(function (el, k) { el.classList.toggle('dim', k !== i); });
      var backdrop = h('div', { class: 'backdrop' });
      var ep = td.epilogue || { heading: '', lines: [] };
      var big = h('div', { class: 'pc-big' + (td.optedOut ? ' left' : ''), 'data-i': String(i) }, h('div', { class: 'pb' }, [
        h('div', { class: 'pb-l' }, [
          Life.photo(td, 'pb-photo'),
          h('div', { class: 'pb-name' }, [shapeEl(td.teamId), t.name]),
          h('div', { class: 'pb-stats' }, boardRecord(td)),
          h('div', { class: 'pb-meters' }, [meter(ui('bondsLabel'), td.bonds, 8, 1 + i), meter(ui('selfLabel'), td.self, 8, 11 + i)])
        ]),
        h('div', { class: 'pb-r' }, [
          h('div', { class: 'pb-head' }, ep.heading || ''),
          h('div', { class: 'pb-lines' }, (ep.lines || []).map(function (l) { return h('p', null, l); })),
          nobodyPlayed(td.teamId) ? h('div', { class: 'pb-bart nobody' }, h('div', { class: 'pb-pl' }, fill(ui('nobodyPlayed'), { team: T(td.teamId).name })))
            : h('div', { class: 'pb-bart' }, [h('div', { class: 'pb-pl', html: esc(ui('playedLike')) + '<b>' + bartleHtml(td.bartleLabel) + '</b>' }), suitBars(td.traits || td.suits)])
        ])
      ]));
      cv.scr.appendChild(backdrop);
      cv.scr.appendChild(big);
      cv.big = big; cv.backdrop = backdrop;
      fitLines(big.querySelector('.pb-lines'));
      if (!animate || RM()) { slot.classList.add('up'); return; }
      slot.classList.add('up');
      sfx('cardFlip');
      var from = stageRect(slot), to = stageRect(big);
      big.style.opacity = '0';
      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 500, easing: 'ease-out', fill: 'backwards' });
      Seq.later(560, function () {
        big.style.opacity = '';
        sfx('reveal');
        var sx = from.w / to.w, sy = from.h / to.h;
        big.animate([
          { transform: 'translate(' + (from.x - to.x) + 'px,' + (from.y - to.y) + 'px) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')', opacity: 0.4 },
          { transform: 'none', opacity: 1 }
        ], { duration: 640, easing: 'cubic-bezier(.16,1,.3,1)' });
        var bars = big.querySelectorAll('.sb .bar i');
        Array.prototype.forEach.call(bars, function (b, k) { b.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 600, delay: 600 + k * 90, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' }); });
        Array.prototype.forEach.call(big.querySelectorAll('.meter .dot-on'), function (d, k) { d.animate([{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 700 + k * 60, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' }); });
      });
    },
    closeBig: function (animate, done) {
      var cv = this.cv; if (!cv || !cv.big) { if (done) done(); return; }
      var big = cv.big, bd = cv.backdrop, i = Number(big.dataset.i), slot = cv.els[i];
      cv.big = null; cv.backdrop = null;
      cv.els.forEach(function (el) { el.classList.remove('dim'); });
      if (!animate || RM()) { big.remove(); if (bd) bd.remove(); if (done) done(); return; }
      var from = stageRect(big), to = stageRect(slot);
      var an = big.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + (to.x - from.x) + 'px,' + (to.y - from.y) + 'px) scale(' + (to.w / from.w).toFixed(3) + ',' + (to.h / from.h).toFixed(3) + ')', opacity: 0.2 }], { duration: 480, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
      if (bd) bd.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' });
      an.onfinish = function () { big.remove(); if (bd) bd.remove(); if (done) done(); };
    },
    cardStep: function (prev, sub) {
      var self = this;
      if (!this.cv || !this.cv.scr || !this.cv.scr.isConnected) { this.token++; this.clear(); this.cards(sub, false); return; }
      var next = sub <= 5 ? sub - 2 : -1;
      Director.run([
        { dur: RM() ? 50 : 560, play: function () { self.closeBig(true); }, settle: function () { self.closeBig(false); } },
        next >= 0 ? { dur: 1300, play: function () { self.openBig(next, true); }, settle: function () { self.openBig(next, false); } } : { dur: 200, play: function () { sfx('whoosh'); } }
      ], lifeHint);
    },

    /* --- c. the suits */
    suits: function () {
      var data = this.teamsData();
      var scr = h('div', { class: 'lscreen suitsview' });
      scr.appendChild(h('div', { class: 'l-title suits-title' }, ui('suitsLine')));
      var grid = h('div', { class: 'suits' });
      SUITS.forEach(function (s) {
        var info = suitInfo(s);
        var who = data.filter(function (td) { return td.primarySuit === s; });
        var total = data.reduce(function (a, td) { return a + ((td.suits && td.suits[s]) || 0); }, 0);
        var tally = h('div', { class: 'tally', html: tallyMarks(total, hash(s)) });
        grid.appendChild(h('div', { class: 'su' }, [
          h('div', { class: 'sy', html: suitSvg(s) }),
          h('div', { class: 'sl' }, info.label),
          tally,
          h('div', { class: 'su-b' }, suitGloss(info)),
          h('div', { class: 'st' }, who.length ? who.map(function (td) { return h('div', { class: 'chip' }, [glyphEl(td.teamId), T(td.teamId).name]); }) : [h('div', { class: 'none' }, ui('suitsNobody'))])
        ]));
      });
      scr.appendChild(grid);
      life.appendChild(scr);
      this.sv = { scr: scr, grid: grid };
    },
    suitsPlay: function () {
      var sv = this.sv; if (!sv) return;
      if (RM()) { lifeHint(); return; }
      var cards = sv.grid.children;
      Director.run([{ dur: 300 }].concat(Array.prototype.map.call(cards, function (el, i) {
        return { dur: 380, play: function () { sfx('cardFlip'); el.animate([{ opacity: 0, transform: 'translateY(40px) rotate(' + (i % 2 ? 2 : -2) + 'deg)' }, { opacity: 1, transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.34,1.3,.64,1)', fill: 'backwards' }); } };
      })), lifeHint);
      Array.prototype.forEach.call(cards, function (el) { el.style.opacity = ''; });
    }
  };
  function lifeHint() {
    var scr = life.firstChild; if (!scr) return;
    var old = life.querySelector('.lhint'); if (old) old.remove();
    var el = h('div', { class: 'lhint', html: '<kbd>SPACE</kbd>' });
    scr.appendChild(el);
  }
  function bartleHtml(label) {
    var s = String(label || ui('noTypeLabel'));
    return s.split(' / ').map(function (part) {
      part = part.trim();
      var m = symbolSuit(part);
      if (m) return '<span class="bl-s">' + suitSvg(m.suit) + '</span>' + esc(part.slice(m.len).trim());
      return esc(part);
    }).join(' <span class="bl-or">/</span> ');
  }
  /* real firm names run long (EY-Parthenon, Boston Consulting Group): shrink a tile's name until two lines hold it */
  function fitFirms(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.sf'), function (el) {
      var fs = parseFloat(getComputedStyle(el).fontSize) || 27, lh = 1.1;
      el.style.webkitLineClamp = 'unset';
      for (var k = 0; k < 8 && (el.scrollHeight > Math.ceil(fs * lh * 2) + 2 || el.scrollWidth > el.clientWidth + 1); k++) { fs -= 1.5; el.style.fontSize = fs + 'px'; }
      el.style.webkitLineClamp = '';
    });
  }
  function suitBars(suits, abs) {
    suits = suits || {};
    var max = abs ? 100 : Math.max(1, SUITS.reduce(function (a, s) { return Math.max(a, suits[s] || 0); }, 0));
    return h('div', { class: 'sbars' }, SUITS.map(function (s) {
      var v = suits[s] || 0;
      return h('div', { class: 'sb' }, [
        h('div', { class: 'bar' }, h('i', { style: { height: (v ? Math.max(8, 100 * v / max) : 0) + '%' } })),
        h('div', { class: 'sy', html: suitSvg(s) })
      ]);
    }));
  }
  function boardRecord(td) {
    if (td.optedOut) return [h('div', null, fill(ui('leftWeek'), { n: td.leftWeek || '' })), h('div', null, '0 ' + ui('offersLabel'))];
    var offers = typeof td.offersTotal === 'number' ? td.offersTotal : (td.offers || 0);
    var out = [h('div', null, (td.shortlists || 0) + ' ' + ui('shortlistsWord') + ', ' + offers + ' ' + (offers === 1 ? ui('offerOne') : ui('offersLabel')))];
    var pl = ui('placedLabel');
    if (td.placedOn && pl && typeof pl === 'object' && pl[td.placedOn]) out.push(h('div', null, pl[td.placedOn] + (td.ctc ? ', ' + fill(ui('bestCtc'), { ctc: td.ctc }) : '')));
    else if (td.ctc) out.push(h('div', null, fill(ui('bestCtc'), { ctc: td.ctc })));
    return out;
  }
  function suitGloss(info) {
    var b = String((info && info.blurb) || '');
    var cut = b.indexOf('. ');
    return cut > 0 ? b.slice(cut + 2) : b;
  }
  function fitOneLine(el, min) {
    if (!el) return;
    var size = parseFloat(W.getComputedStyle(el).fontSize) || 100;
    for (var k = 0; k < 30 && el.scrollWidth > el.clientWidth + 1 && size > min; k++) { size -= 4; el.style.fontSize = size + 'px'; }
  }
  function meter(label, v, max, seed) {
    v = clamp(Math.round(v || 0), 0, max);
    var r = prng(hash('m' + seed));
    var s = '<svg viewBox="0 0 ' + (max * 34) + ' 34">';
    for (var i = 0; i < max; i++) {
      var cx = 17 + i * 34, cy = 17, rr = 11;
      var pts = [];
      for (var k = 0; k <= 8; k++) { var a = (k / 8) * Math.PI * 2; var j = 1 + (r() - 0.5) * 0.18; pts.push((cx + Math.cos(a) * rr * j).toFixed(1) + ',' + (cy + Math.sin(a) * rr * j).toFixed(1)); }
      s += '<polygon class="' + (i < v ? 'dot-on' : 'dot-off') + '" points="' + pts.join(' ') + '" style="transform-origin:' + cx + 'px ' + cy + 'px"/>';
    }
    s += '</svg>';
    return h('div', { class: 'meter' }, [h('div', { class: 'ml' }, label), h('div', { class: 'mv', html: s })]);
  }
  function tallyMarks(n, seed) {
    var r = prng(seed), s = '', groups = Math.floor(n / 5), rest = n % 5, x = 6;
    var w = Math.max(40, (groups * 62 + rest * 14 + 12));
    function stroke(x1, y1, x2, y2) { return '<path d="M' + x1.toFixed(1) + ',' + y1.toFixed(1) + ' Q' + ((x1 + x2) / 2 + (r() - 0.5) * 3).toFixed(1) + ',' + ((y1 + y2) / 2).toFixed(1) + ' ' + x2.toFixed(1) + ',' + y2.toFixed(1) + '"/>'; }
    for (var g = 0; g < groups; g++) { for (var k = 0; k < 4; k++) s += stroke(x + k * 12, 6 + r() * 3, x + k * 12 + (r() - 0.5) * 3, 44); s += stroke(x - 6, 36, x + 46, 12); x += 62; }
    for (var q = 0; q < rest; q++) s += stroke(x + q * 12, 6 + r() * 3, x + q * 12 + (r() - 0.5) * 3, 44);
    if (n === 0) s = '<path d="M6,26 Q20,24 34,26"/>';
    return '<svg viewBox="0 0 ' + w + ' 50" style="width:' + w + 'px;height:50px" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round">' + s + '</svg>';
  }
  function fitLines(el) {
    if (!el) return;
    var s = 33;
    el.style.fontSize = s + 'px';
    for (var k = 0; k < 10 && el.scrollHeight > el.clientHeight + 1; k++) { s -= 1.5; el.style.fontSize = s + 'px'; }
  }

  /* ---------------- argue */
  function goArgue() { S.argueOpen = true; S.featured = null; go('argue', 0, true); }
  var Argue = {
    SLOTS: 24,
    visible: function () { var hid = S.hidden || []; return (S.notes || []).filter(function (n) { return !n.retired && hid.indexOf(n.id) === -1; }); },
    render: function (animate) {
      setFlipped(true);
      A.ambient('warm');
      var draw = function () {
        life.innerHTML = '';
        var scr = h('div', { class: 'lscreen arguev' });
        var lead = String(ui('argueLead'));
        scr.appendChild(h('div', { class: 'arg-h' }, [lead, h('span', { class: 'blank' })]));
        scr.appendChild(h('div', { class: 'arg-hint' }, ui('argueHint')));
        scr.appendChild(h('div', { class: 'arg-count mono' }, ''));
        var grid = h('div', { class: 'notes' });
        for (var i = 0; i < Argue.SLOTS; i++) grid.appendChild(h('div', { class: 'slotn', 'data-s': String(i) }));
        scr.appendChild(grid);
        scr.appendChild(h('div', { class: 'arg-empty' }, ui('notesEmpty')));
        life.appendChild(scr);
        Argue.grid = grid; Argue.scr = scr;
        Argue.visible().forEach(function (n) { Argue.place(n, false); });
        Argue.count();
        if (S.featured) Argue.feature(S.featured, false);
        if (animate && !RM()) scr.firstChild.animate([{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)' });
      };
      if (animate && life.firstChild && !RM()) Life.fadeSwap(draw); else draw();
    },
    count: function () {
      if (!this.scr) return;
      var n = this.visible().length;
      var c = this.scr.querySelector('.arg-count'); if (c) c.textContent = n ? n + ' ' + (n === 1 ? ui('answerOne') : ui('answersMany')) : '';
      var em = this.scr.querySelector('.arg-empty'); if (em) em.style.display = n ? 'none' : '';
    },
    place: function (note, animate) {
      if (!this.grid) return;
      var slot = this.grid.children[note.slot];
      if (!slot) return;
      var r = prng(hash(note.id));
      var rot = ((r() - 0.5) * 6).toFixed(2), dx = ((r() - 0.5) * 16).toFixed(1), dy = ((r() - 0.5) * 12).toFixed(1);
      var old = slot.firstChild;
      var el = h('div', { class: 'pn', 'data-id': note.id, style: { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + rot + 'deg)' } }, [
        h('div', { class: 'pn-t' }, note.text),
        note.team ? h('i', { class: 'pn-tag shape ' + (T(note.team).shape || 'circle'), style: { color: T(note.team).color } }) : null
      ]);
      el.addEventListener('click', function (e) { e.stopPropagation(); A.init(); Argue.feature(note.id, true); });
      var self = this;
      var put = function () {
        slot.innerHTML = '';
        slot.appendChild(el);
        var t = el.querySelector('.pn-t');
        var s = note.text.length > 60 ? 26 : 30;
        t.style.fontSize = s + 'px';
        for (var k = 0; k < 8 && (t.scrollHeight > t.clientHeight + 1 || el.scrollHeight > el.clientHeight + 1); k++) { s -= 2; t.style.fontSize = s + 'px'; }
        if (animate && !RM()) el.animate([{ opacity: 0, transform: 'translate(' + dx + 'px,' + (Number(dy) - 50) + 'px) rotate(' + (Number(rot) * 3) + 'deg) scale(1.1)' }, { opacity: 1, transform: el.style.transform }], { duration: 560, easing: 'cubic-bezier(.34,1.4,.64,1)' });
        self.count();
      };
      if (old && animate && !RM()) { var an = old.animate([{ opacity: 1 }, { opacity: 0, transform: old.style.transform + ' scale(.9)' }], { duration: 260, fill: 'forwards' }); an.onfinish = put; }
      else put();
    },
    order: function () {
      /* fill the board evenly: each new note goes to the free slot farthest from the ones in use */
      if (this._order) return this._order;
      var cols = 6, rows = Math.ceil(this.SLOTS / cols), out = [8], left = [];
      for (var i = 0; i < this.SLOTS; i++) if (i !== 8) left.push(i);
      var pos = function (k) { return { x: k % cols, y: Math.floor(k / cols) * 1.5 }; };
      while (left.length) {
        var bi = 0, bd = -1;
        left.forEach(function (k, li) {
          var p = pos(k), d = Infinity;
          out.forEach(function (o) { var q = pos(o); d = Math.min(d, (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y)); });
          if (d > bd + 1e-6) { bd = d; bi = li; }
        });
        out.push(left.splice(bi, 1)[0]);
      }
      void rows;
      this._order = out;
      return out;
    },
    addNote: function (o) {
      if ((S.notes || []).some(function (n) { return n.cid === o.cid && n.text === o.text; })) return false;
      S.noteSeq = (S.noteSeq || 0) + 1;
      var note = { id: 'n' + S.noteSeq + '_' + (hash(o.text + nowMs()) % 10000), text: o.text, cid: o.cid, team: o.team, ts: nowMs(), slot: 0 };
      var vis = this.visible();
      var used = {}; vis.forEach(function (n) { used[n.slot] = n; });
      var free = -1;
      var order = this.order();
      for (var i = 0; i < order.length; i++) if (!used[order[i]]) { free = order[i]; break; }
      if (free === -1) {
        var pool = vis.filter(function (n) { return n.id !== S.featured; });
        var oldest = (pool.length ? pool : vis).slice().sort(function (a, b) { return a.ts - b.ts; })[0];
        free = oldest.slot;
        oldest.retired = true;
      }
      note.slot = free;
      S.notes.push(note);
      if (S.notes.length > 200) S.notes = S.notes.slice(-200);
      save();
      if (S.phase === 'argue') { this.place(note, true); sfx('sentence'); }
    },
    feature: function (id, animate) {
      var note = (S.notes || []).filter(function (n) { return n.id === id; })[0];
      if (!note || !this.scr) return;
      this.unfeature(false);
      S.featured = id; save();
      var card = h('div', { class: 'feat-card' }, [h('div', { class: 'feat-lead' }, String(ui('argueLead')) + '…'), h('div', { class: 'feat-t' }, note.text), h('div', { class: 'feat-k' }, ui('featHint'))]);
      var el = h('div', { class: 'feat' }, [h('div', { class: 'feat-bg' }), card]);
      el.addEventListener('click', function () { Argue.unfeature(true); });
      this.scr.appendChild(el);
      var t = card.querySelector('.feat-t'), s = 76;
      for (var k = 0; k < 10 && card.scrollHeight > 760; k++) { s -= 4; t.style.fontSize = s + 'px'; }
      if (animate && !RM()) {
        el.firstChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
        card.animate([{ opacity: 0, transform: 'rotate(-4deg) scale(.7)' }, { opacity: 1, transform: 'rotate(-1.2deg) scale(1)' }], { duration: 520, easing: 'cubic-bezier(.34,1.4,.64,1)' });
        sfx('reveal');
      }
    },
    unfeature: function (animate) {
      if (!this.scr) return;
      var el = this.scr.querySelector('.feat');
      S.featured = null; save();
      if (!el) return;
      if (animate && !RM()) { var an = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }); an.onfinish = function () { el.remove(); }; }
      else el.remove();
    },
    hideFeatured: function () {
      if (!S.featured) return;
      var id = S.featured;
      if ((S.hidden || []).indexOf(id) === -1) S.hidden.push(id);
      this.unfeature(true);
      var slot = this.grid && this.grid.querySelector('.pn[data-id="' + id + '"]');
      if (slot) { if (!RM()) { var an = slot.animate([{ opacity: 1 }, { opacity: 0, transform: slot.style.transform + ' scale(.85)' }], { duration: 300, fill: 'forwards' }); an.onfinish = function () { slot.remove(); Argue.count(); }; } else { slot.remove(); } }
      save(); this.count();
    },
    input: function () {
      if (!this.scr || this.scr.querySelector('.arg-input')) return;
      var inp = h('input', { type: 'text', maxlength: '90', 'aria-label': ui('argueLead') });
      var box = h('div', { class: 'arg-input' }, [inp, h('span', null, ui('addNote'))]);
      this.scr.appendChild(box);
      inp.focus();
      inp.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (e.key === 'Enter') { var v = inp.value; inp.value = ''; if (v.trim()) onSentence('HOST', v); }
        else if (e.key === 'Escape') { box.remove(); }
      });
    }
  };

  /* ---------------- the endings tree (flip step 8): every way this could have ended, the reached leaves lit with team faces */
  var Endings = {
    running: false, timers: [], scr: null, rows: null, edges: null, nodes: null, lit: null,
    tree: function () {
      var en = E(), g = G();
      if (!en || !g || typeof en.endingsTree !== 'function') return null;
      var t = safe(function () { return en.endingsTree(g); }, null);
      return t && t.children && t.children.length ? t : null;
    },
    ok: function () { return !!this.tree(); },
    reached: function () {
      var out = {};
      ((S.rev && S.rev.teams) || []).forEach(function (td) { var id = td.teamId || td.id; if (td.endingId && id) (out[td.endingId] = out[td.endingId] || []).push(id); });
      return out;
    },
    stop: function () { this.timers.forEach(clearTimeout); this.timers = []; this.running = false; },
    build: function () {
      this.timers.forEach(clearTimeout); this.timers = [];
      var root = this.tree(), self = this;
      this.scr = null;
      if (!root) return;
      var leaves = [], dmax = 0;
      (function walk(n, d) { n._d = d; if (d > dmax) dmax = d; if (!n.children || !n.children.length) { leaves.push(n); return; } n.children.forEach(function (c) { walk(c, d + 1); }); })(root, 0);
      (function ids(n) { n._ids = (!n.children || !n.children.length) ? [n.id] : n.children.reduce(function (a, c) { return a.concat(ids(c)); }, []); return n._ids; })(root);
      var COL = Math.min(300, Math.floor(820 / Math.max(1, dmax))), XL = 140 + dmax * COL, N = leaves.length;
      var rowH = Math.min(64, Math.floor(800 / Math.max(1, N))), top0 = 214 + (800 - rowH * N) / 2;
      leaves.forEach(function (lf, i) { lf._x = XL; lf._y = top0 + rowH * (i + 0.5); });
      (function pos(n) { if (!n.children || !n.children.length) return; n.children.forEach(pos); n._x = 140 + n._d * COL; n._y = (n.children[0]._y + n.children[n.children.length - 1]._y) / 2; })(root);
      var svg = '', inner = [];
      (function edges(n) {
        (n.children || []).forEach(function (c) {
          var xm = (n._x + c._x) / 2;
          svg += '<path class="et-e" data-ids="' + esc(c._ids.join(' ')) + '" d="M' + n._x + ',' + n._y.toFixed(1) + ' C' + xm + ',' + n._y.toFixed(1) + ' ' + xm + ',' + c._y.toFixed(1) + ' ' + c._x + ',' + c._y.toFixed(1) + '"/>';
          edges(c);
        });
        if (n.children && n.children.length) inner.push(n);
      })(root);
      inner.forEach(function (n) { svg += '<circle class="et-c" data-ids="' + esc(n._ids.join(' ')) + '" cx="' + n._x + '" cy="' + n._y.toFixed(1) + '" r="10"/>'; });
      leaves.forEach(function (lf) { svg += '<circle class="et-c et-cl" data-ids="' + esc(lf.id) + '" cx="' + lf._x + '" cy="' + lf._y.toFixed(1) + '" r="9"/>'; });
      var t = C().endingsTree || {};
      var scr = h('div', { class: 'lscreen endings' }, [
        h('div', { class: 'l-title' }, t.title || ui('endingsTitle')),
        h('div', { class: 'et-svg', html: '<svg viewBox="0 0 1920 1080" width="1920" height="1080" aria-hidden="true">' + svg + '</svg>' })
      ]);
      this.nodes = inner.map(function (n) {
        var el = h('div', { class: 'et-n' + (n._d === 0 ? ' root' : ''), style: { left: n._x + 'px', top: (n._y - 50) + 'px' } }, n.label || '');
        scr.appendChild(el);
        return { el: el, ids: n._ids };
      });
      this.rows = {};
      leaves.forEach(function (lf) {
        var row = h('div', { class: 'et-leaf', 'data-id': lf.id, style: { top: (lf._y - rowH / 2) + 'px', height: rowH + 'px', left: (XL + 26) + 'px' } }, [
          h('span', { class: 'et-tag' }, lf.label || ''),
          h('span', { class: 'et-h' }, lf.heading || lf.label || ''),
          h('span', { class: 'et-faces' })
        ]);
        if (rowH < 56) row.classList.add('tight');
        scr.appendChild(row);
        self.rows[lf.id] = row;
      });
      life.appendChild(scr);
      this.scr = scr;
      this.edges = Array.prototype.map.call(scr.querySelectorAll('.et-e, .et-c'), function (el) { return { el: el, ids: (el.getAttribute('data-ids') || '').split(' ') }; });
      this.lit = {};
      this.order = leaves.filter(function (lf) { return self.reached()[lf.id]; }).map(function (lf) { return lf.id; });
    },
    light: function (id, animate) {
      if (!this.scr || this.lit[id]) return;
      this.lit[id] = true;
      var teams = this.reached()[id] || [], row = this.rows[id];
      this.edges.forEach(function (e) { if (e.ids.indexOf(id) !== -1) e.el.classList.add('on'); });
      this.nodes.forEach(function (n) { if (n.ids.indexOf(id) !== -1) n.el.classList.add('on'); });
      if (!row) return;
      row.classList.add('lit');
      var box = row.querySelector('.et-faces');
      teams.forEach(function (tid, i) {
        var g = glyphEl(tid, 'et-g');
        box.appendChild(g);
        if (animate && !RM()) g.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.12)', offset: 0.65 }, { opacity: 1, transform: 'none' }], { duration: 480, delay: i * 90, easing: 'cubic-bezier(.34,1.4,.64,1)', fill: 'backwards' });
      });
      if (animate) sfx('notify', { volume: 0.3 });
    },
    play: function () {
      var self = this, tok = Life.token;
      if (!this.scr) { this.running = false; return; }
      if (RM()) { this.settle(); return; }
      this.running = true;
      this.scr.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' });
      this.order.forEach(function (id, k) {
        self.timers.push(setTimeout(function () { if (tok === Life.token) self.light(id, true); }, 900 + k * 850));
      });
      this.timers.push(setTimeout(function () { if (tok !== Life.token) return; self.running = false; lifeHint(); }, 900 + self.order.length * 850 + 300));
    },
    settle: function () {
      this.timers.forEach(clearTimeout); this.timers = [];
      if (!this.scr || !this.scr.isConnected) { Life.token++; Life.clear(); this.build(); }
      var self = this;
      (this.order || []).forEach(function (id) { self.light(id, false); });
      this.running = false;
      if (this.scr && !this.scr.querySelector('.lhint')) lifeHint();
    }
  };

  /* ---------------- public actions: a headline across the top, about 5 s each, queued */
  var News = {
    q: [], el: null, t: null, count: 0,
    push: function (ev) {
      if (!ev || !ev.text || typeof ev.id !== 'number' || ev.id <= (S.newsSeen || 0)) return;
      S.newsSeen = ev.id; save(); broadcast();
      this.q.push(ev);
      if (!this.el) this.next();
    },
    next: function () {
      var ev = this.q.shift(), self = this;
      if (!ev) return;
      var known = ev.team && ALL.indexOf(ev.team) !== -1;
      var el = this.el = h('div', { class: 'news', style: { '--tc': known ? T(ev.team).color : '#f5f2ea' } }, [
        h('span', { class: 'news-k' }, ui('newsKicker')),
        known ? glyphEl(ev.team, 'news-g') : null,
        h('span', { class: 'news-t' }, ev.text)
      ]);
      stage.appendChild(el);
      var nt = el.querySelector('.news-t'), nfs = 40;
      for (var k = 0; k < 10 && nt && nt.scrollWidth > nt.clientWidth + 1; k++) { nfs -= 1; nt.style.fontSize = nfs + 'px'; }
      this.count++;
      if (!RM()) el.animate([{ transform: 'translateY(-105%)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' });
      sfx('notify', { volume: 0.3 });
      this.t = setTimeout(function () {
        var done = function () { el.remove(); if (self.el === el) { self.el = null; self.next(); } };
        if (RM()) { done(); return; }
        var an = el.animate([{ transform: 'none' }, { transform: 'translateY(-105%)' }], { duration: 380, easing: 'cubic-bezier(.7,0,.84,0)', fill: 'forwards' });
        an.onfinish = done;
      }, 5000);
    },
    clear: function () { clearTimeout(this.t); this.t = null; this.q = []; if (this.el) this.el.remove(); this.el = null; }
  };

  /* ---------------- credits */
  var Credits = {
    anim: null,
    render: function (animate) {
      setFlipped(true);
      A.ambient('warm');
      var self = this;
      if (S.ended) {
        var put = function () { life.innerHTML = ''; life.appendChild(self.thanks()); };
        if (animate && life.firstChild && !RM()) Life.fadeSwap(put); else put();
        return;
      }
      var draw = function () {
        life.innerHTML = '';
        var list = (C().credits && C().credits.length ? C().credits : ((S.rev && S.rev.credits) || []));
        var col = h('div', { class: 'credits' }, [h('div', { class: 'cr-title' }, ui('creditsTitle')), h('div', { class: 'cr-sub' }, ui('tagline'))]
          .concat(list.map(function (c) { return h('div', { class: 'cr-item' }, [h('div', { class: 'cr-role' }, c.role || ''), h('div', { class: 'cr-text' }, c.text || '')]); }))
          .concat([h('div', { class: 'cr-end cr-title', style: { marginTop: '220px', marginBottom: '0' } }, ui('creditsTitle'))]));
        var scr = h('div', { class: 'lscreen creditsv' }, col);
        life.appendChild(scr);
        life.appendChild(self.acts(true));
        var H = col.offsetHeight;
        var last = col.lastChild;
        var endY = -(last.offsetTop + last.offsetHeight / 2 - 540);
        var startY = 1080 * 0.18;
        if (self.anim) { self.anim.cancel(); self.anim = null; }
        if (!animate || RM() || S.sub >= 1) { col.style.transform = 'translateY(' + endY + 'px)'; return; }
        col.style.transform = 'translateY(' + startY + 'px)';
        var dist = startY - endY;
        self.anim = col.animate([{ transform: 'translateY(' + startY + 'px)' }, { transform: 'translateY(' + startY + 'px)', offset: 0.04 }, { transform: 'translateY(' + endY + 'px)' }], { duration: Math.max(12000, dist / 62 * 1000), easing: 'linear', fill: 'forwards' });
        self.anim.onfinish = function () { col.style.transform = 'translateY(' + endY + 'px)'; S.sub = 1; save(); };
        void H;
      };
      if (animate && life.firstChild && !RM()) Life.fadeSwap(draw); else draw();
    },
    /* the two ways out: N play again (with a confirm), E end */
    acts: function (withEnd) {
      return h('div', { class: 'cr-acts' }, [
        h('span', { class: 'cr-act' }, [h('kbd', null, 'N'), ui('playAgain')]),
        withEnd ? h('span', { class: 'cr-act' }, [h('kbd', null, 'E'), ui('endGame')]) : null
      ]);
    },
    thanks: function () {
      return h('div', { class: 'lscreen thanks' }, [
        h('div', { class: 'th-title' }, ui('thanksTitle')),
        h('div', { class: 'th-sub' }, ui('tagline')),
        h('div', { class: 'th-teams' }, RING.map(function (id) { return glyphEl(id, 'th-g'); })),
        this.acts(false)
      ]);
    },
    skip: function () { if (this.anim && this.anim.playState === 'running') { this.anim.finish(); return true; } return false; }
  };
  function endGame() {
    if (S.phase !== 'credits' || S.ended) return;
    if (Credits.anim) { Credits.anim.cancel(); Credits.anim = null; }
    S.ended = true; S.sub = 1; save();
    Credits.render(true);
    broadcast();
  }
  function playAgain() { doReset(false, ui('againBack')); }
  function goCredits() {
    S.argueOpen = false; S.featured = null;
    var g = G();
    if (g && E()) {
      postLog('final', {
        game: g,
        reveal: S.rev || safe(function () { return E().reveal(g); }, null),
        personal: safe(function () { return E().personal(g); }, null),
        sentences: (S.notes || []).map(function (n) { return { text: n.text, team: n.team || null, cid: n.cid, ts: n.ts, hidden: (S.hidden || []).indexOf(n.id) !== -1, scrolledOff: !!n.retired }; })
      });
    }
    go('credits', 0, true);
  }

  /* ================================================================ override panel */
  var Ovr = {
    forced: null, sel: null,
    shown: function () {
      if (S.phase !== 'voting') return false;
      if (this.forced !== null) return this.forced;
      return S.phase === 'voting' && (!NET.reachable || playersCount() === 0);
    }
  };
  function renderOverride() {
    var old = overlays.querySelector('.ovr');
    var show = Ovr.shown();
    var cs = center.querySelector('.cstage.voting');
    if (cs) cs.classList.toggle('ovr-on', show && S.phase === 'voting');
    if (!show) { if (old) old.remove(); return; }
    var g = G(), sc = scenarioNow();
    if (!g || !sc) { if (old) old.remove(); return; }
    var panel = h('div', { class: 'ovr' + (center.querySelector('.live') ? ' live' : '') });
    panel.appendChild(h('div', { class: 'ovr-h' }, [h('span', null, ui('presenterCall').toUpperCase()), h('span', null, sc.isDay ? '1-4, then A-H' : '1-4, then A-D or L')]));
    RING.forEach(function (id, i) {
      var t = T(id), out = g.teams[id] && g.teams[id].optedOut;
      var cur = g.overrides && g.overrides[id];
      var row = h('div', { class: 'ovr-row' + (Ovr.sel === id ? ' sel' : '') + (out ? ' dis' : '') }, [h('div', { class: 'ovr-t' }, [h('span', { class: 'k' }, String(ALL.indexOf(id) + 1)), shapeEl(id), t.name])]);
      var tOpts = teamOptions(sc, id);
      if (sc.isDay && !(sc.statusByTeam && (sc.statusByTeam[id] === 'placed' || sc.statusByTeam[id] === 'unplaced'))) tOpts = [];
      (sc.isDay ? tOpts : tOpts.concat([{ id: 'leave', letter: 'L' }])).forEach(function (o) {
        var on = cur === o.id;
        var b = h('button', { type: 'button', class: on ? 'on' : '', style: on ? { background: t.color, borderColor: t.color } : null }, o.letter);
        b.addEventListener('click', function (e) { e.stopPropagation(); A.init(); setOverride(id, on ? null : o.id); b.blur(); });
        row.appendChild(b);
      });
      var clr = h('button', { type: 'button', class: 'clr', title: 'clear' }, '×');
      clr.addEventListener('click', function (e) { e.stopPropagation(); setOverride(id, null); clr.blur(); });
      row.appendChild(clr);
      panel.appendChild(row);
    });
    if (old) old.replaceWith(panel); else overlays.appendChild(panel);
  }
  function setOverride(id, optionId) {
    var g = G(); if (!g || (S.phase !== 'voting' && S.phase !== 'week')) return;
    if (g.teams[id] && g.teams[id].optedOut) return;
    var ok = safe(function () { return E().setOverride(g, id, optionId); }, false);
    if (ok === false) return;
    save();
    var sc = scenarioNow();
    var o = sc && teamOptions(sc, id).concat([{ id: 'leave', letter: 'L' }]).filter(function (x) { return x.id === optionId; })[0];
    Toast.show(T(id).name + ': ' + (o ? o.letter : '×'));
    sfx('type');
    renderOverride();
    Board.votes(false);
    Live.syncOverrides();
    broadcast();
  }

  /* ================================================================ overlays: help and confirm */
  var Overlay = {
    help: null, confirm: null,
    closeTransient: function () { /* keeps help and confirm; clears banners, slams, notifications */ Banner.clearAll(); Slam.clearAll(); Notif.clear(); },
    toggleHelp: function () {
      if (this.help) { this.help.remove(); this.help = null; return; }
      var rows = [
        ['SPACE / →', 'next step, skip animation'], ['←', 'back, where safe'], ['P', 'pause or resume the timer'], ['+ / −', 'add or remove 10 s'],
        ['O', 'override panel'], ['1-4, then A-D / L (days: A-H)', 'set a team’s move'], ['M', 'mute'], ['F', 'fullscreen'], ['Z', 'reduce motion'],
        ['R', 'reset game'], ['X', 'hide the featured answer'], ['T', 'type an answer (offline)'], ['H', 'this help']
      ];
      var el = h('div', { class: 'help' }, h('div', { class: 'help-in' }, [
        h('div', { class: 'help-t' }, 'Presenter keys'),
        h('div', { class: 'help-g' }, rows.map(function (r) { return h('div', { class: 'help-r' }, [h('kbd', null, r[0]), h('span', null, r[1])]); })),
        h('div', { class: 'help-f' }, ui('roomLabel') + ' ' + S.room + '  ·  ' + (NET.reachable ? (NET.info && NET.info.publicUrl ? NET.info.publicUrl : (NET.info && NET.info.lanUrl) || '') : ui('modeOffline')))
      ]));
      el.addEventListener('click', function () { Overlay.toggleHelp(); });
      overlays.appendChild(el);
      this.help = el;
    },
    askReset: function () {
      if (this.confirm) return;
      var el = h('div', { class: 'confirm' }, h('div', { class: 'confirm-in' }, [
        h('div', { class: 'confirm-t' }, 'Reset the game?'),
        h('div', { class: 'confirm-b' }, 'Players stay joined and keep their teams. The weeks, scores and answers are cleared.'),
        h('div', { class: 'confirm-k' }, [h('span', null, [h('kbd', null, 'R'), 'reset']), h('span', null, [h('kbd', null, 'SHIFT R'), 'new room, clear players']), h('span', null, [h('kbd', null, 'ESC'), 'cancel'])])
      ]));
      overlays.appendChild(el);
      this.confirm = el; this.kind = 'reset';
    },
    /* restart from the top (button or Shift+R): the same as Play again, behind a confirm with real buttons */
    askRestart: function () {
      if (this.confirm) return;
      var self = this;
      var yes = h('button', { type: 'button', class: 'cbtn yes' }, [h('kbd', null, 'ENTER'), ui('restartYes')]);
      var no = h('button', { type: 'button', class: 'cbtn no' }, [h('kbd', null, 'ESC'), ui('restartNo')]);
      yes.addEventListener('click', function (e) { e.stopPropagation(); playAgain(); });
      no.addEventListener('click', function (e) { e.stopPropagation(); self.closeConfirm(); });
      var el = h('div', { class: 'confirm restart' }, h('div', { class: 'confirm-in' }, [
        h('div', { class: 'confirm-t' }, ui('restartTitle')),
        h('div', { class: 'confirm-b' }, ui('restartBody')),
        h('div', { class: 'confirm-acts' }, [yes, no])
      ]));
      overlays.appendChild(el);
      this.confirm = el; this.kind = 'restart';
    },
    askAgain: function () {
      if (this.confirm) return;
      var el = h('div', { class: 'confirm again' }, h('div', { class: 'confirm-in' }, [
        h('div', { class: 'confirm-t' }, ui('againTitle')),
        h('div', { class: 'confirm-b' }, ui('againBody')),
        h('div', { class: 'confirm-k' }, [h('span', null, [h('kbd', null, 'N'), ui('playAgain')]), h('span', null, [h('kbd', null, 'ESC'), 'cancel'])])
      ]));
      overlays.appendChild(el);
      this.confirm = el; this.kind = 'again';
    },
    closeConfirm: function () { if (this.confirm) { this.confirm.remove(); this.confirm = null; } this.kind = null; }
  };
  function doReset(fullReset, msg) {
    Overlay.closeConfirm();
    Director.cancel(); Timer.stop(); Murmur.stop(); FX.clear(); Overlay.closeTransient();
    if (Credits.anim) { Credits.anim.cancel(); Credits.anim = null; }
    var keep = fullReset ? { settings: S.settings } : { room: S.room, members: S.members, settings: S.settings, acc: S.acc };
    S = fresh(keep);
    save();
    life.innerHTML = '';
    Chat.clear();
    setRing(ALL);
    Board.syncFromGame(null);
    Ticker.band = null;
    if (fullReset && NET.conn) { safe(function () { NET.conn.close(); }); NET.conn = null; connectNet(); }
    go('lobby', 0, false);
    Toast.show(msg || (fullReset ? 'New room ' + S.room : 'Game reset'));
  }

  /* ================================================================ flow */
  function startGame() {
    if (!E() || !W.DZContent) { fatal(); return; }
    var ids = pickTeams();
    var g = safe(function () { return E().createGame({ rounds: S.settings.rounds, seed: (Math.random() * 4294967295) >>> 0, teamIds: ids.slice(), days: S.settings.days !== false }); }, null);
    if (!g) { fatal(); return; }
    setRing(g.teamIds && g.teamIds.length ? g.teamIds : ids);
    S.game = g; S.vote = null; S.lastRes = null; S.resolved = false; S.dz = null; S.rev = null; S.stage = 'weeks'; S.dayN = 0; S.talk = []; S.newsSeen = 0;
    S.notes = []; S.hidden = []; S.featured = null; S.argueOpen = false;
    Chat.clear(); Ticker.band = null;
    go('briefing', 1, true);
  }
  function goWeek() {
    if (inDays()) { goDay(); return; }
    var sc = scenarioNow();
    if (!sc) { goDayZero(); return; }
    S.vote = null; S.resolved = false;
    Ovr.forced = null; Ovr.sel = null;
    go('week', 0, true);
  }
  function go(phase, sub, animate) {
    Director.cancel(); FX.clear(); Overlay.closeTransient(); Endings.stop();
    if (phase !== 'voting') { Timer.stop(); Murmur.stop(); }
    if (phase !== 'credits' && Credits.anim) { Credits.anim.cancel(); Credits.anim = null; }
    if (phase !== S.phase) Ovr.sel = null;
    if (phase !== 'credits') S.ended = false;
    if (['resolving', 'week', 'voting', 'dayzero'].indexOf(phase) === -1) News.clear();
    S.phase = phase; S.sub = sub || 0;
    save();
    render(animate !== false);
    broadcast(true);
  }
  function render(animate) {
    D.documentElement.classList.toggle('rm', RM());
    var p = S.phase;
    if (p !== 'lobby' && p !== 'briefing' && !G()) { S.phase = 'lobby'; p = 'lobby'; }
    if (p !== 'week' && p !== 'voting') { Live.destroy(); setWide(false); }
    if (p === 'lobby') Lobby.render();
    else if (p === 'briefing') renderBriefing(animate);
    else if (p === 'week') renderWeek(animate);
    else if (p === 'voting') renderVoting(animate);
    else if (p === 'resolving') renderResolving(animate && !S.resolved);
    else if (p === 'dayzero') renderDayZero(animate);
    else if (p === 'flip') renderFlip(animate);
    else if (p === 'argue') Argue.render(animate);
    else if (p === 'credits') Credits.render(animate);
    renderOverride();
    Controls.sync();
    Restart.sync();
  }
  function next() {
    if (Overlay.confirm) return;
    if (Overlay.help) { Overlay.toggleHelp(); return; }
    if (Director.running) { Director.skip(); return; }
    switch (S.phase) {
      case 'lobby': startGame(); break;
      case 'briefing':
        if (S.sub < briefLines().length) { S.sub++; save(); renderBriefing(true); broadcast(); }
        else goWeek();
        break;
      case 'week': goVoting(); break;
      case 'voting': lockVotes(); break;
      case 'resolving':
        if (!S.resolved) { renderResolving(false); break; }
        if (inDays()) { goDay(); break; }
        if (scenarioNow()) goWeek(); else goDayZero();
        break;
      case 'dayzero': if (nextDay()) goDay(); else goFlip(); break;
      case 'flip': flipNext(); break;
      case 'argue': if (S.featured) { Argue.unfeature(true); break; } goCredits(); break;
      case 'credits': Credits.skip(); break;
      default: break;
    }
  }
  function back() {
    if (Overlay.confirm || Overlay.help) return;
    if (Director.running) Director.skip();
    switch (S.phase) {
      case 'briefing': if (S.sub > 1) { S.sub--; save(); renderBriefing(false); } else go('lobby', 0, false); break;
      case 'week': if (G() && G().roundIndex === 0 && !inDays()) go('briefing', Math.max(1, briefLines().length), false); break;
      case 'voting': Timer.stop(); S.vote = null; go('week', Live.ctl ? 1 : 0, false); break;
      case 'flip': if (S.sub > 1) { S.sub--; save(); Life.build(S.sub, false); Life.final(S.sub); lifeHint(); broadcast(); } break;
      case 'argue': S.argueOpen = false; go('flip', Endings.ok() ? 8 : 7, false); break;
      case 'credits':
        if (S.ended) { S.ended = false; save(); Credits.render(false); broadcast(); break; }
        S.argueOpen = true; go('argue', 0, false); break;
      default: break;
    }
  }

  /* ================================================================ input */
  function toggleMute() { S.settings.sound = S.settings.sound === false; A.setMuted(!S.settings.sound); save(); Toast.show(S.settings.sound ? 'Sound on' : 'Sound off'); Controls.sync(); if (S.phase === 'lobby') Lobby.render(); }
  function toggleRM() { S.settings.rm = !S.settings.rm; save(); D.documentElement.classList.toggle('rm', RM()); Toast.show(RM() ? 'Reduce motion on' : 'Reduce motion off'); }
  function toggleFull() { safe(function () { if (D.fullscreenElement) D.exitFullscreen(); else D.documentElement.requestFullscreen().catch(function () { /* denied */ }); }); }
  function toggleOvr() {
    if (S.phase === 'week') {
      Ovr.forced = Ovr.forced === true ? null : true;
      Toast.show(Ovr.forced ? 'Override panel opens with the vote' : 'Override panel: automatic');
      return;
    }
    if (S.phase !== 'voting') return;
    Ovr.forced = !Ovr.shown(); renderOverride();
  }

  function callHint(sc, team) {
    var ls = sc ? teamOptions(sc, team).map(function (o) { return String(o.letter); }) : [];
    if (!ls.length) return ui('callNone');
    return fill(ui('callPress'), { r: ls.length > 1 ? ls[0] + '-' + ls[ls.length - 1] : ls[0] }) + (sc.isDay ? '' : ' ' + ui('callOrL'));
  }

  D.addEventListener('keydown', function (e) {
    A.init();
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    var lower = k && k.length === 1 ? k.toLowerCase() : k;
    if (Overlay.confirm) {
      if (Overlay.kind === 'restart') {
        if (k === 'Enter') { e.preventDefault(); playAgain(); }
        else if (k === 'Escape') { e.preventDefault(); Overlay.closeConfirm(); }
        return;
      }
      if (Overlay.kind === 'again') {
        if (lower === 'n' || k === 'Enter') { e.preventDefault(); playAgain(); }
        else if (k === 'Escape') { e.preventDefault(); Overlay.closeConfirm(); }
        return;
      }
      if (lower === 'r') { e.preventDefault(); doReset(e.shiftKey); }
      else if (k === 'Escape' || k === 'n') { e.preventDefault(); Overlay.closeConfirm(); }
      return;
    }
    var handled = true;
    var callPhase = S.phase === 'voting' || S.phase === 'week';
    var callSc = Ovr.sel && callPhase ? scenarioNow() : null;
    var callKey = !!callSc && /^[a-hl]$/.test(lower) && (callSc.isDay ? lower !== 'l' : /^[a-dl]$/.test(lower));
    if (k === ' ' || k === 'Spacebar' || k === 'ArrowRight' || k === 'PageDown') { if (!e.repeat) next(); }
    else if (k === 'ArrowLeft' || k === 'PageUp') back();
    else if (k === 'Escape') { if (Overlay.help) Overlay.toggleHelp(); else if (S.phase === 'argue' && S.featured) Argue.unfeature(true); else if (Ovr.sel) { Ovr.sel = null; renderOverride(); } else handled = false; }
    else if (callKey) {
      var oid = lower === 'l' ? 'leave' : ((teamOptions(callSc, Ovr.sel).filter(function (o) { return String(o.letter).toLowerCase() === lower; })[0] || {}).id);
      if (oid) { var cur = G().overrides && G().overrides[Ovr.sel]; var team = Ovr.sel; Ovr.sel = null; setOverride(team, cur === oid ? null : oid); }
      else Toast.show(T(Ovr.sel).name + ': ' + callHint(callSc, Ovr.sel));
    }
    else if (lower === 'n' && S.phase === 'credits') Overlay.askAgain();
    else if (lower === 'e' && S.phase === 'credits') endGame();
    else if (lower === 'p') Timer.togglePause();
    else if (k === '+' || k === '=') Timer.addMs(10000);
    else if (k === '-' || k === '_') Timer.addMs(-10000);
    else if (lower === 'm') toggleMute();
    else if (lower === 'f') toggleFull();
    else if (lower === 'r' && e.shiftKey && S.phase !== 'lobby') Overlay.askRestart();
    else if (lower === 'r') Overlay.askReset();
    else if (lower === 'o') toggleOvr();
    else if (lower === 'h' || k === '?') Overlay.toggleHelp();
    else if (lower === 'z') toggleRM();
    else if (lower === 'x' && S.phase === 'argue') Argue.hideFeatured();
    else if (lower === 't' && S.phase === 'argue') Argue.input();
    else if (/^[1-4]$/.test(k) && callPhase && RING.indexOf(ALL[Number(k) - 1]) === -1) {
      Toast.show(T(ALL[Number(k) - 1]).name + ': ' + ui('notInGame'));
    }
    else if (/^[1-4]$/.test(k) && callPhase) {
      Ovr.sel = ALL[Number(k) - 1];
      if (S.phase === 'week') Toast.show(T(Ovr.sel).name + ': ' + callHint(scenarioNow(), Ovr.sel));
      else { if (!Ovr.shown()) Ovr.forced = true; renderOverride(); }
    } else handled = false;
    if (handled) e.preventDefault();
  });
  D.addEventListener('pointerdown', function () { A.init(); }, { passive: true });

  var Restart = {
    el: null,
    build: function () {
      var b = this.el = h('button', { id: 'restart', type: 'button', title: 'Restart the game (Shift+R)', 'aria-label': 'Restart the game' }, [h('span', { class: 'rs-i', 'aria-hidden': 'true' }, '\u21BB'), ui('restartLabel')]);
      b.addEventListener('click', function (e) { e.stopPropagation(); A.init(); b.blur(); Overlay.askRestart(); });
      stage.appendChild(b);
      this.sync();
    },
    sync: function () { if (!this.el) return; var on = S.phase !== 'lobby'; this.el.hidden = !on; stage.classList.toggle('has-restart', on); }
  };
  var Controls = {
    el: $('#controls'), t: null,
    build: function () {
      var self = this;
      this.el.innerHTML = '';
      var defs = [['back', 'Back (Left)', back], ['next', 'Next (Space)', next], ['pause', 'Pause timer (P)', function () { Timer.togglePause(); }], ['sound', 'Mute (M)', toggleMute], ['ovr', 'Override panel (O)', toggleOvr], ['plus', 'Type an answer (T)', function () { if (S.phase === 'argue') Argue.input(); }], ['full', 'Fullscreen (F)', toggleFull], ['help', 'Keys (H)', function () { Overlay.toggleHelp(); }]];
      defs.forEach(function (d) {
        var b = h('button', { type: 'button', title: d[1], 'aria-label': d[1], 'data-k': d[0], html: icon(d[0]) });
        b.addEventListener('click', function (e) { e.stopPropagation(); A.init(); d[2](); b.blur(); });
        self.el.appendChild(b);
      });
      D.addEventListener('mousemove', function () { self.peek(); }, { passive: true });
      this.sync();
    },
    peek: function () { var el = this.el; el.classList.add('show'); clearTimeout(this.t); this.t = setTimeout(function () { el.classList.remove('show'); }, 2600); },
    sync: function () {
      var snd = this.el.querySelector('[data-k="sound"]');
      if (snd) snd.innerHTML = icon(S.settings.sound === false ? 'mute' : 'sound');
      var pz = this.el.querySelector('[data-k="pause"]'); if (pz) pz.style.display = S.phase === 'voting' ? '' : 'none';
      var ov = this.el.querySelector('[data-k="ovr"]'); if (ov) ov.style.display = (S.phase === 'voting' || S.phase === 'week') ? '' : 'none';
      var pl = this.el.querySelector('[data-k="plus"]'); if (pl) pl.style.display = S.phase === 'argue' ? '' : 'none';
    }
  };

  /* ================================================================ boot */
  function fatal() {
    var miss = !W.DZContent ? ui('contentMissing') : ui('engineMissing');
    if (overlays.querySelector('.fatal')) return;
    overlays.appendChild(h('div', { class: 'fatal' }, h('div', null, [h('div', { class: 'fatal-t' }, miss), h('div', { class: 'fatal-b' }, 'Open the day-zero folder and start it with node server.js, or check that public/engine.js and public/content.js exist.')])));
  }
  function boot() {
    fitStage();
    W.addEventListener('resize', fitStage);
    D.documentElement.classList.toggle('rm', RM());
    $('#chat-title').textContent = ui('chatTitle');
    setRing(S.game && S.game.teamIds, true);
    Controls.build();
    Restart.build();
    Ticker.update(true);
    if (!E() || !W.DZContent) fatal();
    if (S.phase === 'resolving') S.resolved = true;
    if (S.phase === 'dayzero') S.sub = 1;
    if (S.phase === 'credits') S.sub = 1;
    Live.restore();
    if (S.phase === 'voting' && S.vote && !S.vote.paused && S.vote.endsAt <= nowMs()) {
      render(false);
      lockVotes();
    } else render(false);
    pollInfo();
    W.addEventListener('beforeunload', save);
  }

  W.DZHost = {
    get state() { return S; },
    sim: function (from, type, data) { onNet({ from: from, type: type, data: data || {} }); },
    next: next, back: back, skip: function () { return Director.skip(); },
    news: function () { return { shown: News.count, queued: News.q.length, on: !!News.el }; },
    endings: function () { return { running: Endings.running, ok: Endings.ok() }; },
    bartle: function (label) { return bartleHtml(label); },
    busy: function () { return Director.running; },
    net: NET, scenario: scenarioNow,
    setOverride: setOverride,
    live: function () { return Live.info(); },
    round: function () { return curRound(); },
    nextDay: function () { return !!nextDay(); },
    phone: function () { return phoneState(); },
    ring: function () { return RING.slice(); }
  };

  boot();
})();
