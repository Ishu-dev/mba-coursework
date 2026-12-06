/*
  DAY ZERO phone app. Classic script; needs net.js (DZNet) loaded first.
  Everything on screen comes from the host's latest 'state' message (DESIGN.md section 8).
  The phone sends: hello {}, join {teamId}, vote {round, optionId}, whisper {round, whisperId},
  sentence {text}. It re-sends a join or a vote if the host's state does not show it, so a
  projector reload or a dropped request heals by itself.
*/
(function () {
  'use strict';

  /* ------------------------------------------------------------------ constants */

  var REVEAL_DELAY_MS = 2500;      // result card waits so eyes go to the projector first
  var OFFLINE_BANNER_AFTER_MS = 1500;
  var JOIN_RESEND_MS = 3500;
  var VOTE_RESEND_MS = 3000;
  var SLOW_VOTE_MS = 1500;     // after this, the walk screen's week line says the vote is still sending
  var LEAVE_ARM_MS = 4000;
  var WALK_GOTO_MS = 4500;         // a tapped move must come back from the corridor within this, or we vote directly
  var WALK_LEAVE_MS = 6000;        // time to confirm Leave in the corridor (or tap Leave again)
  var POS_GAP_MS = 400;            // the walker's position goes to the projector at most this often
  var EMOTE_COOLDOWN_MS = 1500;    // matches the server: one emote per phone per 1.5 s
  var TALK_COOLDOWN_MS = 4000;     // corridor talk ("Bol"): DZContent.talk.cooldownMs wins; the server allows 1 per 3 s
  var TOAST_HEARD_MS = 3000;       // a line someone said to you
  var TOAST_SENT_MS = 2400;        // who heard the line you said
  var MAX_SENTENCES = 2;

  var TEAM_ORDER = ['kingfisher', 'myna', 'parakeet', 'bulbul'];
  var TEAMS = {
    kingfisher: { name: 'Kingfisher', color: '#2EA8FF', dark: '#0B3A5C', shape: 'circle' },
    myna: { name: 'Myna', color: '#FFB020', dark: '#5C3E06', shape: 'triangle' },
    parakeet: { name: 'Parakeet', color: '#3DDC84', dark: '#0E4A2B', shape: 'square' },
    bulbul: { name: 'Bulbul', color: '#FF4D5E', dark: '#5C1119', shape: 'diamond' }
  };
  var SUITS = ['diamond', 'spade', 'heart', 'club'];
  var SUIT_NAMES = { diamond: 'Diamonds', spade: 'Spades', heart: 'Hearts', club: 'Clubs' };
  var NUM_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
  var MINUS = '−';

  var SHAPES = {
    circle: '<circle cx="12" cy="12" r="10"/>',
    triangle: '<polygon points="12,2 23,21.5 1,21.5"/>',
    square: '<rect x="2.5" y="2.5" width="19" height="19"/>',
    diamond: '<polygon points="12,1 23,12 12,23 1,12"/>'
  };
  var SUIT_PATHS = {
    diamond: '<path d="M12 1.5 21 12 12 22.5 3 12z"/>',
    heart: '<path d="M12 21.4 10.6 20.1C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.6 11.6z"/>',
    spade: '<path d="M12 1.5C9.2 5.6 3 9.2 3 13.6 3 16.2 5 18.2 7.5 18.2c1.6 0 3-.8 3.8-2L10.2 22.5h3.6l-1.1-6.3c.8 1.2 2.2 2 3.8 2 2.5 0 4.5-2 4.5-4.6C21 9.2 14.8 5.6 12 1.5z"/>',
    club: '<g><circle cx="12" cy="7" r="4.6"/><circle cx="6.6" cy="13.4" r="4.6"/><circle cx="17.4" cy="13.4" r="4.6"/><path d="M10.6 12h2.8l1.3 10.5H9.3z"/></g>'
  };

  /* ------------------------------------------------------------------ tiny helpers */

  function $(id) { return document.getElementById(id); }
  function now() { return Date.now(); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function setText(id, text) { var n = $(id); if (n && n.textContent !== text) n.textContent = text; }
  function hexToRgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return null;
    var v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  function rgba(hex, a) {
    var c = hexToRgb(hex);
    return c ? 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')' : 'rgba(232,228,218,' + a + ')';
  }
  function shade(hex, f) {
    var c = hexToRgb(hex);
    if (!c) return '#22252B';
    return 'rgb(' + c.map(function (x) { return Math.round(x * f); }).join(',') + ')';
  }
  function signed(n) { return n > 0 ? '+' + n : (n < 0 ? MINUS + Math.abs(n) : '0'); }
  function plural(n, one, many) { return n === 1 ? one : many; }
  function sget(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function sset(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function param(name) {
    try { return new URLSearchParams(window.location.search).get(name); } catch (e) { return null; }
  }
  function buzz(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* iOS has no vibrate */ }
  }
  function svg(viewBox, inner, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="' + viewBox + '" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  function shapeSvg(teamId, cls) {
    var meta = TEAMS[teamId] || {};
    return svg('0 0 24 24', SHAPES[meta.shape] || SHAPES.circle, cls || 'shape-mark');
  }
  /* the four player types (Bartle) as pictures: DZContent.suits[s].symbol is an emoji, label the plural name.
     The old card-suit SVG only when the content has no suits at all. */
  function suitInfo(suit) {
    var c = window.DZContent;
    var x = c && c.suits && c.suits[suit];
    return x && typeof x === 'object' ? x : null;
  }
  function suitSvg(suit) {
    var x = suitInfo(suit);
    if (x && x.symbol) return '<span class="suit-emo" aria-hidden="true">' + esc(x.symbol) + '</span>';
    if (window.DZContent && window.DZContent.suits) return '';
    return svg('0 0 24 24', SUIT_PATHS[suit] || '');
  }
  function suitName(suit) {
    var x = suitInfo(suit);
    return x && x.label ? String(x.label) : (SUIT_NAMES[suit] || '');
  }
  /* labels from the engine may start with a suit mark: the old card suits, or the type emoji (with U+FE0F) */
  function stripSuits(s) {
    var out = String(s || '').replace(/(?:[♠-♧]|⚔|🏆|🧭|👥)︎?️?\s*/g, '');
    var c = window.DZContent;
    if (c && c.suits) {
      Object.keys(c.suits).forEach(function (k) {
        var sym = c.suits[k] && c.suits[k].symbol;
        if (typeof sym === 'string' && sym) out = out.split(sym).join('').split(sym.replace(/️/g, '')).join('');
      });
    }
    return out.replace(/️/g, '').replace(/\s{2,}/g, ' ').trim();
  }

  /* Team face: the animal's transparent portrait (DZContent.art.faces), with the team's emoji
     underneath until it loads, or instead of it when there is no portrait. No emoji either: the
     team shape. Phones load only these small portraits, never the large JPEG art. */
  var faceBroken = {};
  function contentTeam(teamId) {
    var c = window.DZContent;
    var list = c && Array.isArray(c.teams) ? c.teams : [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === teamId) return list[i];
    return null;
  }
  function faceSrc(teamId) {
    var c = window.DZContent;
    var p = c && c.art && c.art.faces && c.art.faces[teamId];
    if (typeof p === 'string' && /\.(png|webp|svg)$/i.test(p)) return p.charAt(0) === '/' ? p : '/' + p.replace(/^\.?\//, '');
    return TEAMS[teamId] ? '/assets/art/team-' + teamId + '-face.png' : null; // the art's file name, if content.js has no list
  }
  function teamEmoji(teamId) { var t = contentTeam(teamId); return t && t.emoji ? String(t.emoji) : ''; }
  function glyphHtml(teamId) {
    var src = faceBroken[teamId] ? null : faceSrc(teamId);
    var emo = teamEmoji(teamId);
    var under = emo ? '<span class="emo" aria-hidden="true">' + esc(emo) + '</span>' : shapeSvg(teamId, 'shape');
    var img = src ? '<img alt="" decoding="async" draggable="false" data-team="' + esc(teamId) + '" src="' + esc(src) + '">' : '';
    return '<span class="glyph" style="--tc:' + teamColor(teamId) + '">' + under + img + '</span>';
  }
  function wireGlyphs(root) {
    var imgs = root.querySelectorAll('.glyph img');
    for (var i = 0; i < imgs.length; i++) {
      (function (img) {
        if (img.dataset.wired) return;
        img.dataset.wired = '1';
        var done = function () { if (img.naturalWidth > 0) img.parentNode.classList.add('has-img'); };
        if (img.complete) done();
        img.addEventListener('load', done);
        img.addEventListener('error', function () {
          faceBroken[img.dataset.team] = true;
          if (img.parentNode) img.parentNode.removeChild(img);
        });
      })(imgs[i]);
    }
  }

  /* ------------------------------------------------------------------ app state */

  var app = {
    room: '',
    cid: '',
    conn: null,
    status: 'connecting',
    offlineSince: 0,
    everOnline: false,
    onlineSince: 0,
    S: null,                 // latest state from the host
    screen: null,
    chosenTeam: null,        // the team this phone picked (kept across reloads)
    join: null,              // pending join { teamId, at, attempts, inflight }
    joinGaveUp: false,
    joinRefused: null,       // the team the host last refused (not in this game): the picker says so
    switching: false,
    vote: null,              // { round, week, optionId, sentAt, attempts, confirmed }
    voteInflight: false,
    voteDirty: false,
    myVotes: {},             // week -> optionId the host confirmed
    leaveArmedUntil: 0,
    voteEndsSeen: null,
    voteTotal: 30000,
    revealAt: {},
    buzzed: {},
    whisper: { round: null, id: null, sending: false, note: '' },
    argue: { count: 0, sending: false, showForm: true, last: '', error: '' },
    dzKey: '',
    flipKey: '',
    optionsKey: '',
    chipsKey: '',
    teamsKey: '',
    walker: null,            // DZWalk instance while the corridor is on screen
    walkerKey: '',
    walkerProps: {},
    walkBroken: false,       // no walking engine left (all failed or missing): the plain vote screen
    brokenEngines: {},       // { map: true, walk: true }: an engine that failed once is not used again
    walkerEngine: null,      // 'map' or 'walk', the engine of the walker on screen
    going: null,             // chip tapped, the walker is heading to that door { id, until }
    posSender: null,         // DZNet.throttle for walker positions, while the corridor is live
    posLast: null,           // last position handed to the sender
    emoteUntil: 0,           // emote cooldown end
    emoteFired: null,        // id of the emote button showing the cooldown
    talkUntil: 0,            // "Bol" cooldown end
    talkOpen: false,         // the sheet of lines is open
    talkSeen: null,          // highest phoneState.talk id handled; null until the first state (older ones are history)
    toasts: [],              // queued toasts: { html, cls, ms }
    toastBusy: false,
    voteOpen: null,          // { round, at }: when this phone saw the vote open (server time)
    lastRoundKey: null,      // the round a result belongs to (the host sends no scenario while it resolves)
    lastRoundLabel: '',
    lastDayStatus: null,
    wasOver: false,          // the vote clock had reached zero at the last timer paint
    renderQueued: false
  };

  function lsKey(name) { return 'dz:' + name + ':' + app.room + ':' + app.cid; }
  function loadLocal() {
    app.chosenTeam = TEAMS[sget(lsKey('team'))] ? sget(lsKey('team')) : null;
    try { app.myVotes = JSON.parse(sget(lsKey('votes')) || '{}') || {}; } catch (e) { app.myVotes = {}; }
    var w = sget(lsKey('whisper'));
    if (w) { try { var wj = JSON.parse(w); app.whisper.round = wj.round; app.whisper.id = wj.id; } catch (e) { /* ignore */ } }
    app.argue.count = Number(sget(lsKey('argue')) || 0) || 0;
    app.argue.showForm = app.argue.count < MAX_SENTENCES;
    app.argue.last = sget(lsKey('argueLast')) || '';
    if (app.argue.count > 0) app.argue.showForm = false;
  }
  function saveTeam() { if (app.chosenTeam) sset(lsKey('team'), app.chosenTeam); }
  function saveVotes() { sset(lsKey('votes'), JSON.stringify(app.myVotes)); }

  /* ------------------------------------------------------------------ state accessors */

  function S() { return app.S; }
  function teamList() {
    var s = S();
    var byId = {};
    if (s && Array.isArray(s.teams)) s.teams.forEach(function (t) { if (t && t.id) byId[t.id] = t; });
    var ids = TEAM_ORDER.slice();
    Object.keys(byId).forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
    return ids.filter(function (id) { return byId[id] || TEAMS[id]; }).map(function (id) {
      var t = byId[id] || {};
      var meta = TEAMS[id] || {};
      var ct = contentTeam(id) || {};
      var name = t.name || ct.name || meta.name || id;
      return {
        id: id,
        name: name,
        full: t.full || ct.full || name,    // 'Sheru the Dog'
        animal: t.animal || ct.animal || '',
        color: t.color || meta.color || '#E8E4DA',
        dark: meta.dark || shade(t.color || meta.color, 0.32),
        members: typeof t.members === 'number' ? t.members : 0,
        optedOut: !!t.optedOut,
        shortlists: typeof t.shortlists === 'number' ? t.shortlists : 0
      };
    });
  }
  function team(id) {
    var list = teamList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function teamColor(id) { var t = team(id); return t ? t.color : (TEAMS[id] ? TEAMS[id].color : '#E8E4DA'); }
  function teamName(id) { var t = team(id); return t ? t.name : (TEAMS[id] ? TEAMS[id].name : 'your team'); }
  function teamFull(id) { var t = team(id); return t ? t.full : teamName(id); }
  /* "Team Munna" is the name; where space is tight (header chip, the big lobby name) just "Munna" */
  function teamShort(id) { return String(teamName(id)).replace(/^team\s+/i, ''); }
  /* The teams in this game. The host sends phoneState.teamsInPlay once a game starts (empty teams are
     dropped, at least 2 stay); in the lobby it is absent and all four are open. */
  function teamsInPlay() {
    var s = S();
    var ids = s && Array.isArray(s.teamsInPlay) ? s.teamsInPlay.filter(function (id) { return typeof id === 'string' && id; }) : [];
    return ids.length ? ids : null;
  }
  function inPlay(id) { var ids = teamsInPlay(); return !!id && (!ids || ids.indexOf(id) !== -1); }
  // every list of teams on the phone (picker, standings, the outsider's table) shows only these
  function playingTeams() { return teamList().filter(function (t) { return inPlay(t.id); }); }
  function confirmedTeam() { var s = S(); return (s && s.members && s.members[app.cid]) || null; }
  /* This phone's team. A team that is not in this game counts as none, so the phone shows the picker. */
  function myTeam() {
    var c = confirmedTeam();
    if (c && inPlay(c)) return c;
    var j = app.join ? app.join.teamId : null;
    return j && inPlay(j) ? j : null;
  }
  function teamOut(id) { var t = team(id); return !!(t && t.optedOut); }
  function phase() { var s = S(); return s ? s.phase : null; }
  function scenario() { var s = S(); return (s && s.scenario) || null; }

  /* ----- Day 1 and Day 2 (after Day Zero): the same week / voting / resolving phases with
     state.stage 'day'. Each team gets its own options (scenario.optionsByTeam) and a status
     (scenario.statusByTeam: placed, unplaced or out). There is no Leave on a day. ----- */
  function isDayRound() {
    var s = S();
    var sc = scenario();
    return !!((s && s.stage === 'day') || (sc && (sc.stage === 'day' || /^day\d+$/.test(String(sc.id || '')))));
  }
  function dayNumber(sc) {
    if (sc && typeof sc.day === 'number') return sc.day;
    var m = /^day(\d+)$/.exec(String((sc && sc.id) || ''));
    return m ? Number(m[1]) : null;
  }
  function roundLabel(sc) {
    if (isDayRound()) { var n = dayNumber(sc); return n ? 'Day ' + n : 'Today'; }
    return 'Week ' + (sc && sc.week !== undefined && sc.week !== null ? sc.week : '');
  }
  /* 'Week 5 · CV freeze'; a day titled 'Day 1' is not said twice */
  function kickerFor(sc) {
    var label = roundLabel(sc);
    var title = String((sc && sc.title) || '');
    if (!title) return label;
    return title.toLowerCase().indexOf(label.toLowerCase()) === 0 ? title : label + ' · ' + title;
  }
  /* the key a vote is remembered under: the week number, or the day's scenario id */
  function roundKey(sc) {
    if (!sc) return null;
    if (isDayRound()) return String(sc.id || ('day' + (dayNumber(sc) || '')));
    return sc.week === undefined ? null : sc.week;
  }
  function myOptions(sc) {
    if (!sc) return [];
    var mine = myTeam();
    var by = sc.optionsByTeam;
    if (by && mine && Array.isArray(by[mine])) return by[mine];
    var all = Array.isArray(sc.options) ? sc.options : [];
    var st = myDayStatus(sc);   // all eight day options carry who: 'placed' | 'unplaced'
    if (st && all.some(function (o) { return o && o.who; })) return all.filter(function (o) { return o && o.who === st; });
    return all;
  }
  function leaveAllowed() { return !isDayRound(); }
  function firmsToday(sc) {
    if (!sc) return 0;
    var mine = myTeam();
    var cands = [sc.firmsByTeam && mine ? sc.firmsByTeam[mine] : undefined, sc.firmsOnCampus, sc.firmsToday, sc.firmCount, sc.firms];
    for (var i = 0; i < cands.length; i++) {
      var v = cands[i];
      if (typeof v === 'number' && v > 0) return Math.round(v);
      if (Array.isArray(v) && v.length) return v.length;
    }
    return 0;
  }
  function myDayStatus(sc) {
    var mine = myTeam();
    var by = sc && sc.statusByTeam;
    return (by && mine && by[mine]) || null;
  }
  /* scenario.statusLines[status] from the engine; else content.js ui.dayStatus; else these words */
  function dayStatusText(sc) {
    if (!isDayRound()) return '';
    var st = myDayStatus(sc);
    if (!st) return '';
    var lines = sc && sc.statusLines;
    if (lines && typeof lines[st] === 'string' && lines[st]) return lines[st];
    var n = firmsToday(sc);
    var c = window.DZContent;
    var tpl = c && c.ui && c.ui.dayStatus && c.ui.dayStatus[st];
    if (typeof tpl === 'string' && tpl && (tpl.indexOf('{n}') === -1 || n)) {
      return tpl.replace('{n} firms', n === 1 ? '1 firm' : n + ' firms').replace('{n}', String(n));
    }
    if (st === 'placed') return 'Your team is placed. Today is about the batch.';
    if (st === 'unplaced') return 'Still interviewing. ' + (n ? n + ' ' + plural(n, 'firm', 'firms') + ' on campus today.' : 'Firms are on campus today.');
    if (st === 'out') return 'You left the process. Watch the batch.';
    return '';
  }
  function renderDayStatus(id, sc) {
    var node = $(id);
    if (!node) return;
    var text = dayStatusText(sc);
    node.hidden = !text;
    setText(id, text);
    node.className = 'day-status' + (myDayStatus(sc) === 'placed' ? ' placed' : '');
  }
  function canPickTeam() {
    var p = phase();
    if (!p) return false;
    if (p === 'lobby') return true;
    // late joiners may pick once while weeks are still being played, and so may a phone whose team is not in this game
    var c = confirmedTeam();
    return (!c || !inPlay(c)) && ['briefing', 'week', 'voting', 'resolving'].indexOf(p) !== -1;
  }

  /* ------------------------------------------------------------------ theme */

  var themeTeam = null;
  function applyTheme() {
    var id = myTeam();
    if (id === themeTeam && id) return;
    themeTeam = id;
    var r = document.documentElement.style;
    if (!id) {
      ['--c', '--c-dark', '--c-08', '--c-14', '--c-30'].forEach(function (k) { r.removeProperty(k); });
      return;
    }
    var t = team(id);
    var c = t ? t.color : '#E8E4DA';
    r.setProperty('--c', c);
    r.setProperty('--c-dark', t ? t.dark : '#22252B');
    r.setProperty('--c-08', rgba(c, 0.08));
    r.setProperty('--c-14', rgba(c, 0.14));
    r.setProperty('--c-30', rgba(c, 0.32));
  }

  /* ------------------------------------------------------------------ messages */

  function onMessage(m) {
    if (!m || typeof m !== 'object') return;
    if (m.type === 'state' && m.data && typeof m.data === 'object') {
      app.S = m.data;
      reconcile();
      processTalk();
      processNews();
      scheduleRender();
    } else if (m.type === 'ack' && m.data) {
      onAck(m.data);
    }
  }

  function onAck(d) {
    if (d.what === 'join' && d.ok === false && app.join && app.join.teamId !== confirmedTeam()) {
      // refused: a team not in this game, or a switch after the start. Back to the picker, no resending.
      app.joinRefused = app.join.teamId;
      if (app.chosenTeam === app.join.teamId) app.chosenTeam = confirmedTeam();
      app.join = null;
      scheduleRender();
    }
    if (d.what === 'vote' && d.ok === false && d.reason === 'locked') {
      // the host locked this vote before the change reached it: show the vote it kept, and stop resending
      var s = S();
      var hv = s && s.votes && s.votes[app.cid];
      var v = app.vote && s && app.vote.round === s.roundIndex ? app.vote : null;
      if (v) {
        var changed = !!hv && hv !== v.optionId;
        if (hv) { v.optionId = hv; v.withdrawn = false; }
        if (hv && app.walker) { app.walkerProps.current = hv; app.walkerProps.voteLocked = true; walkerCall('update', { current: hv, voteLocked: true }); }
        v.locked = true;
        v.confirmed = !!hv;
        v.attempts = 99;
        if (changed) showToast('<span class="tt-text">Too late to switch. Your vote stayed on <b>' + esc(voteLetter(hv)) + '</b>.</span>', 'sent lock-toast', 2600);
      }
      scheduleRender();
    }
    if (d.what === 'whisper' && d.ok === false) {
      app.whisper.note = 'A teammate already whispered this week.';
      scheduleRender();
    }
    if (d.what === 'sentence' && d.ok === false) {
      app.argue.error = 'The projector did not take that one. Try a shorter line.';
      scheduleRender();
    }
  }

  function onStatus(status) {
    var was = app.status;
    app.status = status;
    if (status === 'online') {
      app.offlineSince = 0;
      if (!app.everOnline) app.onlineSince = now();
      app.everOnline = true;
      if (was !== 'online') sendHello();
    } else if (!app.offlineSince) {
      app.offlineSince = now();
    }
    scheduleRender();
  }

  function sendHello() {
    var data = {};
    if (app.chosenTeam) data.teamId = app.chosenTeam;
    app.conn.send('host', 'hello', data);
  }

  /* Heal differences between what this phone did and what the host's state shows. */
  function reconcile() {
    var s = S();
    if (!s) return;
    var confirmed = confirmedTeam();
    if (confirmed && inPlay(confirmed)) app.joinRefused = null;
    if (confirmed) {
      app.joinGaveUp = false;
      if (app.join && app.join.teamId === confirmed) app.join = null;
      if (!app.join && app.chosenTeam !== confirmed) { app.chosenTeam = confirmed; saveTeam(); }
    }
    if (app.join && !canPickTeam() && confirmed) app.join = null; // the game moved on; host's team stands
    // a join to a team that is not in this game: the host refuses it, so stop now and show the picker
    if (app.join && !inPlay(app.join.teamId)) { app.joinRefused = app.join.teamId; app.join = null; }
    if (!confirmed && !app.join && app.chosenTeam && canPickTeam() && !app.joinGaveUp && inPlay(app.chosenTeam)) {
      // The host does not have us (a projector reload, or a fresh game). Join again.
      startJoin(app.chosenTeam);
    }
    if (s.phase !== 'lobby') app.switching = false;

    // votes
    var hostVote = s.votes && s.votes[app.cid];
    var sc = s.scenario;
    if (sc && (s.phase === 'week' || s.phase === 'voting')) {
      // the result screen gets no scenario: remember which round this was
      app.lastRoundKey = roundKey(sc);
      app.lastRoundLabel = roundLabel(sc);
      app.lastDayStatus = isDayRound() ? myDayStatus(sc) : null;
    }
    if (s.phase === 'voting') {
      if (!app.voteOpen || app.voteOpen.round !== s.roundIndex) app.voteOpen = { round: s.roundIndex, at: app.conn.serverNow() };
      if (app.vote && app.vote.round !== s.roundIndex) { app.vote = null; app.leaveArmedUntil = 0; }
      if (!app.vote && hostVote) {
        app.vote = { round: s.roundIndex, week: roundKey(sc), optionId: hostVote, sentAt: now(), attempts: 1, confirmed: true };
      }
      // a vote the host locked: its copy wins
      if (app.vote && app.vote.locked && hostVote && hostVote !== app.vote.optionId) app.vote.optionId = hostVote;
      if (app.vote) {
        app.vote.confirmed = app.vote.withdrawn ? !hostVote : hostVote === app.vote.optionId;
        if (app.vote.confirmed && !app.vote.withdrawn && app.vote.week !== null && app.vote.week !== undefined) {
          var mv = app.myVotes[app.vote.week];
          if (!mv || mv.id !== app.vote.optionId) {
            // remember the letter too: the host sends no scenario while a week resolves
            app.myVotes[app.vote.week] = { id: app.vote.optionId, letter: app.vote.optionId === 'leave' ? null : letterFor(sc, app.vote.optionId) };
            saveVotes();
          }
        }
      }
      // track the vote clock so the bar can show the fraction left
      if (s.voteEndsAt && s.voteEndsAt !== app.voteEndsSeen) {
        app.voteEndsSeen = s.voteEndsAt;
        app.voteTotal = Math.max(5000, s.voteEndsAt - app.conn.serverNow());
      }
    } else if (s.phase === 'week') {
      if (app.vote && app.vote.round !== s.roundIndex) app.vote = null;
    }
  }

  /* ------------------------------------------------------------------ actions */

  function startJoin(teamId) {
    if (!TEAMS[teamId] && !team(teamId)) return;
    if (!app.join || app.join.teamId !== teamId) app.join = { teamId: teamId, at: 0, attempts: 0, inflight: false, dirty: false };
    pushJoin();
  }
  function pushJoin() {
    var j = app.join;
    if (!j) return;
    if (j.inflight) { j.dirty = true; return; }
    j.inflight = true;
    j.at = now();
    j.attempts++;
    var teamId = j.teamId;
    var jd = { teamId: teamId };
    var acc = myAcc();
    if (acc) jd.acc = acc;
    app.conn.send('host', 'join', jd).then(function () {
      j.inflight = false;
      if (app.join === j && j.dirty) { j.dirty = false; pushJoin(); }
    });
  }

  function pickTeam(teamId) {
    if (!canPickTeam()) return;
    var current = confirmedTeam();
    app.chosenTeam = teamId;
    saveTeam();
    app.switching = false;
    app.joinGaveUp = false;
    app.joinRefused = null;
    if (current === teamId) { app.join = null; scheduleRender(); return; }
    startJoin(teamId);
    buzz(12);
    scheduleRender();
  }

  function castVote(optionId) {
    var s = S();
    if (!s || s.phase !== 'voting' || timeIsUp()) return;
    var sc = s.scenario;
    if (optionId === 'leave' && !leaveAllowed()) return; // no Leave on Day 1 and Day 2
    if (app.vote && app.vote.round === s.roundIndex && app.vote.optionId === optionId) return;
    if (voteLocked()) { lockedNudge(); return; } // the vote stands: the host would refuse a change
    app.vote = { round: s.roundIndex, week: roundKey(sc), optionId: optionId, t: msSinceVoteOpened(s), sentAt: now(), castAt: now(), attempts: 0, confirmed: false };
    app.leaveArmedUntil = 0;
    buzz(10);
    pushVote();
    scheduleRender();
  }
  /* when the vote opened: the host's own stamp if the state has one, else when this phone first saw it */
  function msSinceVoteOpened(s) {
    var at = (s && (s.voteOpenedAt || s.voteStartedAt)) || (app.voteOpen && app.voteOpen.round === s.roundIndex ? app.voteOpen.at : null);
    if (!at || !app.conn) return null;
    return Math.max(0, Math.round(app.conn.serverNow() - at));
  }
  /* ----- vote lock: a vote stands DZContent.rules.voteLockMs after its last change; the host refuses
     later changes with ack reason 'locked'. No such rule in the content: no lock. ----- */
  function voteLockMs() {
    var r = window.DZContent && window.DZContent.rules;
    var v = r ? Number(r.voteLockMs) : NaN;
    return isFinite(v) && v > 0 ? v : 0;
  }
  function roundVote() { var s = S(); return s && app.vote && app.vote.round === s.roundIndex && !app.vote.withdrawn ? app.vote : null; }
  /* null: no lock in this game, or no vote yet. Else { locked, left }, left being the ms until it locks */
  function lockOf(v) {
    var ms = voteLockMs();
    if (!v || !ms) return null;
    // a vote taken from the host's state (this page loaded after it was cast) has no castAt: it is older than the lock
    if (v.locked || typeof v.castAt !== 'number') return { locked: true, left: 0 };
    var left = v.castAt + ms - now();
    return left > 0 ? { locked: false, left: left } : { locked: true, left: 0 };
  }
  function voteLocked() { var l = lockOf(roundVote()); return !!(l && l.locked); }
  function voteLetter(id) {
    if (id === 'leave') return 'Leave';
    return letterFor(scenario(), id) || '';
  }
  /* what the player is now doing at the chosen place, from DZContent.activities (the map cards name one) */
  function activityDoing(optionId) {
    var C = window.DZContent;
    if (!C || !C.maps || !C.activities || !optionId) return '';
    if (!app.activityOf) {
      var idx = {};
      Object.keys(C.maps).forEach(function (k) {
        var m = C.maps[k];
        (m && m.branches || []).forEach(function (b) {
          (b && b.items || []).forEach(function (it) { if (it && it.option && it.activity && !idx[it.option]) idx[it.option] = it.activity; });
        });
      });
      app.activityOf = idx;
    }
    var a = C.activities[app.activityOf[optionId]];
    return a && typeof a.doing === 'string' ? a.doing : '';
  }
  function lockedLine(id) {
    var doing = activityDoing(id);
    return 'Locked: ' + voteLetter(id) + (doing ? '. ' + doing : '');
  }
  /* a tap on another move after the lock */
  function lockedNudge() {
    var v = roundVote();
    if (!v) return;
    buzz(30);
    if (now() - (app.lockNudgeAt || 0) < 1500) return;
    app.lockNudgeAt = now();
    showToast('<span class="tt-text">Your vote is locked on <b>' + esc(voteLetter(v.optionId)) + '</b>.</span>', 'sent lock-toast', 2200);
  }
  var LOCK_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.3 7V5.3a2.7 2.7 0 0 1 5.4 0V7" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
    '<rect x="3.2" y="7" width="9.6" height="7" rx="1.6" fill="currentColor"/></svg>';
  /* the 3-2-1 ring on the chosen move, then a padlock */
  function paintLock(btn, lk) {
    if (!btn) return;
    var ring = btn.querySelector('.lock-ring');
    if (!lk) { if (ring) ring.parentNode.removeChild(ring); return; }
    if (!ring) {
      ring = document.createElement('i');
      ring.className = 'lock-ring';
      ring.setAttribute('aria-hidden', 'true');
      ring.innerHTML = '<svg class="lr-svg" viewBox="0 0 24 24"><circle class="lr-track" cx="12" cy="12" r="10"/>' +
        '<circle class="lr-arc" cx="12" cy="12" r="10" pathLength="100"/></svg><b class="lr-n"></b><span class="lr-lock">' + LOCK_SVG + '</span>';
      btn.appendChild(ring);
    }
    var n = lk.locked ? '' : String(Math.max(1, Math.ceil(lk.left / 1000)));
    var nEl = ring.querySelector('.lr-n');
    if (nEl.textContent !== n) nEl.textContent = n;
    ring.classList.toggle('done', lk.locked);
    var ms = voteLockMs() || 1;
    var off = lk.locked ? 0 : Math.max(0, Math.min(100, lk.left / ms * 100));
    ring.querySelector('.lr-arc').style.strokeDashoffset = off.toFixed(1);
  }
  /* every move button on the vote and walk screens: the ring on the chosen one, the others off once it locks */
  function paintLocks() {
    var v = roundVote();
    var lk = lockOf(v);
    var chosen = v ? v.optionId : null;
    var locked = !!(lk && lk.locked);
    var btns = document.querySelectorAll('#options .opt, #chips .chip, #leaveBtn, #wLeave');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      var id = b.id === 'leaveBtn' || b.id === 'wLeave' ? 'leave' : b.dataset.id;
      var sel = !!chosen && id === chosen;
      paintLock(b, sel ? lk : null);
      var off = locked && !sel;
      if (b.disabled !== off) b.disabled = off;
      b.classList.toggle('vote-off', off);
    }
    $('s-vote').classList.toggle('vlocked', locked);
    $('wVote').classList.toggle('vlocked', locked);
    if (locked !== !!app.wasVoteLocked) { app.wasVoteLocked = locked; scheduleRender(); } // the status lines change once
  }

  function pushVote() {
    var v = app.vote;
    if (!v) return;
    if (app.voteInflight) { app.voteDirty = true; return; }
    app.voteInflight = true;
    v.sentAt = now();
    v.attempts++;
    var msg = { round: v.round, optionId: v.optionId };
    if (typeof v.t === 'number') msg.t = v.t; // ms from the vote opening to this choice, for the engine
    app.conn.send('host', 'vote', msg).then(function () {
      app.voteInflight = false;
      if (app.voteDirty) { app.voteDirty = false; pushVote(); }
      scheduleRender();
    });
  }

  function onLeaveTap() {
    var s = S();
    if (!s || s.phase !== 'voting' || !leaveAllowed()) return;
    if (app.vote && app.vote.optionId === 'leave') return;
    if (now() < app.leaveArmedUntil) { castVote('leave'); return; }
    app.leaveArmedUntil = now() + LEAVE_ARM_MS;
    buzz(8);
    scheduleRender();
  }

  function sendWhisper(w) {
    var s = S();
    if (!s || app.whisper.sending || app.whisper.round === s.roundIndex) return;
    app.whisper.sending = true;
    app.whisper.note = '';
    var round = s.roundIndex;
    scheduleRender();
    app.conn.send('host', 'whisper', { round: round, whisperId: w.id }).then(function (r) {
      app.whisper.sending = false;
      if (r && r.ok) {
        app.whisper.round = round;
        app.whisper.id = w.id;
        sset(lsKey('whisper'), JSON.stringify({ round: round, id: w.id }));
        buzz(15);
      } else {
        app.whisper.note = 'Could not send. Check your connection and try again.';
      }
      scheduleRender();
    });
  }

  function submitSentence(e) {
    if (e) e.preventDefault();
    var ta = $('argueText');
    var text = String(ta.value || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!text || app.argue.sending || app.argue.count >= MAX_SENTENCES) return;
    app.argue.sending = true;
    app.argue.error = '';
    scheduleRender();
    app.conn.send('host', 'sentence', { text: text }).then(function (r) {
      app.argue.sending = false;
      if (r && r.ok) {
        app.argue.count++;
        app.argue.last = text;
        app.argue.showForm = false;
        sset(lsKey('argue'), String(app.argue.count));
        sset(lsKey('argueLast'), text);
        ta.value = '';
        try { ta.blur(); } catch (er) { /* ignore */ }
        buzz(20);
      } else {
        app.argue.error = 'Could not send. Check your connection and try again.';
      }
      scheduleRender();
    });
  }

  /* ------------------------------------------------------------------ screen choice */

  function decideScreen() {
    if (!app.room) return 'nocode';
    var s = S();
    if (!s) return 'connecting';
    var mine = myTeam();
    if (s.argueOpen) return 'argue';
    switch (s.phase) {
      case 'lobby': return (!mine || app.switching) ? 'pick' : 'lobby';
      case 'briefing': return mine ? 'brief' : 'pick';
      case 'week':
        if (!mine) return 'pick';
        if (teamOut(mine) || (isDayRound() && myDayStatus(s.scenario) === 'out')) return 'outsider';
        return walkerAvailable() && s.scenario ? 'walk' : 'week';
      case 'voting':
        if (!mine) return 'pick';
        if (teamOut(mine) || (isDayRound() && myDayStatus(s.scenario) === 'out')) return 'outsider';
        return walkerAvailable() && s.scenario ? 'walk' : 'vote';
      case 'resolving':
        if (!mine) return 'pick';
        if (myDecision()) return 'result';
        return teamOut(mine) ? 'outsider' : 'result';
      case 'dayzero': return 'dayzero';
      case 'flip':
      case 'argue': return 'flip';
      case 'credits': return 'credits';
      default: return 'watch';
    }
  }

  function myDecision() {
    var s = S();
    var mine = myTeam();
    return (s && s.lastResult && s.lastResult.decisions && mine && s.lastResult.decisions[mine]) || null;
  }

  var WARM = { flip: true, argue: true, credits: true };

  function showScreen(name) {
    if (app.screen === name) return;
    var prev = app.screen;
    app.screen = name;
    var sections = document.querySelectorAll('.screen');
    for (var i = 0; i < sections.length; i++) sections[i].classList.toggle('active', sections[i].id === 's-' + name);
    var warm = !!WARM[name];
    var wasWarm = document.body.classList.contains('warm');
    document.body.classList.toggle('walking', name === 'walk'); // the map screen fits the viewport, no scrolling
    if (prev === 'walk') { closeTalk(); clearToasts(); }
    document.body.classList.toggle('warm', warm);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', warm ? '#F3EBDD' : '#07090D');
    if (warm && !wasWarm && prev) {
      // the board turns over: a 3D flip into the warm world
      var a = $('app');
      a.classList.remove('flipping');
      void a.offsetWidth;
      a.classList.add('flipping');
      setTimeout(function () { a.classList.remove('flipping'); }, 1000);
    }
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ render */

  function scheduleRender() {
    if (app.renderQueued) return;
    app.renderQueued = true;
    var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    raf(function () {
      app.renderQueued = false;
      render();
    });
  }

  function render() {
    try {
      applyTheme();
      var name = decideScreen();
      if (name !== 'walk') destroyWalker();
      showScreen(name);
      renderChrome();
      if (name === 'walk') {
        syncWalker();
        if (!app.walker) {
          // walk.js failed: fall back to the plain week or vote screen
          name = phase() === 'voting' ? 'vote' : 'week';
          showScreen(name);
        }
      }
      var fn = RENDER[name];
      if (fn) fn();
    } catch (err) {
      try { console.error('[play] render failed', err); } catch (e) { /* ignore */ }
    }
  }

  /* ------------------------------------------------------------------ walkable corridor (walk.js) */

  /* The walking engine, in order: DZMap (map.js, the top-down map), then DZWalk (walk.js, the
     corridor, weeks only: it has no day scenes), then the plain buttons. Same API. An engine that
     fails once is skipped for the rest of the game. */
  function walkApi() {
    var W = window;
    var b = app.brokenEngines;
    if (!b.map && W.DZMap && typeof W.DZMap.mount === 'function') return W.DZMap;
    if (isDayRound()) return null;
    if (!b.walk && W.DZWalk && typeof W.DZWalk.mount === 'function') return W.DZWalk;
    return null;
  }
  function engineName(api) { return api && api === window.DZMap ? 'map' : 'walk'; }
  function walkerAvailable() {
    return !!walkApi();
  }

  function walkerFailed(where, err) {
    var name = app.walkerEngine || engineName(walkApi());
    app.brokenEngines[name] = true;
    app.walkBroken = !walkApi();
    try { console.error('[play] ' + name + '.js failed in ' + where + ', using ' + (app.walkBroken ? 'the plain vote screen' : 'the next engine'), err); } catch (e) { /* ignore */ }
    destroyWalker();
    scheduleRender();
  }

  function walkerCall(method, a, b) {
    if (!app.walker) return;
    try {
      if (typeof app.walker[method] === 'function') app.walker[method](a, b);
    } catch (err) { walkerFailed(method, err); scheduleRender(); }
  }

  function destroyWalker() {
    var w = app.walker;
    app.walker = null;
    app.walkerKey = '';
    app.walkerProps = {};
    app.walkerEngine = null;
    app.going = null;
    closeTalk();
    stopPositions();
    if (w) { try { if (typeof w.destroy === 'function') w.destroy(); } catch (e) { /* ignore */ } }
    var host = $('walkHost');
    if (host && host.firstChild) host.innerHTML = '';
  }

  function prefersReducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  /* which moves this phone's team has, as the walker was told them (ids, who and letters) */
  function optionsKey(ops) {
    return (ops || []).map(function (o) { return o ? String(o.id) + ':' + (o.who || '') + ':' + (o.letter || '') : '-'; }).join(',');
  }

  /* Mount, update or replace the corridor to match the host's state. */
  function syncWalker() {
    var s = S();
    var sc = scenario();
    if (!s || !sc || !walkerAvailable()) { destroyWalker(); return; }
    var mine = myTeam();
    var api = walkApi();
    var eng = engineName(api);
    var key = eng + ':' + (sc.id || '') + '#' + s.roundIndex;
    if (app.walker && app.walkerKey !== key) destroyWalker(); // a new week (or another engine): a new walker
    var current = (s.votes && s.votes[app.cid]) || null;
    if (!app.walker) {
      var host = $('walkHost');
      host.innerHTML = '';
      try {
        app.walkerEngine = eng;
        var w = api.mount(host, {
          sceneId: sc.id,
          team: mine,                // DZMap picks the team's sprite
          stage: s.stage || 'week',
          options: myOptions(sc),
          leave: leaveAllowed() ? (sc.leave || sc.leaveOption || { id: 'leave', label: 'Leave the process' }) : null,
          mood: s.mood || 'mid',
          teamColor: teamColor(mine),
          friendName: (sc.friendByTeam && sc.friendByTeam[mine]) || null,
          open: false,
          locked: false,
          voteLocked: voteLocked(),
          current: current,
          acc: myAcc(),              // what this player wears (DZSprites draws it)
          reducedMotion: prefersReducedMotion(),
          onChoose: function (id) { onWalkerChoose(id); },
          onMove: function (pos) { onWalkerMove(pos); }
        });
        if (!w || typeof w !== 'object') throw new Error('mount returned nothing');
        app.walker = w;
        app.walkerKey = key;
        app.walkerProps = { open: false, locked: false, voteLocked: voteLocked(), current: current, mood: s.mood || 'mid', optsKey: optionsKey(myOptions(sc)) };
      } catch (err) {
        walkerFailed('mount', err);
        return;
      }
    }
    // this team's moves changed after mounting (optionsByTeam or statusByTeam arrived late, a new day):
    // the walker relocks its cards in place; if it cannot show them it says false and gets mounted again
    var ops = myOptions(sc);
    var ok = optionsKey(ops);
    if (ok !== app.walkerProps.optsKey) {
      app.walkerProps.optsKey = ok;
      var shown = true;
      try { if (typeof app.walker.update === 'function') shown = app.walker.update({ options: ops }); }
      catch (err) { walkerFailed('update', err); scheduleRender(); return; }
      if (shown === false) {
        destroyWalker();
        syncWalker();
        return;
      }
    }
    var left = timeLeft();
    var patch = {};
    var open = s.phase === 'voting';
    var locked = open && left !== null && left <= 0;
    if (open !== app.walkerProps.open) patch.open = open;
    if (locked !== app.walkerProps.locked) patch.locked = locked;
    if (current !== app.walkerProps.current) patch.current = current;
    var vlock = open && voteLocked();
    if (vlock !== !!app.walkerProps.voteLocked) patch.voteLocked = vlock;
    if ((s.mood || 'mid') !== app.walkerProps.mood) patch.mood = s.mood || 'mid';
    if (Object.keys(patch).length) {
      for (var k in patch) if (Object.prototype.hasOwnProperty.call(patch, k)) app.walkerProps[k] = patch[k];
      if (patch.locked) stopPositions(); // votes are locked: the projector no longer needs positions
      walkerCall('update', patch);
    }
  }

  /* ----- live corridor: positions and emotes for the projector ----- */

  function stopPositions() {
    if (app.posSender) { try { app.posSender.stop(); } catch (e) { /* ignore */ } }
    app.posSender = null;
    app.posLast = null;
  }

  function clip(v) { return v === null || v === undefined ? null : String(v).slice(0, 40); }
  /* DZMap reports a point { x, y } (as p, or as x and y); passed on untouched, if it is small */
  function opaquePoint(pos) {
    var p = pos.p;
    if ((p === undefined || p === null) && typeof pos.x === 'number' && typeof pos.y === 'number') p = { x: pos.x, y: pos.y };
    if (p === undefined || p === null) return null;
    try { return JSON.stringify(p).length <= 200 ? p : null; } catch (e) { return null; }
  }

  /* The walker reports where the player is. Sent at most every POS_GAP_MS, newest wins, a change
     of mode or item goes at once, and the last position is always sent when the player stops. */
  function onWalkerMove(pos) {
    var s = S();
    if (!pos || typeof pos !== 'object' || !s || !app.walker || app.walkerProps.locked || !app.conn) return;
    if (s.phase !== 'week' && s.phase !== 'voting') return;
    var u = Number(pos.u);
    var d = {
      round: s.roundIndex,
      stage: s.stage || 'week',
      p: opaquePoint(pos),
      u: pos.u !== undefined && pos.u !== null && isFinite(u) ? u : null,
      mode: clip(pos.mode),
      item: clip(pos.item),
      near: clip(pos.near),
      face: Number(pos.face) < 0 ? -1 : 1
    };
    var acc = myAcc();
    if (acc) d.acc = acc;
    var sig = JSON.stringify(d);
    var last = app.posLast;
    if (last && last.sig === sig) return; // nothing new
    var urgent = !last || last.d.mode !== d.mode || last.d.item !== d.item || last.d.round !== d.round;
    app.posLast = { sig: sig, d: d, raw: pos };
    if (!app.posSender) {
      if (!window.DZNet || typeof window.DZNet.throttle !== 'function') return;
      app.posSender = window.DZNet.throttle(function (v) { return app.conn.send('host', 'pos', v, { volatile: true }); }, POS_GAP_MS);
    }
    app.posSender.push(d, urgent);
  }

  function emoteList() {
    var c = window.DZContent;
    var list = c && Array.isArray(c.emotes) ? c.emotes : [];
    return list.filter(function (e) { return e && typeof e.id === 'string' && /^[a-z0-9_-]{1,20}$/.test(e.id) && e.glyph; }).slice(0, 4);
  }

  function buildEmotes() {
    var bar = $('emotes');
    if (!bar || bar.dataset.built) return;
    bar.dataset.built = '1';
    var list = emoteList();
    var T = talkContent();
    if (!list.length && !T) { bar.hidden = true; return; }
    bar.innerHTML = list.map(function (e) {
      return '<button type="button" class="emote" data-id="' + esc(e.id) + '" aria-label="' + esc(e.label || e.id) + '">' +
        '<span class="emote-glyph" aria-hidden="true">' + esc(e.glyph) + '</span><i class="emote-cd" aria-hidden="true"></i></button>';
    }).join('') + (T ? '<button type="button" class="talk-btn" id="talkBtn" aria-haspopup="dialog" aria-expanded="false">' +
      '<span class="talk-glyph" aria-hidden="true">💬</span><span class="talk-label">' + esc(T.button || 'Bol') + '</span>' +
      '<i class="talk-cd" aria-hidden="true"></i></button>' : '');
    bar.classList.toggle('has-talk', !!T);
    var btns = bar.querySelectorAll('.emote');
    for (var i = 0; i < btns.length; i++) {
      (function (b) { b.addEventListener('click', function () { onEmoteTap(b.dataset.id); }); })(btns[i]);
    }
    var tb = $('talkBtn');
    if (tb) tb.addEventListener('click', function () { if (app.talkOpen) closeTalk(); else openTalk(); });
  }

  function onEmoteTap(id) {
    var s = S();
    var t = now();
    if (!s || !app.walker || !app.conn || t < app.emoteUntil) return;
    var e = null;
    emoteList().forEach(function (x) { if (x.id === id) e = x; });
    if (!e) return;
    app.emoteUntil = t + EMOTE_COOLDOWN_MS;
    app.emoteFired = id;
    buzz(8);
    app.conn.send('host', 'emote', { kind: e.id, round: s.roundIndex }, { volatile: true });
    // your own character shows it too; a failure here is cosmetic, so it never switches the corridor off
    if (app.walker && typeof app.walker.emote === 'function') {
      try { app.walker.emote(e.glyph); } catch (err) { try { console.warn('[play] walker.emote failed', err); } catch (x) { /* ignore */ } }
    }
    renderEmotes();
  }

  function renderEmotes() {
    var bar = $('emotes');
    if (!bar) return;
    var cooling = now() < app.emoteUntil;
    bar.classList.toggle('cooling', cooling);
    var btns = bar.querySelectorAll('.emote');
    for (var i = 0; i < btns.length; i++) {
      var fired = cooling && btns[i].dataset.id === app.emoteFired;
      if (fired && !btns[i].classList.contains('fired')) {
        btns[i].classList.add('fired');
      } else if (!fired) btns[i].classList.remove('fired');
      btns[i].disabled = cooling;
    }
    if (!cooling) app.emoteFired = null;
  }

  /* ----- corridor talk ("Bol"): a canned line to whoever is nearest on the map -----
     The phone sends { line, round } (volatile, like an emote). The host picks the nearest other player
     and lists it in phoneState.talk; this phone shows a toast for lines it said and lines said to it. */
  function talkContent() {
    var c = window.DZContent;
    var T = c && c.talk;
    return T && Array.isArray(T.lines) && T.lines.length ? T : null;
  }
  function talkText(id) {
    var T = talkContent();
    if (!T) return '';
    for (var i = 0; i < T.lines.length; i++) if (T.lines[i] && T.lines[i].id === id) return String(T.lines[i].text || '');
    return '';
  }
  function fillText(tpl, vars) {
    return String(tpl || '').replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m; });
  }
  function talkCooldownMs() { var T = talkContent(); return T && T.cooldownMs > 0 ? T.cooldownMs : TALK_COOLDOWN_MS; }
  // only on the map, while a week (or day) is being read or voted, for a team still in the process
  function talkAvailable() {
    var s = S();
    if (!s || !talkContent() || !app.walker || !app.conn || app.screen !== 'walk') return false;
    if (s.talkOn === false) return false; // the presenter switched talk off in the lobby
    if (s.phase !== 'week' && s.phase !== 'voting') return false;
    var mine = myTeam();
    if (!mine || teamOut(mine)) return false;
    return !(isDayRound() && myDayStatus(s.scenario) === 'out');
  }
  // say / heard on the phone's own map: cosmetic, so a failure never switches the map off
  function walkerExtra(method, a, b) {
    var w = app.walker;
    if (!w || typeof w[method] !== 'function') return;
    try { w[method](a, b); } catch (err) { try { console.warn('[play] walker.' + method + ' failed', err); } catch (x) { /* ignore */ } }
  }

  function ensureTalkSheet() {
    var sheet = $('talkSheet');
    if (sheet) return sheet;
    var sw = $('s-walk'), T = talkContent();
    if (!sw || !T) return null;
    var veil = document.createElement('div');
    veil.className = 'talk-veil';
    veil.id = 'talkVeil';
    veil.hidden = true;
    veil.addEventListener('click', function () { closeTalk(); }); // a tap outside closes the sheet, nothing else
    sheet = document.createElement('div');
    sheet.className = 'talk-sheet';
    sheet.id = 'talkSheet';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', T.title || 'Say a line');
    sheet.innerHTML = '<div class="talk-head"><span class="talk-title">' + esc(T.title || '') + '</span>' +
      '<button type="button" class="talk-x" aria-label="Close">' +
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg></button></div>' +
      '<div class="talk-lines">' + T.lines.map(function (l) {
        return '<button type="button" class="talk-line" data-id="' + esc(l.id) + '">' + esc(l.text) + '</button>';
      }).join('') + '</div>';
    sheet.querySelector('.talk-x').addEventListener('click', function () { closeTalk(); });
    var lines = sheet.querySelectorAll('.talk-line');
    for (var i = 0; i < lines.length; i++) {
      (function (b) { b.addEventListener('click', function () { sayLine(b.dataset.id); }); })(lines[i]);
    }
    sw.appendChild(veil);
    sw.appendChild(sheet);
    return sheet;
  }
  // the sheet rises from the emote row over the lower map: the timer and the moves stay in view
  function placeTalkSheet() {
    var sheet = $('talkSheet'), sw = $('s-walk'), em = $('emotes'), host = $('walkHost');
    if (!sheet || !sw || !em || !host) return;
    var swr = sw.getBoundingClientRect(), emr = em.getBoundingClientRect(), hr = host.getBoundingClientRect();
    sheet.style.top = Math.round(emr.top - swr.top + sw.scrollTop) + 'px';
    sheet.style.maxHeight = Math.max(150, Math.round(emr.top - hr.top - 10)) + 'px';
  }
  function openTalk() {
    if (!talkAvailable() || now() < app.talkUntil) return;
    var sheet = ensureTalkSheet();
    if (!sheet) return;
    app.talkOpen = true;
    placeTalkSheet();
    $('talkVeil').hidden = false;
    sheet.hidden = false;
    var tb = $('talkBtn');
    if (tb) tb.setAttribute('aria-expanded', 'true');
    buzz(6);
  }
  function closeTalk() {
    app.talkOpen = false;
    var sheet = $('talkSheet'), veil = $('talkVeil'), tb = $('talkBtn');
    if (sheet) sheet.hidden = true;
    if (veil) veil.hidden = true;
    if (tb) tb.setAttribute('aria-expanded', 'false');
  }
  function sayLine(id) {
    var s = S();
    var t = now();
    var text = talkText(id);
    if (!text || !talkAvailable() || t < app.talkUntil) { closeTalk(); return; }
    app.talkUntil = t + talkCooldownMs();
    closeTalk();
    buzz(10);
    app.conn.send('host', 'talk', { line: id, round: s.roundIndex }, { volatile: true });
    walkerExtra('say', text); // your own bubble over your character
    renderTalk();
    setTimeout(scheduleRender, app.talkUntil - t + 40); // Bol comes back when the cooldown ends
  }
  function renderTalk() {
    var tb = $('talkBtn');
    if (!tb) return;
    // talk switched off on the projector: no Bol button at all, the emotes take the row
    var off = !!(S() && S().talkOn === false);
    tb.hidden = off;
    $('emotes').classList.toggle('has-talk', !off);
    var ok = talkAvailable();
    var cooling = now() < app.talkUntil;
    if (app.talkOpen && (!ok || cooling)) closeTalk();
    if (app.talkOpen) placeTalkSheet();
    tb.disabled = !ok || cooling;
    tb.classList.toggle('cooling', cooling);
    tb.style.setProperty('--talk-cd', talkCooldownMs() + 'ms');
  }

  /* phoneState.talk: [{ id, by, from, to, toTeam, line, round }]. Each new entry is handled once: a toast
     for a line this phone said (who heard it), or for a line said to this phone (with a buzz). */
  /* ----- accessories: something small to wear, so two players in one team look different.
     A default from the cid, a row on the lobby card after the team pick, and a sheet from the header chip. ----- */
  var ACC_EMOJI = { cap: '🧢', shades: '🕶️', specs: '👓', beanie: '🧶', headphones: '🎧',
    bow: '🎀', crown: '👑', flower: '🌸' };
  function accList() {
    var c = window.DZContent;
    var list = c && Array.isArray(c.accessories) ? c.accessories : [];
    return list.filter(function (a) { return a && typeof a.id === 'string' && /^[a-z0-9_-]{1,20}$/.test(a.id); });
  }
  function accValid(id) { return typeof id === 'string' && accList().some(function (a) { return a.id === id; }); }
  /* a stable pick from the cid, never 'none' */
  function defaultAcc() {
    var all = accList();
    var pool = all.filter(function (a) { return a.id !== 'none'; });
    if (!pool.length) return all.length ? all[0].id : null;
    var h = 2166136261, str = String(app.cid || '');
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return pool[h % pool.length].id;
  }
  function myAcc() {
    if (!accList().length) return null;
    if (app.acc === undefined) { var saved = sget(lsKey('acc')); app.acc = accValid(saved) ? saved : null; }
    return accValid(app.acc) ? app.acc : defaultAcc();
  }
  function setAcc(id) {
    closeAccSheet();
    if (!accValid(id) || id === myAcc()) { scheduleRender(); return; }
    app.acc = id;
    sset(lsKey('acc'), id);
    buzz(10);
    var mine = confirmedTeam();
    if (mine && app.conn) app.conn.send('host', 'join', { teamId: mine, acc: id }); // same team again: the host keeps the newest acc
    if (app.walker) walkerCall('update', { acc: id });
    if (app.posLast) onWalkerMove(app.posLast.raw || {}); // the projector's corridor gets it with the next position
    scheduleRender();
  }
  /* DZSprites (sprites.js) draws the animal wearing it, when that file is there; else the face and an emoji */
  function accPreview(box, teamId, accId) {
    box.innerHTML = '';
    var sp = window.DZSprites;
    if (sp && typeof sp.frame === 'function' && teamId) {
      try {
        var f = sp.frame(teamId, 0, 0, accId);
        if (f && f.width && f.height) {
          var cv = document.createElement('canvas');
          cv.width = f.width * 2;
          cv.height = f.height * 2;
          var ctx = cv.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(f, 0, 0, cv.width, cv.height);
          cv.className = 'acc-sprite';
          box.appendChild(cv);
          return;
        }
      } catch (e) { /* fall back to the emoji */ }
    }
    box.innerHTML = '<span class="acc-face">' + glyphHtml(teamId) + '</span>' +
      (ACC_EMOJI[accId] ? '<span class="acc-emo" aria-hidden="true">' + ACC_EMOJI[accId] + '</span>' : '');
    wireGlyphs(box);
  }
  function fillAccGrid(grid, teamId) {
    var cur = myAcc();
    var key = teamId + '|' + cur + '|' + (window.DZSprites ? 1 : 0);
    if (grid.dataset.key === key) return;
    grid.dataset.key = key;
    var list = accList();
    if (grid.children.length !== list.length) {
      grid.innerHTML = list.map(function (a) {
        return '<button type="button" class="acc-opt" role="radio" data-acc="' + esc(a.id) + '"><span class="acc-prev"></span>' +
          '<span class="acc-name">' + esc(a.label || a.id) + '</span></button>';
      }).join('');
      var btns = grid.querySelectorAll('.acc-opt');
      for (var i = 0; i < btns.length; i++) {
        (function (b) { b.addEventListener('click', function () { setAcc(b.dataset.acc); }); })(btns[i]);
      }
      grid.dataset.team = '';
    }
    var opts = grid.querySelectorAll('.acc-opt');
    var redraw = grid.dataset.team !== teamId + (window.DZSprites ? ':s' : '');
    grid.dataset.team = teamId + (window.DZSprites ? ':s' : '');
    for (var j = 0; j < opts.length; j++) {
      var on = opts[j].dataset.acc === cur;
      opts[j].classList.toggle('on', on);
      opts[j].setAttribute('aria-checked', on ? 'true' : 'false');
      if (redraw) accPreview(opts[j].querySelector('.acc-prev'), teamId, opts[j].dataset.acc);
    }
  }
  function ensureAccRow() {
    var row = $('accRow');
    if (row) return row;
    var card = $('idCard');
    if (!card) return null;
    row = document.createElement('div');
    row.className = 'acc-row';
    row.id = 'accRow';
    row.innerHTML = '<p class="acc-kick mono">Wear something <span class="acc-note">Change it later: tap your animal at the top</span></p>' +
      '<div class="acc-grid" role="radiogroup" aria-label="Something to wear"></div>';
    card.parentNode.insertBefore(row, card.nextSibling);
    return row;
  }
  function ensureAccSheet() {
    var sh = $('accSheet');
    if (sh) return sh;
    var veil = document.createElement('div');
    veil.className = 'acc-veil';
    veil.id = 'accVeil';
    veil.hidden = true;
    veil.addEventListener('click', closeAccSheet);
    sh = document.createElement('div');
    sh.className = 'acc-sheet';
    sh.id = 'accSheet';
    sh.setAttribute('role', 'dialog');
    sh.setAttribute('aria-label', 'Something to wear');
    sh.hidden = true;
    sh.innerHTML = '<p class="acc-kick mono">Wear something</p><div class="acc-grid" role="radiogroup" aria-label="Something to wear"></div>';
    document.body.appendChild(veil);
    document.body.appendChild(sh);
    return sh;
  }
  function openAccSheet() {
    var mine = myTeam();
    if (!mine || !accList().length) return;
    var sh = ensureAccSheet();
    fillAccGrid(sh.querySelector('.acc-grid'), mine);
    $('accVeil').hidden = false;
    sh.hidden = false;
    app.accOpen = app.screen;
    $('teamChip').setAttribute('aria-expanded', 'true');
  }
  function closeAccSheet() {
    if (!app.accOpen) return;
    app.accOpen = null;
    var sh = $('accSheet');
    if (sh) sh.hidden = true;
    var v = $('accVeil');
    if (v) v.hidden = true;
    $('teamChip').setAttribute('aria-expanded', 'false');
  }
  function renderAcc() {
    var on = accList().length > 0;
    var mine = myTeam();
    var row = on && app.screen === 'lobby' && mine && confirmedTeam() === mine ? ensureAccRow() : $('accRow');
    if (row) {
      row.hidden = !(on && app.screen === 'lobby' && mine && confirmedTeam() === mine);
      if (!row.hidden) fillAccGrid(row.querySelector('.acc-grid'), mine);
    }
    if (app.accOpen && (app.accOpen !== app.screen || !mine)) closeAccSheet(); // the game moved on under the sheet
    if (app.accOpen && mine) fillAccGrid($('accSheet').querySelector('.acc-grid'), mine);
    var chip = $('teamChip');
    chip.classList.toggle('tappable', on && !!mine);
    if (on && mine) { chip.setAttribute('role', 'button'); chip.tabIndex = 0; chip.setAttribute('aria-label', teamName(mine) + ': change what you wear'); }
  }

  /* ----- batch news: public actions (phoneState.news, the last 3), each shown once as a banner at the top ----- */
  var NEWS_MS = 5000;
  function processNews() {
    var s = S();
    if (!s || !Array.isArray(s.news) || !s.news.length) return;
    if (!app.newsSeen) {
      try { app.newsSeen = JSON.parse(sget(lsKey('news')) || '[]'); } catch (e) { app.newsSeen = []; }
      if (!Array.isArray(app.newsSeen)) app.newsSeen = [];
      app.newsQueue = [];
    }
    var added = false;
    s.news.forEach(function (n) {
      if (!n || n.id === undefined || n.id === null || typeof n.text !== 'string' || !n.text.trim()) return;
      var k = String(n.id) + '|' + n.text; // ids restart with a new game in the same room: the text tells them apart
      if (app.newsSeen.indexOf(k) !== -1) return;
      app.newsSeen.push(k);
      app.newsQueue.push(n);
      added = true;
    });
    if (!added) return;
    app.newsSeen = app.newsSeen.slice(-40);
    sset(lsKey('news'), JSON.stringify(app.newsSeen));
    if (!app.newsBusy) nextNews();
  }
  function ensureNews() {
    var el = $('newsBanner');
    if (el) return el;
    el = document.createElement('div');
    el.className = 'news-banner';
    el.id = 'newsBanner';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.hidden = true;
    el.addEventListener('click', function () { if (app.newsCurrent) hideNews(app.newsCurrent); });
    document.body.appendChild(el);
    return el;
  }
  function nextNews() {
    var el = ensureNews();
    var n = app.newsQueue.shift();
    if (!n) { app.newsBusy = false; app.newsCurrent = null; el.classList.remove('show'); el.hidden = true; return; }
    app.newsBusy = true;
    var known = !!(n.team && (TEAMS[n.team] || team(n.team)));
    el.style.setProperty('--tc', known ? teamColor(n.team) : '');
    el.innerHTML = (known ? '<span class="tt-face">' + glyphHtml(n.team) + '</span>' : '') +
      '<span class="nb-body"><span class="nb-kick mono">Batch news</span><span class="nb-text">' + esc(n.text) + '</span></span>';
    wireGlyphs(el);
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('show');
    app.newsCurrent = n;
    buzz(15);
    clearTimeout(app.newsTimer);
    app.newsTimer = setTimeout(function () { hideNews(n); }, NEWS_MS);
  }
  function hideNews(n) {
    if (app.newsCurrent !== n) return;
    app.newsCurrent = null;
    clearTimeout(app.newsTimer);
    var el = $('newsBanner');
    if (el) el.classList.remove('show');
    setTimeout(nextNews, 240);
  }

  function processTalk() {
    var s = S();
    var list = s && Array.isArray(s.talk) ? s.talk : [];
    var top = app.talkSeen;
    var maxId = 0;
    list.forEach(function (e) { var id = Number(e && e.id) || 0; if (id > maxId) maxId = id; });
    if (top === null) { app.talkSeen = maxId; return; } // the first state after loading: earlier lines are history
    var T = talkContent();
    list.forEach(function (e) {
      var id = Number(e && e.id) || 0;
      if (!e || id <= top || !T) return;
      if (e.round !== s.roundIndex || app.screen !== 'walk') return; // stale, or this phone is not on the map
      var text = talkText(e.line);
      if (!text) return;
      if (e.by === app.cid) {
        var msg = e.to && e.toTeam ? fillText(T.sentTo, { team: teamName(e.toTeam) }) : (T.toCorridor || '');
        if (msg) showToast('<span class="tt-mark" aria-hidden="true">💬</span><span class="tt-text">' + esc(msg) + '</span>', 'sent', TOAST_SENT_MS);
      } else if (e.to === app.cid) {
        var who = fillText(T.who || 'A {team}', { team: teamName(e.from) });
        var line = fillText(T.heard || '{who}: {text}', { who: who, text: text });
        showToast('<span class="tt-face">' + glyphHtml(e.from) + '</span><span class="tt-text">' + esc(line) + '</span>', 'heard', TOAST_HEARD_MS, e.from);
        buzz(40);
        walkerExtra('heard', text, e.from);
      }
    });
    if (maxId > top) app.talkSeen = maxId;
  }

  function ensureToast() {
    var el = $('talkToast');
    if (el) return el;
    el = document.createElement('div');
    el.className = 'talk-toast';
    el.id = 'talkToast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.hidden = true;
    document.body.appendChild(el);
    return el;
  }
  function showToast(html, cls, ms, teamId) {
    app.toasts.push({ html: html, cls: cls, ms: ms, team: teamId || null });
    while (app.toasts.length > 3) app.toasts.shift();
    if (!app.toastBusy) nextToast();
  }
  function nextToast() {
    var el = ensureToast();
    var t = app.toasts.shift();
    if (!t) { app.toastBusy = false; el.classList.remove('show'); el.hidden = true; return; }
    app.toastBusy = true;
    el.className = 'talk-toast ' + t.cls;
    el.style.setProperty('--tc', t.team ? teamColor(t.team) : '');
    el.innerHTML = t.html;
    wireGlyphs(el);
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('show');
    var mine = t;
    setTimeout(function () {
      if (app.toastCurrent !== mine) return;
      el.classList.remove('show');
      setTimeout(function () { if (app.toastCurrent === mine) nextToast(); }, 220);
    }, t.ms);
    app.toastCurrent = mine;
  }
  function clearToasts() {
    app.toasts = [];
    app.toastCurrent = null;
    app.toastBusy = false;
    var el = $('talkToast');
    if (el) { el.classList.remove('show'); el.hidden = true; }
  }

  /* The player walked through a door (the walker already confirmed a Leave). */
  function onWalkerChoose(id) {
    app.going = null;
    var s = S();
    if (!s || s.phase !== 'voting') return;
    if (!id) { withdrawVote(); return; }   // walked out of the place before the lock
    if (String(id) === 'leave' && !leaveAllowed()) return;
    var v = roundVote();
    if (v && v.optionId !== String(id) && voteLocked()) {
      // the corridor already marked the new place as the vote: put it back on the locked one
      walkerCall('update', { current: v.optionId });
      app.walkerProps.current = v.optionId;
    }
    castVote(String(id));
  }

  /* stepping out of a place before the lock runs out takes the vote back: the host clears it */
  function withdrawVote() {
    var s = S(), v = roundVote();
    if (!s || s.phase !== 'voting' || !v) return;
    if (voteLocked()) { lockedNudge(); return; }
    app.vote = { round: s.roundIndex, week: roundKey(s.scenario), optionId: null, withdrawn: true, sentAt: now(), attempts: 0, confirmed: false };
    app.leaveArmedUntil = 0;
    buzz(8);
    pushVote();
    scheduleRender();
  }

  function onChipTap(id) {
    var s = S();
    if (!s || s.phase !== 'voting' || timeIsUp()) return;
    if (id === 'leave' && !leaveAllowed()) return;
    if (app.walker) {
      // A second tap on Leave while the corridor asks for confirmation counts as the confirmation.
      if (id === 'leave' && app.going && app.going.id === 'leave') { app.going = null; castVote('leave'); return; }
      app.going = { id: id, until: now() + (id === 'leave' ? WALK_LEAVE_MS : WALK_GOTO_MS) };
      walkerCall('goTo', id, { enter: true });
      scheduleRender();
      return;
    }
    if (id === 'leave') onLeaveTap();
    else castVote(id);
  }

  function renderChrome() {
    // connection indicator
    var net = $('net');
    var st = app.status;
    net.className = 'net ' + st;
    setText('netLabel', st === 'online' ? 'Live' : (st === 'offline' ? 'Offline' : 'Joining'));
    // banner after a short grace period, only once we have been in the game
    var off = app.offlineSince && (now() - app.offlineSince > OFFLINE_BANNER_AFTER_MS) && app.everOnline && app.S;
    $('banner').classList.toggle('show', !!off);
    if (off) {
      var secs = (now() - app.offlineSince) / 1000;
      setText('bannerText', secs > 12 ? 'Still reconnecting. Check Wi-Fi or mobile data.' : 'Reconnecting. Your team and vote are kept.');
    }
    // team chip
    var chip = $('teamChip');
    var mine = myTeam();
    var show = !!(mine && app.screen !== 'pick' && app.screen !== 'lobby');
    chip.hidden = !show;
    if (show && chip.dataset.team !== mine) {
      chip.dataset.team = mine;
      chip.innerHTML = glyphHtml(mine) + '<span class="team-chip-name">' + esc(teamShort(mine)) + '</span>';
      wireGlyphs(chip);
    }
    renderAcc();
  }

  var RENDER = {
    connecting: renderConnecting,
    pick: renderPick,
    lobby: renderLobby,
    brief: renderBrief,
    week: renderWeek,
    vote: renderVote,
    walk: renderWalk,
    result: renderResult,
    outsider: renderOutsider,
    dayzero: renderDayZero,
    flip: renderFlip,
    argue: renderArgue
  };

  function renderConnecting() {
    var text, sub = app.room ? 'Game ' + app.room : '';
    var showChange = false;
    if (app.status === 'online') {
      var waited = now() - (app.onlineSince || now());
      text = 'Connected. Waiting for the projector.';
      if (waited > 8000) {
        text = 'Connected, but no game with code ' + app.room + ' is running yet. Check the code on the projector.';
        showChange = true;
      }
    } else if (app.status === 'offline') {
      var down = now() - (app.offlineSince || now());
      text = down > 10000 ? 'Still cannot reach the game. Check that you are online, then reload this page.' : 'Cannot reach the game yet. Retrying.';
      showChange = down > 10000;
    } else {
      text = 'Connecting to the game';
    }
    setText('connText', text);
    setText('connSub', sub);
    $('connChange').hidden = !showChange;
  }

  /* ----- pick a team ----- */
  function renderPick() {
    var list = playingTeams();
    var box = $('teamList');
    var key = list.map(function (t) { return t.id + ':' + t.color + ':' + t.full; }).join('|');
    if (app.teamsKey !== key) {
      app.teamsKey = key;
      box.innerHTML = list.map(function (t) {
        return '<button type="button" class="team-btn" data-team="' + esc(t.id) + '" style="--tc:' + t.color + ';--tc-10:' + rgba(t.color, 0.1) + ';--tc-20:' + rgba(t.color, 0.22) + '">' +
          glyphHtml(t.id) +
          '<span><span class="t-name">' + esc(t.full) + shapeSvg(t.id) + '</span><span class="t-sub">Tap to join</span></span>' +
          '<span class="t-count"><span class="t-num">0</span><span class="t-num-label">joined</span></span>' +
          '</button>';
      }).join('');
      wireGlyphs(box);
      var btns = box.querySelectorAll('.team-btn');
      for (var i = 0; i < btns.length; i++) {
        (function (b) { b.addEventListener('click', function () { pickTeam(b.dataset.team); }); })(btns[i]);
      }
    }
    var mine = myTeam();
    var pending = !!(app.join && app.join.teamId !== confirmedTeam());
    box.classList.toggle('has-choice', !!mine);
    list.forEach(function (t) {
      var b = box.querySelector('[data-team="' + t.id + '"]');
      if (!b) return;
      var sel = t.id === mine;
      b.classList.toggle('selected', sel);
      var num = b.querySelector('.t-num');
      var n = String(t.members);
      if (num.textContent !== n) {
        num.textContent = n;
        b.classList.remove('bump');
        void b.offsetWidth;
        b.classList.add('bump');
      }
      var sub = b.querySelector('.t-sub');
      var subText = sel ? (pending ? 'Joining' : 'Your team') : (t.optedOut ? 'Left the process' : 'Tap to join');
      if (sub.textContent !== subText) sub.textContent = subText;
      b.disabled = t.optedOut && !sel;
    });
    var p = phase();
    var late = p && p !== 'lobby';
    setText('pickKicker', late ? 'The game has started' : 'Placement season');
    var C = window.DZContent;
    setText('pickTitle', late ? 'Pick a team to join in' : ((C && C.ui && C.ui.teamPrompt) || 'Pick your team'));
    setText('pickLede', late ? 'You can still play from this week on. Your vote counts for the team you pick.' :
      'Nobody sees your name. The big screen shows where you walk.');
    var note = late ? 'Once you pick, your team is fixed for the rest of the game.' : 'You can switch until the game starts.';
    if (app.joinGaveUp) note = 'The projector has not added you yet. Tap your team again.';
    // the team this phone had, or tried, is not in this game (dropped at the start, or the join was refused)
    var lost = app.joinRefused || (!mine && confirmedTeam()) || (!mine && !app.join && app.chosenTeam) || null;
    if (lost && !app.join && !inPlay(lost)) note = teamFull(lost) + ' is not in this game. Pick one of these.';
    else if (app.joinRefused && !app.join) note = 'The projector did not add you to ' + teamFull(app.joinRefused) + '. Tap a team to try again.';
    setText('pickNote', note);
  }

  /* ----- lobby identity card ----- */
  function renderLobby() {
    var mine = myTeam();
    var t = team(mine);
    if (!t) return;
    var card = $('idCard');
    if (card.dataset.team !== mine) {
      card.dataset.team = mine;
      $('idBird').innerHTML = glyphHtml(mine);
      wireGlyphs($('idBird'));
      $('idShape').innerHTML = esc(t.full.toUpperCase()) + shapeSvg(mine);
      // replay the card entrance when switching teams
      card.style.animation = 'none';
      void card.offsetWidth;
      card.style.animation = '';
    }
    setText('idName', teamShort(mine));
    setText('idRoom', app.room ? 'Game ' + app.room : '');
    var others = Math.max(0, t.members - (confirmedTeam() === mine ? 1 : 0));
    var countText = confirmedTeam() === mine ?
      (others === 0 ? 'Just you so far' : 'You + ' + others + ' ' + plural(others, 'batchmate', 'batchmates')) :
      'Joining...';
    setText('idCount', countText);
    var s = S();
    var weeks = s && s.rounds ? s.rounds : 5;
    setText('lobbyWait', 'Waiting for the presenter. ' + (NUM_WORDS[weeks] || weeks) + ' weeks to Day Zero.');
  }

  /* ----- briefing ----- */
  function renderBrief() {
    var s = S();
    var weeks = s && s.rounds ? s.rounds : 5;
    setText('ruleWeeks', (NUM_WORDS[weeks] || weeks) + ' weeks to Day Zero.');
    var mine = myTeam();
    var box = $('briefTeam');
    if (box.dataset.team !== mine) {
      box.dataset.team = mine;
      var t = team(mine);
      box.innerHTML = glyphHtml(mine) + '<span>You play for <b>' + esc(t ? t.full : '') + '</b>. Eyes on the projector.</span>';
      wireGlyphs(box);
    }
  }

  /* ----- week memo ----- */
  function setupTextFor(sc, teamId) {
    if (!sc) return '';
    var by = sc.phoneSetupByTeam || {};
    return by[teamId] || sc.phoneSetup || sc.setup || by[Object.keys(by)[0]] || '';
  }
  function renderWeek() {
    var sc = scenario();
    var mine = myTeam();
    if (!sc) { setText('memoTitle', 'Next week'); setText('memoBody', 'Watch the projector.'); return; }
    var day = isDayRound();
    var dn = dayNumber(sc);
    setText('memoClock', String(sc.clock || '').toUpperCase());
    setText('memoStampLabel', day ? 'Day' : 'Week');
    setText('memoWeek', day ? String(dn || '') : String(sc.week === undefined ? '' : sc.week));
    setText('memoTitle', sc.title || '');
    setText('memoBody', setupTextFor(sc, mine));
    setText('memoFoot', 'To: Team ' + teamName(mine) + (day ? '  ·  ' + (dn ? 'Day ' + dn + ' after Day Zero' : 'After Day Zero') :
      (sc.week !== undefined ? '  ·  ' + sc.week + ' ' + plural(sc.week, 'week', 'weeks') + ' to Day Zero' : '')));
    renderDayStatus('weekDayStatus', sc);
    var stamp = $('memoStamp');
    var stampKey = String(roundKey(sc));
    if (stamp.dataset.week !== stampKey) {
      stamp.dataset.week = stampKey;
      stamp.style.animation = 'none';
      void stamp.offsetWidth;
      stamp.style.animation = '';
    }
  }

  /* ----- voting ----- */
  function renderVote() {
    var s = S();
    var sc = scenario();
    if (!sc) { setText('voteTitle', 'Waiting for the options'); return; }
    setText('voteKicker', kickerFor(sc));
    setText('voteTitle', 'Your move, ' + teamName(myTeam()) + '?');
    renderDayStatus('voteDayStatus', sc);
    $('leaveWrap').hidden = !leaveAllowed();

    var opts = myOptions(sc);
    var key = (sc.id || '') + '|' + s.roundIndex + '|' + opts.map(function (o) { return o.id + o.letter; }).join(',');
    var box = $('options');
    if (app.optionsKey !== key) {
      app.optionsKey = key;
      box.innerHTML = opts.map(function (o) {
        return '<button type="button" class="opt" data-id="' + esc(o.id) + '">' +
          '<span class="opt-key"><span class="opt-letter">' + esc(o.letter || '') + '</span><span class="opt-suit">' + suitSvg(o.suit) + '</span></span>' +
          '<span class="opt-main"><span class="opt-label">' + esc(o.label) + '</span>' +
          (o.visible && String(o.visible).trim() ? '<span class="opt-effect">' + esc(o.visible) + '</span>' : '') + '</span>' +
          '<span class="opt-check" aria-hidden="true"></span>' +
          '</button>';
      }).join('');
      var btns = box.querySelectorAll('.opt');
      for (var i = 0; i < btns.length; i++) {
        (function (b) { b.addEventListener('click', function () { castVote(b.dataset.id); }); })(btns[i]);
      }
      var leave = sc.leave || sc.leaveOption || {};
      setText('leaveLabel', leave.label || 'Leave the process');
      setText('leaveEffect', leave.visible || 'The board stops counting you');
    }

    var v = app.vote && app.vote.round === s.roundIndex && !app.vote.withdrawn ? app.vote : null;
    var chosen = v ? v.optionId : null;
    var pending = !!(v && !v.confirmed);
    var btnsNow = box.querySelectorAll('.opt');
    for (var j = 0; j < btnsNow.length; j++) {
      var b = btnsNow[j];
      var sel = b.dataset.id === chosen;
      b.classList.toggle('selected', sel);
      b.classList.toggle('pending', sel && pending);
      b.setAttribute('aria-pressed', sel ? 'true' : 'false');
    }
    box.classList.toggle('has-vote', !!chosen && chosen !== 'leave');

    var leaveBtn = $('leaveBtn');
    var armed = now() < app.leaveArmedUntil && chosen !== 'leave';
    leaveBtn.classList.toggle('armed', armed);
    leaveBtn.classList.toggle('selected', chosen === 'leave');
    var leave2 = sc.leave || sc.leaveOption || {};
    setText('leaveLabel', chosen === 'leave' ? 'You voted to leave the process' : (armed ? 'Tap again to vote to leave' : (leave2.label || 'Leave the process')));
    setText('leaveEffect', armed ? 'Your team leaves only if most of you choose this' : (leave2.visible || 'The board stops counting you'));

    setHtml($('voteStatus'), voteStatusHtml(sc, chosen, pending, voteLockMs() ? 'Tap a move. It locks ' + Math.round(voteLockMs() / 1000) + ' s after your last change.' : 'Tap a move. You can change it until time runs out.'));
    renderTimer();
  }

  function setHtml(node, html) {
    if (node && node.dataset.html !== html) { node.dataset.html = html; node.innerHTML = html; }
  }

  function timeIsUp() {
    var left = timeLeft();
    return left !== null && left <= 0;
  }

  function voteStatusHtml(sc, chosen, pending, idleText) {
    var letter = chosen === 'leave' ? null : letterFor(sc, chosen);
    var over = timeIsUp();
    if (!chosen) return over ? 'Time is up. Votes are locked.' : idleText;
    if (pending) return '<i class="sending"></i><span>Sending your vote' + (letter ? ' for <b>' + esc(letter) + '</b>' : '') + '</span>';
    var lk = lockOf(roundVote());
    if (lk && lk.locked) return '<i class="ok-mark"></i><span>' + esc(lockedLine(chosen)) + '.' + (over ? ' Time is up.' : '') + '</span>';
    return '<i class="ok-mark"></i><span>Your vote: <b>' + (chosen === 'leave' ? 'Leave' : esc(letter || '')) + '</b>. ' +
      (over ? 'Time is up.' : lk ? 'It locks ' + Math.round(voteLockMs() / 1000) + ' s after your last change.' : 'You can still switch.') + '</span>';
  }

  /* ----- week and voting inside the walkable corridor ----- */
  function renderWalk() {
    var s = S();
    var sc = scenario();
    if (!sc) return;
    buildEmotes();
    renderEmotes();
    renderTalk();
    var voting = s.phase === 'voting';
    setText('wKicker', kickerFor(sc));
    $('wKicker').classList.remove('sending');
    renderDayStatus('wDayStatus', sc);
    $('wLeave').hidden = !leaveAllowed();
    $('wWeek').hidden = voting;
    $('wVote').hidden = !voting;
    $('wTimer').hidden = !voting;
    $('wTimeFill').parentNode.hidden = !voting;
    if (!voting) {
      setText('wTitle', sc.clock ? String(sc.clock) : '');
      setText('wBody', setupTextFor(sc, myTeam()));
      return;
    }

    var opts = myOptions(sc);
    var key = (sc.id || '') + '|' + s.roundIndex + '|' + opts.map(function (o) { return o.id + o.letter; }).join(',');
    var box = $('chips');
    if (app.chipsKey !== key) {
      app.chipsKey = key;
      box.innerHTML = opts.map(chipHtml).join('');
      var btns = box.querySelectorAll('.chip');
      for (var i = 0; i < btns.length; i++) {
        (function (b) { b.addEventListener('click', function () { onChipTap(b.dataset.id); }); })(btns[i]);
      }
    }
    var fitKey = key + '@' + window.innerWidth;
    if (app.chipsFit !== fitKey && fitChipLabels(box)) app.chipsFit = fitKey;
    if (app.going && now() > app.going.until) app.going = null;
    var v = app.vote && app.vote.round === s.roundIndex && !app.vote.withdrawn ? app.vote : null;
    var chosen = v ? v.optionId : null;
    var pending = !!(v && !v.confirmed);
    // a vote still not in the host's state after 1.5 s: the week line says so (the chip only pulses)
    var slow = pending && now() - (v.castAt || v.sentAt) > SLOW_VOTE_MS;
    var kick = $('wKicker');
    if (slow) setText('wKicker', chosen === 'leave' ? 'Sending your vote to leave…' : 'Sending your vote for ' + (letterFor(sc, chosen) || '') + '…');
    else if (chosen && voteLocked()) setText('wKicker', lockedLine(chosen));
    kick.classList.toggle('sending', slow);
    kick.classList.toggle('vlock', !slow && !!chosen && voteLocked());
    var chips = box.querySelectorAll('.chip');
    for (var j = 0; j < chips.length; j++) {
      var c = chips[j];
      var sel = c.dataset.id === chosen;
      c.classList.toggle('selected', sel);
      c.classList.toggle('pending', sel && pending);
      c.classList.toggle('going', !!(app.going && app.going.id === c.dataset.id && !sel));
      c.setAttribute('aria-pressed', sel ? 'true' : 'false');
    }
    box.classList.toggle('has-vote', !!chosen && chosen !== 'leave');
    var lv = $('wLeave');
    lv.classList.toggle('selected', chosen === 'leave');
    lv.classList.toggle('going', !!(app.going && app.going.id === 'leave' && chosen !== 'leave'));
    var leave = sc.leave || sc.leaveOption || {};
    setText('wLeaveLabel', chosen === 'leave' ? 'You voted to leave the process' :
      (app.going && app.going.id === 'leave' ? 'Tap again to vote to leave' : (leave.label || 'Leave the process')));
    var toExit = !!(app.going && app.going.id === 'leave' && chosen !== 'leave');
    setHtml($('wVoteStatus'), toExit ? 'Confirm in the corridor, or tap Leave again.' :
      voteStatusHtml(sc, chosen, pending, ''));
    renderTimer();
  }

  // one move on the walk screen: the letter and suit as a badge inside the label, so line 2 gets the full width
  function chipHtml(o) {
    // the engine's short line (24 characters at most) on the chip; the full label stays on the map card and for screen readers
    var text = typeof o.short === 'string' && o.short.trim() ? o.short.trim() : o.label;
    return '<button type="button" class="chip" data-id="' + esc(o.id) + '" aria-label="' + esc((o.letter ? o.letter + '. ' : '') + (o.label || text)) + '"><span class="chip-label">' +
      '<span class="chip-key"><span class="chip-letter mono">' + esc(o.letter || '') + '</span><span class="chip-suit">' + suitSvg(o.suit) + '</span></span>' +
      '<span class="chip-text">' + esc(text) + '</span></span></button>';
  }

  /* Labels get two lines in the 2x2 grid. One that needs more steps down to 14, 13, 12, then 11 px; the
     two-line clamp is the last resort (narrow phones with a large text setting).
     Returns false while the chips are not laid out yet, so the next render tries again. */
  function fitChipLabels(box) {
    var labels = box.querySelectorAll('.chip-label');
    for (var i = 0; i < labels.length; i++) {
      var el = labels[i];
      el.classList.remove('fit1', 'fit2', 'fit3', 'fit4');
      if (!el.clientHeight) return false;
      var steps = ['fit1', 'fit2', 'fit3', 'fit4']; // 14, 13, 12, 11 px, all on two lines
      for (var k = 0; k < steps.length && el.scrollHeight > el.clientHeight + 1; k++) {
        if (k) el.classList.remove(steps[k - 1]);
        el.classList.add(steps[k]);
      }
    }
    return true;
  }

  function letterFor(sc, optionId) {
    if (!sc || !optionId) return null;
    var opts = myOptions(sc);
    for (var i = 0; i < opts.length; i++) if (opts[i].id === optionId) return opts[i].letter;
    return null;
  }

  function timeLeft() {
    var s = S();
    if (!s || !s.voteEndsAt || !app.conn) return null;
    return s.voteEndsAt - app.conn.serverNow();
  }

  function renderTimer() {
    var left = timeLeft();
    paintTimer('timer', 'timerNum', 'timeFill', left);
    paintTimer('wTimer', 'wTimerNum', 'wTimeFill', left);
    var over = left !== null && left <= 0;
    $('s-vote').classList.toggle('locked', over);
    $('wVote').classList.toggle('locked', over);
    paintLocks();
    if (over !== app.wasOver) { app.wasOver = over; scheduleRender(); } // refresh the status line once
    if (app.walker) syncWalker(); // locks the corridor when time runs out
  }

  function paintTimer(timerId, numId, fillId, left) {
    var timer = $(timerId);
    var fill = $(fillId);
    if (!timer || !fill) return;
    var base = timer.classList.contains('small') ? 'timer small' : 'timer';
    if (left === null) {
      var s = S();
      setText(numId, s && s.paused ? 'Paused' : '--:--');
      timer.className = base + (s && s.paused ? ' paused' : '');
      return;
    }
    var secs = Math.max(0, Math.ceil(left / 1000));
    setText(numId, Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0'));
    timer.className = base + (secs === 0 ? ' done' : (secs <= 5 ? ' urgent' : ''));
    var frac = Math.max(0, Math.min(1, left / app.voteTotal));
    fill.style.transform = 'scaleX(' + frac.toFixed(4) + ')';
  }

  /* ----- result of the week ----- */
  function renderResult() {
    var s = S();
    var lr = s.lastResult;
    var mine = myTeam();
    var sc = scenario();
    var day = resultIsDay(lr);
    var week = !day && lr && lr.week !== undefined && lr.week !== null ? lr.week : (!day && sc ? sc.week : '');
    var rkey = day ? dayResultKey(lr) : week;       // what this phone's vote was stored under
    var label = day ? dayResultLabel(lr) : 'Week ' + week;
    var key = 'r:' + rkey;
    if (!app.revealAt[key]) app.revealAt[key] = now() + REVEAL_DELAY_MS;
    var d = myDecision();
    var ready = !!(lr && d) && now() >= app.revealAt[key];
    $('resultWait').hidden = ready;
    $('resultBody').hidden = !ready;
    setText('resWaitKicker', label + ' · votes are in');
    var lede = document.querySelector('#resultWait .lede');
    var ledeText = 'The board is resolving the ' + (day ? 'day' : 'week') + '.';
    if (lede && lede.textContent !== ledeText) lede.textContent = ledeText;
    if (!ready) return;

    setText('resKicker', label + ' · result');
    var top = $('resTopFace');
    if (top.dataset.team !== mine) { top.dataset.team = mine || ''; top.innerHTML = mine ? glyphHtml(mine) : ''; wireGlyphs(top); }
    var left = d.optionId === 'leave';
    var drift = !!d.drift || d.optionId === 'drift';
    var letter = d.letter || letterFor(sc, d.optionId) || (left ? 'L' : (drift ? '-' : ''));
    setText('resTop', drift ? teamName(mine) + ' did not vote' : teamName(mine) + ' chose');
    var letterBox = $('resLetter');
    if (left) letterBox.innerHTML = svg('0 0 24 24', '<path d="M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14z"/><path d="M5 5h6v2H7v10h10v-4h2v6H5z"/>', 'exit-icon');
    else setText('resLetter', letter);
    setText('resLabel', left ? 'Leave the process' : (drift ? 'No decision. The ' + (day ? 'day' : 'week') + ' drifted past.' : (d.label || '')));
    var n = d.votes && typeof d.votes[d.optionId] === 'number' ? d.votes[d.optionId] : 0;
    var total = typeof d.total === 'number' ? d.total : 0;
    setText('resVotes', drift ? 'No votes from your team' : (n + ' of ' + total + ' ' + plural(total, 'vote', 'votes')));
    var note = d.tieBreak ? 'A tied vote, settled by a coin toss.' : (d.override ? 'Set by the presenter.' : '');
    $('resNote').hidden = !note;
    setText('resNote', note);

    // how this phone voted (the host confirmed it during the vote)
    var rec = rkey === null || rkey === undefined ? null : app.myVotes[rkey];
    if (typeof rec === 'string') rec = { id: rec, letter: null };
    var mvId = rec ? rec.id : null;
    var mvLetter = rec ? (rec.letter || (mvId === d.optionId ? letter : null)) : null;
    var you = $('resYou');
    var youHtml;
    var what = mvId === 'leave' ? 'to leave' : (mvLetter || 'another move');
    var when = day ? 'today' : 'this week';
    if (!mvId) youHtml = '<i class="x-mark"></i><span>You did not vote ' + when + '.</span>';
    else if (mvId === d.optionId) youHtml = '<i class="ok-mark"></i><span>You voted <b>' + esc(what) + '</b>. Your team went with you.</span>';
    else youHtml = '<i class="x-mark"></i><span>You voted <b>' + esc(what) + '</b>. Your team went another way.</span>';
    if (you.dataset.html !== youHtml) { you.dataset.html = youHtml; you.innerHTML = youHtml; }

    var box = $('resDelta');
    var num = $('deltaNum');
    $('resOffers').hidden = !day;
    box.hidden = day;
    $('standings').hidden = day;
    if (day) {
      // Day 1 and Day 2: the offers your team got today
      var got = renderDayOffers(lr, mine, label);
      if (!app.buzzed[key]) { app.buzzed[key] = true; if (got > 0) buzz([20, 60, 20]); }
      return;
    }

    // shortlist change
    var delta = lr.deltas && typeof lr.deltas[mine] === 'number' ? lr.deltas[mine] : 0;
    if (left) {
      num.textContent = 'OUT';
      num.className = 'delta-num mono zero out';
      setText('deltaUnit', 'Your score is frozen. From now on you watch from outside.');
      box.className = 'res-delta';
    } else {
      num.textContent = signed(delta);
      num.className = 'delta-num mono' + (delta < 0 ? ' neg' : (delta === 0 ? ' zero' : ''));
      setText('deltaUnit', delta === 0 ? 'No change to your shortlists this week' : plural(Math.abs(delta), 'shortlist', 'shortlists') + ' this week');
      box.className = 'res-delta' + (delta > 0 ? ' gain' : (delta < 0 ? ' hit' : ''));
    }
    renderStandings(lr.deltas || {});

    // haptics, once per week
    if (!app.buzzed[key]) {
      app.buzzed[key] = true;
      if (left) buzz([200, 100, 60]);
      else if (delta < 0) buzz([80, 40, 80]);
      else if (delta > 0) buzz(20);
    }
  }

  /* ----- day results: the result of Day 1 or Day 2 ----- */
  function resultIsDay(lr) {
    var s = S();
    if (s && s.stage === 'day') return true;
    return !!(lr && (lr.stage === 'day' || lr.day > 0 || /^day\d+$/.test(String(lr.scenarioId || lr.id || ''))));
  }
  function dayResultKey(lr) {
    var id = lr && (lr.scenarioId || lr.id || (lr.day > 0 ? 'day' + lr.day : null));
    if (id) return String(id);
    return app.lastRoundKey !== null && app.lastRoundKey !== undefined ? app.lastRoundKey : 'day';
  }
  function dayResultLabel(lr) {
    var n = lr && lr.day > 0 ? lr.day : null;
    if (!n) { var m = /^day(\d+)$/.exec(String((lr && (lr.scenarioId || lr.id)) || '')); if (m) n = Number(m[1]); }
    if (n) return 'Day ' + n;
    return app.lastRoundLabel && /^Day /.test(app.lastRoundLabel) ? app.lastRoundLabel : 'Today';
  }
  /* Offers for one team on a day, from the engine's dayoffer event { team, n, ctc, firms, placed }.
     Read from lastResult.offers[teamId] (that event, a list of { firm, ctc } or firm names, or a
     count), or from a list of dayoffer events in lastResult.dayOffers or lastResult.events. */
  function dayOffersFor(lr, teamId) {
    if (!lr || !teamId) return null;
    var lists = [lr.dayOffers, lr.events];
    for (var j = 0; j < lists.length; j++) {
      if (!Array.isArray(lists[j])) continue;
      for (var k = 0; k < lists[j].length; k++) {
        var ev = lists[j][k];
        if (ev && ev.team === teamId && (!ev.type || ev.type === 'dayoffer')) return offerSet(ev);
      }
    }
    var maps = [lr.offers, lr.offersByTeam, lr.dayOffers];
    for (var i = 0; i < maps.length; i++) {
      var v = maps[i] && !Array.isArray(maps[i]) ? maps[i][teamId] : undefined;
      if (v === undefined || v === null) continue;
      if (typeof v === 'number') return { count: Math.max(0, Math.round(v)), list: [], placed: false };
      if (Array.isArray(v)) return { count: v.length, list: v.map(offerRow), placed: false };
      if (typeof v === 'object') return offerSet(v);
    }
    return null;
  }
  function offerSet(ev) {
    var firms = Array.isArray(ev.firms) ? ev.firms : [];
    var n = typeof ev.n === 'number' ? ev.n : firms.length;
    var ctc = ev.ctc === undefined || ev.ctc === null ? '' : (typeof ev.ctc === 'number' ? ev.ctc + ' LPA' : String(ev.ctc));
    return {
      count: Math.max(0, Math.round(n)),
      list: firms.map(function (f) { var r = offerRow(f); if (!r.ctc) r.ctc = ctc; return r; }),
      placed: !!ev.placed
    };
  }
  function offerRow(o) {
    if (typeof o === 'string') return { firm: o, ctc: '' };
    o = o || {};
    var ctc = o.ctc !== undefined && o.ctc !== null ? o.ctc : (o.pay !== undefined && o.pay !== null ? o.pay : o.package);
    return {
      firm: String(o.firm || o.name || o.company || 'A firm'),
      ctc: ctc === undefined || ctc === null || ctc === '' ? '' : (typeof ctc === 'number' ? ctc + ' LPA' : String(ctc))
    };
  }
  function renderDayOffers(lr, mine, label) {
    var got = dayOffersFor(lr, mine);
    var n = got ? got.count : 0;
    var status = (lr && lr.statusByTeam && lr.statusByTeam[mine]) || app.lastDayStatus || null;
    var hasData = !!(lr && (lr.offers || lr.offersByTeam || lr.dayOffers || Array.isArray(lr.events)));
    if (!got && !hasData) {
      // the state carries no offers at all: do not claim zero, send them to the big screen
      setHtml($('resOffers'), '<div class="off-head"><span class="off-title">' + esc(label + ' offers for ' + teamName(mine)) + '</span></div>' +
        '<p class="off-none">' + esc(status === 'placed' ? 'No new offers. Your team is already placed.' : 'Look up. Today’s offers are on the big screen.') + '</p>');
      return 0;
    }
    var html = '<div class="off-head"><span class="off-title">' + esc(label + ' offers for ' + teamName(mine)) + '</span>' +
      '<span class="off-n mono">' + n + '</span></div>';
    if (got && got.list.length) {
      html += '<ul class="off-list">' + got.list.map(function (o, i) {
        return '<li style="animation-delay:' + (0.2 + i * 0.14).toFixed(2) + 's"><span class="off-firm">' + esc(o.firm) + '</span>' +
          '<span class="off-ctc mono">' + esc(o.ctc) + '</span></li>';
      }).join('') + '</ul>';
    } else {
      var none = n > 0 ? n + ' ' + plural(n, 'offer', 'offers') + ' today.' :
        (status === 'placed' ? 'No new offers. Your team is already placed.' : 'No offers today.');
      html += '<p class="off-none">' + esc(none) + '</p>';
    }
    if (got && got.placed) html += '<p class="off-placed"><i class="ok-mark"></i><span>' + esc(teamName(mine)) + ' is placed now.</span></p>';
    setHtml($('resOffers'), html);
    return n;
  }

  function renderStandings(deltas) {
    var mine = myTeam();
    var list = playingTeams().sort(function (a, b) {
      if (a.optedOut !== b.optedOut) return a.optedOut ? 1 : -1;
      return b.shortlists - a.shortlists;
    });
    var html = list.map(function (t, i) {
      var dl = typeof deltas[t.id] === 'number' ? deltas[t.id] : null;
      return '<div class="st-row' + (t.id === mine ? ' me' : '') + (t.optedOut ? ' out' : '') + '" style="--tc:' + t.color + ';--tc-10:' + rgba(t.color, 0.12) + '">' +
        '<span class="st-rank mono">' + (t.optedOut ? '' : (i + 1)) + '</span><span class="st-face">' + glyphHtml(t.id) + '</span>' +
        '<span class="st-name">' + esc(t.name) + '</span>' +
        '<span class="st-delta mono">' + (dl === null || t.optedOut ? '' : signed(dl)) + '</span>' +
        '<span class="st-num mono">' + (t.optedOut ? 'LEFT' : t.shortlists) + '</span></div>';
    }).join('');
    var box = $('standings');
    if (box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; wireGlyphs(box); }
  }

  /* ----- outsider view ----- */
  function renderOutsider() {
    var s = S();
    var o = s.outsider || null;
    var trust = o && typeof o.trust === 'number' ? Math.max(0, Math.min(10, o.trust)) : null;
    setText('trustVal', trust === null ? '?' : trust + ' / 10');
    var bar = $('trustBar');
    if (bar.children.length !== 10) bar.innerHTML = new Array(11).join('<i></i>');
    for (var i = 0; i < 10; i++) bar.children[i].classList.toggle('on', trust !== null && i < trust);
    bar.classList.toggle('low', trust !== null && trust <= 3);

    var rows = '<div class="h-row h-head" aria-hidden="true"><span>Team</span><span>Bonds</span><span>Self</span></div>' +
      playingTeams().map(function (t) {
        var h = (o && o.teams && o.teams[t.id]) || {};
        return '<div class="h-row' + (t.optedOut ? ' out' : '') + '" style="--tc:' + t.color + '">' +
          '<span class="h-name">' + shapeSvg(t.id) + '<span class="h-team">' + esc(t.name) + '</span></span>' +
          dotsCell('Bonds', h.bonds) + dotsCell('Self', h.self) + '</div>';
      }).join('');
    var table = $('hiddenTable');
    if (table.dataset.html !== rows) { table.dataset.html = rows; table.innerHTML = rows; }

    // whispers
    var list = Array.isArray(s.whispers) ? s.whispers : [];
    var canNow = s.phase === 'week' || s.phase === 'voting';
    var used = app.whisper.round === s.roundIndex;
    var wbox = $('whispers');
    var wkey = list.map(function (w) { return w.id; }).join(',');
    if (wbox.dataset.key !== wkey) {
      wbox.dataset.key = wkey;
      wbox.innerHTML = list.map(function (w) {
        return '<button type="button" class="whisper" data-id="' + esc(w.id) + '">' + esc(w.text) + '</button>';
      }).join('');
      var btns = wbox.querySelectorAll('.whisper');
      for (var k = 0; k < btns.length; k++) {
        (function (b) {
          b.addEventListener('click', function () {
            var w = null;
            (S().whispers || []).forEach(function (x) { if (x.id === b.dataset.id) w = x; });
            if (w) sendWhisper(w);
          });
        })(btns[k]);
      }
    }
    var wb = wbox.querySelectorAll('.whisper');
    for (var m = 0; m < wb.length; m++) {
      var sent = used && app.whisper.id === wb[m].dataset.id;
      wb[m].classList.toggle('sent', sent);
      wb[m].disabled = !canNow || used || app.whisper.sending;
    }
    setText('whisperState', used ? 'Sent this week' : (canNow ? '1 this week' : 'Next week'));
    var note = app.whisper.note || (used ? 'Sent. It is in the batch chat now. You get another next week.' :
      (canNow ? 'Your team gets one whisper a week. It lands in the batch chat on the projector.' : 'Whispers open again when the next week starts.'));
    setText('whisperNote', note);
    var mine = myTeam();
    setText('outTitle', teamName(mine) + ' left. The board can’t see you now.');
  }

  function dotsCell(label, value) {
    var v = typeof value === 'number' ? Math.max(0, Math.min(8, Math.round(value))) : null;
    var dots = '';
    for (var i = 0; i < 8; i++) dots += '<i' + (v !== null && i < v ? ' class="on"' : '') + '></i>';
    return '<span class="h-cell" role="img" aria-label="' + label + ' ' + (v === null ? 'unknown' : v + ' of 8') + '"><span class="dots">' + dots + '</span><span class="h-num">' + (v === null ? '?' : v) + '</span></span>';
  }

  /* ----- Day Zero: offers arrive as notifications ----- */
  function renderDayZero() {
    var s = S();
    var dz = s.dayZero || null;
    var mine = myTeam();
    var key = JSON.stringify(dz) + '|' + mine + '|' + (mine ? teamOut(mine) : '');
    if (app.dzKey === key) return;
    app.dzKey = key;
    var items = [];
    items.push({ app: 'PC', title: 'Day Zero is live', body: 'Firms are on campus. Offers go out by shortlist.', time: '6:00 AM' });
    if (!dz) {
      items.push({ app: 'PC', title: 'Slots are opening', body: 'Watch the projector.', time: '6:01 AM' });
    } else if (mine && teamOut(mine)) {
      items.push({ team: mine, title: 'You left the process', body: 'No shortlists, no offers. The board has no number for ' + teamName(mine) + '.', time: '6:02 AM' });
    } else if (mine) {
      var offers = dz.offers && typeof dz.offers[mine] === 'number' ? dz.offers[mine] : 0;
      var ctc = dz.ctc && dz.ctc[mine];
      if (offers > 0) {
        var shown = Math.min(offers, 4);
        for (var i = 0; i < shown; i++) {
          items.push({
            team: mine,
            title: 'Offer ' + (i + 1) + ' of ' + offers,
            body: i === 0 ? (ctc ? 'Best CTC for ' + teamName(mine) + ': ' + ctc + '.' : 'An offer for ' + teamName(mine) + '.') : 'Another firm says yes to ' + teamName(mine) + '.',
            time: '6:' + String(3 + i * 4).padStart(2, '0') + ' AM',
            offer: true
          });
        }
        if (offers > shown) items.push({ team: mine, title: '+' + (offers - shown) + ' more', body: offers + ' offers in total for ' + teamName(mine) + '.', time: '6:20 AM', offer: true });
      } else {
        items.push({ team: mine, title: 'No offers today', body: teamName(mine) + ' had no offers on Day Zero.', time: '6:10 AM' });
      }
    } else {
      items.push({ app: 'PC', title: 'You did not join a team', body: 'Watch the projector to see who gets the offers.', time: '6:02 AM' });
    }
    if (dz && dz.winner) {
      var won = dz.winner === mine;
      items.push({ app: 'PC', title: won ? teamName(mine) + ' top Day Zero' : teamName(dz.winner) + ' top Day Zero', body: won ? 'Most offers, best CTC. That is your team.' : 'Most offers and the best CTC on the board.', time: '6:30 AM', win: won });
    }
    var box = $('notifs');
    box.innerHTML = items.map(function (it, idx) {
      var icon = it.team ?
        '<span class="n-face">' + glyphHtml(it.team) + '</span><span>' + esc(teamName(it.team)) + '</span>' :
        '<span class="n-app">PC</span><span>PlaceCom</span>';
      return '<div class="notif' + (it.win ? ' win' : '') + '" style="animation-delay:' + (0.5 + idx * 0.75).toFixed(2) + 's">' +
        '<div class="n-head">' + icon + '<span class="n-time">' + esc(it.time) + '</span></div>' +
        '<div class="n-title">' + esc(it.title) + '</div><div class="n-body">' + esc(it.body) + '</div></div>';
    }).join('');
    wireGlyphs(box);
    // a light buzz as each offer lands; a longer one for a win
    items.forEach(function (it, idx) {
      if (!it.offer && !it.win) return;
      setTimeout(function () { buzz(it.win ? [60, 40, 60, 40, 220] : 20); }, 500 + idx * 750);
    });
    setText('dzDate', 'Day Zero · final placements');
  }

  /* ----- the flip: how you played ----- */
  /* traits: { diamond, spade, heart, club } on a 0-100 scale. Older states only have vote counts. */
  function traitBars(p) {
    var out = { v: { diamond: 0, spade: 0, heart: 0, club: 0 }, txt: { diamond: '0', spade: '0', heart: '0', club: '0' }, any: false };
    if (!p) return out;
    if (p.traits && typeof p.traits === 'object') {
      var top = 0;
      SUITS.forEach(function (k) { var v = Number(p.traits[k]); if (isFinite(v) && v > top) top = v; });
      SUITS.forEach(function (k) {
        var v = Number(p.traits[k]);
        v = isFinite(v) ? Math.max(0, Math.min(100, v)) : 0;
        out.v[k] = top ? (v / top) * 100 : 0;   // the bars scale to the largest trait
        out.txt[k] = String(Math.round(v));
        if (v > 0) out.any = true;
      });
      return out;
    }
    var c = p.suits || {};
    var max = 0;
    SUITS.forEach(function (k) { if ((c[k] || 0) > max) max = c[k]; });
    SUITS.forEach(function (k) {
      out.v[k] = max ? ((c[k] || 0) / max) * 100 : 0;
      out.txt[k] = String(c[k] || 0);
    });
    out.any = max > 0;
    return out;
  }
  function renderFlip() {
    var s = S();
    var p = (s.personal && s.personal[app.cid]) || null;
    var mine = myTeam();
    var key = JSON.stringify(p) + '|' + mine;
    if (app.flipKey === key) return;
    app.flipKey = key;
    var bars = traitBars(p);
    var suit = p && p.primarySuit && SUIT_PATHS[p.primarySuit] ? p.primarySuit : null;
    if (!suit && bars.any) SUITS.forEach(function (k) { if (!suit || bars.v[k] > bars.v[suit]) suit = k; });
    var pt = $('pTeam');
    pt.hidden = !mine;
    if (mine && pt.dataset.team !== mine) {
      pt.dataset.team = mine;
      pt.innerHTML = glyphHtml(mine) + '<span>You played for <b>' + esc(teamFull(mine)) + '</b></span>';
      wireGlyphs(pt);
    }
    var ps = $('pSuit');
    ps.innerHTML = suit ? suitSvg(suit) : '<span class="mono" style="font-size:22px">?</span>';
    ps.className = 'p-suit';
    var rawLabel = p && (p.label || p.bartleLabel);
    var label = rawLabel ? stripSuits(rawLabel) : 'No type yet';
    setText('pLabel', label || 'No type yet');
    setText('pSub', suit ? 'Mostly ' + suitName(suit) : 'Not enough votes to tell');
    setText('pBlurb', (p && p.blurb) || (suit ? '' : 'You watched the game instead of voting in it.'));
    $('pBlurb').hidden = !((p && p.blurb) || !suit);
    $('pBars').innerHTML = SUITS.map(function (k) {
      return '<div class="p-bar' + (k === suit && bars.any ? ' top' : '') + '">' + suitSvg(k) +
        '<span class="p-bar-name">' + esc(suitName(k)) + '</span><span class="track"><span class="fill" style="width:' + bars.v[k].toFixed(1) + '%"></span></span>' +
        '<span class="n">' + esc(bars.txt[k] || '0') + '</span></div>';
    }).join('');
    var why = p && typeof p.why === 'string' ? p.why.trim() : '';
    $('pWhy').hidden = !why;
    $('pWhy').innerHTML = why ? '<b>What pushed it:</b> ' + esc(why) : '';
    // what you said most in the corridor, as the engine words it
    var said = p && p.said && typeof p.said.line === 'string' ? p.said.line.trim() : '';
    var pSaid = $('pSaid');
    if (!pSaid) {
      pSaid = document.createElement('p');
      pSaid.className = 'p-said';
      pSaid.id = 'pSaid';
      $('pWhy').parentNode.insertBefore(pSaid, $('pWhy').nextSibling);
    }
    pSaid.hidden = !said;
    setText('pSaid', said);
    var weeks = p && typeof p.weeks === 'number' ? p.weeks : 0;
    var followed = p && typeof p.followed === 'number' ? p.followed : 0;
    $('pFollow').innerHTML = weeks > 0 ?
      'Your team went with your vote <b>' + followed + ' of ' + weeks + '</b> ' + plural(weeks, 'time', 'times') + '.' :
      'You did not vote this time, so your team never heard from you.';
    if (!app.buzzed.flip) { app.buzzed.flip = true; buzz([300, 100, 300]); }
  }

  /* ----- finish the sentence ----- */
  function renderArgue() {
    var a = app.argue;
    var form = $('argueForm');
    var done = $('argueDone');
    var showForm = a.showForm && a.count < MAX_SENTENCES;
    form.hidden = !showForm;
    done.hidden = showForm;
    if (showForm) {
      var ta = $('argueText');
      var len = ta.value.length;
      setText('argueCount', len + '/90');
      $('argueSend').disabled = a.sending || !ta.value.trim();
      setText('argueSend', a.sending ? 'Sending...' : 'Send to the projector');
      setText('argueHint', a.error || (a.count ? 'One more line, then you are done' : 'Up to 90 characters'));
    } else {
      setText('argueQuote', a.last ? '“…' + a.last + '”' : '');
      var more = a.count < MAX_SENTENCES;
      setText('argueDoneText', more ? 'Look up. It will show on the projector.' : 'Thank you. Watch the projector for the batch’s answers.');
      $('argueAgain').hidden = !more;
    }
  }

  /* ------------------------------------------------------------------ timers */

  function tick() {
    var t = now();
    var s = S();
    // pending join: resend if the host still does not show it
    if (app.join && !app.join.inflight && t - app.join.at > JOIN_RESEND_MS && s) {
      if (!canPickTeam() && confirmedTeam()) app.join = null;
      else if (app.join.attempts >= 6) { app.join = null; app.joinGaveUp = true; scheduleRender(); }
      else pushJoin();
    }
    // vote not yet in the host's state: resend
    var v = app.vote;
    if (v && s && s.phase === 'voting' && v.round === s.roundIndex && !v.confirmed && !app.voteInflight &&
        t - v.sentAt > VOTE_RESEND_MS && v.attempts < 10) {
      pushVote();
    }
    // keep the walk screen's "Sending your vote" line current while a vote is unconfirmed
    if (v && !v.confirmed && app.screen === 'walk') scheduleRender();
    if (app.leaveArmedUntil && t >= app.leaveArmedUntil) { app.leaveArmedUntil = 0; scheduleRender(); }
    if (app.going && t > app.going.until) {
      // The corridor never reported a choice for a tapped move (stuck or broken): vote directly.
      var g = app.going;
      var cur = S();
      app.going = null;
      if (cur && cur.phase === 'voting' && g.id !== 'leave' && !(app.vote && app.vote.round === cur.roundIndex && app.vote.optionId === g.id)) {
        try { console.warn('[play] no choice from the corridor after a tap, voting directly'); } catch (e) { /* ignore */ }
        castVote(g.id);
      }
      scheduleRender();
    }
    if (app.screen === 'vote' || app.screen === 'walk') renderTimer();
    if (app.emoteFired && t >= app.emoteUntil) renderEmotes();
    if (app.screen === 'result' && $('resultBody').hidden) scheduleRender();
    if (app.screen === 'connecting' || app.offlineSince) scheduleRender();
  }

  /* ------------------------------------------------------------------ wake lock */

  var wakeLock = null;
  var wakePending = false;
  function keepAwake() {
    try {
      if (!('wakeLock' in navigator) || wakeLock || wakePending || document.visibilityState !== 'visible') return;
      wakePending = true;
      navigator.wakeLock.request('screen').then(function (lock) {
        wakePending = false;
        wakeLock = lock;
        lock.addEventListener('release', function () { wakeLock = null; });
      }, function () { wakePending = false; });
    } catch (e) { wakePending = false; }
  }

  /* ------------------------------------------------------------------ boot */

  function bindStatic() {
    $('teamChip').addEventListener('click', function () { if (app.accOpen) closeAccSheet(); else openAccSheet(); });
    $('teamChip').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAccSheet(); } });
    $('switchBtn').addEventListener('click', function () { if (phase() === 'lobby') { app.switching = true; scheduleRender(); } });
    $('leaveBtn').addEventListener('click', onLeaveTap);
    $('wLeave').addEventListener('click', function () { onChipTap('leave'); });
    $('argueForm').addEventListener('submit', submitSentence);
    $('argueText').addEventListener('input', function () { app.argue.error = ''; renderArgue(); });
    $('argueText').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitSentence(); }
    });
    $('argueText').addEventListener('focus', function () {
      var ta = this;
      setTimeout(function () { try { ta.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ } }, 300);
    });
    $('argueAgain').addEventListener('click', function () { app.argue.showForm = true; renderArgue(); setTimeout(function () { try { $('argueText').focus(); } catch (e) { /* ignore */ } }, 50); });
    $('codeForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var code = String($('codeInput').value || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (code) window.location.href = '/p?r=' + encodeURIComponent(code);
    });
    $('connChange').addEventListener('click', function () { window.location.href = '/p'; });
    document.addEventListener('visibilitychange', function () { keepAwake(); scheduleRender(); });
    document.addEventListener('pointerdown', keepAwake, { passive: true });
  }

  function boot() {
    try { bindStatic(); } catch (e) { /* the page still renders */ }
    if (!window.DZNet) {
      setText('fatalText', 'The game could not load. Reload this page.');
      showScreen('fatal');
      return;
    }
    app.room = DZNet.cleanRoom(param('r') || '');
    if (!app.room) { showScreen('nocode'); return; }
    app.cid = DZNet.makeCid(app.room, 'phone');
    loadLocal();
    app.conn = DZNet.connect({ room: app.room, cid: app.cid, role: 'phone', onMessage: onMessage, onStatus: onStatus });
    setInterval(tick, 250);
    keepAwake();
    render();
  }

  window.addEventListener('error', function (e) {
    try { console.error('[play] error', e && e.message); } catch (er) { /* ignore */ }
  });

  // small hook for tests and debugging; not used by the game
  window.DZPlay = { app: app, render: render, chipHtml: chipHtml, fitChipLabels: fitChipLabels, teamsInPlay: teamsInPlay, openTalk: openTalk };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
