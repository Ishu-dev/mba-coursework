/* DAY ZERO engine. Pure game logic, no DOM. Classic script, also loads in Node.
   Every function takes the plain JSON game object and mutates it in place.
   Narrative text and numbers live in content.js (DZContent). */
(function (root) {
  'use strict';

  var TEAM_ORDER = ['kingfisher', 'myna', 'parakeet', 'bulbul'];
  var SUITS = ['diamond', 'spade', 'heart', 'club'];
  var LETTERS = ['A', 'B', 'C', 'D'];
  var DAY_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']; // placed A-D, still interviewing E-H, so no two cards share a letter
  var MINUS = '−';

  function C() {
    var c = root.DZContent;
    if (!c) throw new Error('DZContent missing: load content.js before engine.js');
    return c;
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- seeded random (mulberry32), state kept in the game ---------- */
  function rand(game) {
    game.rng = (game.rng + 0x6D2B79F5) >>> 0;
    var t = game.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function pick(game, arr) { return arr.length ? arr[Math.floor(rand(game) * arr.length)] : undefined; }
  function shuffle(game, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand(game) * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- lookups ---------- */
  function teamMeta(id) {
    var list = C().teams;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return { id: id, name: id, color: '#fff' };
  }
  function teamName(id) { return teamMeta(id).name; }

  function scenarioById(id) {
    var list = C().rounds;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function optionDef(scenario, optionId) {
    if (optionId === 'leave') return C().leave;
    if (optionId === 'drift') return C().drift;
    for (var i = 0; i < scenario.options.length; i++) if (scenario.options[i].id === optionId) return scenario.options[i];
    return null;
  }

  function activeTeams(game) {
    return game.teamIds.filter(function (id) { return !game.teams[id].optedOut; });
  }

  function dayOptionDef(optionId) {
    var d = C().dayOptions;
    if (!d) return null;
    var all = d.placed.concat(d.unplaced);
    for (var i = 0; i < all.length; i++) if (all[i].id === optionId) return all[i];
    return null;
  }

  function fill(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && vars[k] !== undefined && vars[k] !== null ? vars[k] : m;
    });
  }

  function friendOf(game, teamId) {
    var order = game.teamIds;
    var i = order.indexOf(teamId);
    for (var step = 1; step < order.length; step++) {
      var cand = order[(i + step) % order.length];
      if (!game.teams[cand].optedOut) return cand;
    }
    return null;
  }

  /* ---------- visible effect text ---------- */
  function plural(n, word) { return Math.abs(n) === 1 ? word : word + 's'; }
  function signed(n) { return n > 0 ? '+' + n : (n < 0 ? MINUS + Math.abs(n) : '+0'); }

  var TARGET_WORDS = {
    leader: 'top rival',
    lowest: 'last place',
    friend: "your friend's team",
    allOthers: 'every other team'
  };

  function showEffects() { var u = C().ui || {}; return u.showEffects !== false; }
  function visibleText(opt) {
    if (!showEffects()) return '';
    if (opt.visible) return opt.visible;
    var e = opt.effects || {};
    var parts = [];
    var sl = e.sl || 0;
    parts.push(signed(sl) + ' ' + plural(sl === 0 ? 2 : sl, 'shortlist'));
    if (e.target) parts.push(TARGET_WORDS[e.target.who] + ' ' + signed(e.target.amount));
    var text = parts.join(', ');
    if (e.selfBonus) text += ' (' + e.selfBonus.hint + ')';
    return text;
  }

  /* ---------- public news: what other students would see ---------- */
  function publicNews(game, decisions, defOf, when) {
    var out = [];
    game.teamIds.forEach(function (tid) {
      var dec = decisions[tid];
      if (!dec || !dec.optionId) return;
      var def = dec.optionId === 'leave' ? C().leave : defOf(dec.optionId);
      if (!def || !def.publicLine) return;
      game.newsSeq = (game.newsSeq || 0) + 1;
      var ev = { type: 'public', id: game.newsSeq, team: tid, optionId: dec.optionId, text: fill(def.publicLine, { team: teamName(tid) }), week: when.week === undefined ? null : when.week, day: when.day || null };
      out.push(ev);
      game.news = (game.news || []).concat([{ id: ev.id, team: tid, text: ev.text, week: ev.week, day: ev.day }]).slice(-12);
    });
    return out;
  }

  /* ---------- game creation ---------- */
  function pickScenarios(n) {
    var rounds = C().rounds.slice();
    n = clamp(n || rounds.length, 1, rounds.length);
    if (n >= rounds.length) return rounds.map(function (r) { return r.id; });
    var ranked = rounds.slice().sort(function (a, b) { return b.priority - a.priority; }).slice(0, n);
    return rounds.filter(function (r) { return ranked.indexOf(r) !== -1; }).map(function (r) { return r.id; });
  }

  function createGame(opts) {
    opts = opts || {};
    var c = C();
    var seed = (opts.seed === undefined ? Math.floor(Math.random() * 4294967295) : opts.seed) >>> 0;
    var teamIds = (opts.teamIds || TEAM_ORDER).slice();
    var scenarioIds = pickScenarios(opts.rounds);
    var game = {
      version: 2,
      seed: seed,
      rng: seed,
      teamIds: teamIds,
      rounds: scenarioIds.length,
      scenarioIds: scenarioIds,
      letterOrder: {},
      roundIndex: 0,
      teams: {},
      trust: c.rules.trustStart,
      trustHistory: [{ week: null, label: 'Start', value: c.rules.trustStart, delta: 0, note: c.ui.trustStartNote || 'Start' }],
      votes: {},
      voteLog: [],
      overrides: {},
      decisionsLog: [],
      whispersUsed: {},
      chatLog: [],
      dayZeroResult: null,
      days: opts.days === false ? [] : (c.days || []).map(function (d) { return d.id; }),
      dayIndex: 0,
      dayResults: [],
      tele: {}
    };
    teamIds.forEach(function (id) {
      game.teams[id] = {
        id: id,
        shortlists: 0,
        bonds: c.rules.bondsStart,
        self: c.rules.selfStart,
        optedOut: false,
        leftWeek: null,
        suits: { diamond: 0, spade: 0, heart: 0, club: 0 },
        history: [],
        flags: [],
        friendAtNight: null,
        offersByDay: { day0: 0, day1: 0, day2: 0 },
        bestCtc: null,
        bestFirm: null,
        ctcBonus: 0,
        placedOn: null
      };
    });
    scenarioIds.forEach(function (sid) {
      var sc = scenarioById(sid);
      game.letterOrder[sid] = shuffle(game, sc.options.map(function (o) { return o.id; }));
    });
    if (game.days.length && c.dayOptions) {
      ['placed', 'unplaced'].forEach(function (k) {
        game.letterOrder['day:' + k] = shuffle(game, c.dayOptions[k].map(function (o) { return o.id; }));
      });
    }
    return game;
  }

  /* ---------- scenario views ---------- */
  function weekNumber(game, index) {
    var i = index === undefined ? game.roundIndex : index;
    return game.rounds - i;
  }

  function currentScenario(game) {
    if (game.roundIndex >= game.rounds) return null;
    var sid = game.scenarioIds[game.roundIndex];
    var sc = scenarioById(sid);
    var order = game.letterOrder[sid];
    var options = order.map(function (oid, i) {
      var o = optionDef(sc, oid);
      return { id: o.id, letter: LETTERS[i], suit: o.suit, label: o.label, short: o.short || o.label, visible: visibleText(o) };
    });
    var leave = C().leave;
    return {
      id: sc.id,
      index: game.roundIndex,
      week: weekNumber(game),
      daysLeft: weekNumber(game) * 7,
      title: sc.title,
      clock: sc.clock,
      hook: sc.hook || null,
      art: C().art && C().art.rounds ? (C().art.rounds[sc.id] || null) : null,
      setup: sc.setup,
      phoneSetup: sc.phoneSetup || sc.setup,
      options: options,
      leaveOption: { id: 'leave', label: leave.label, visible: leave.visible }
    };
  }

  function phoneSetupFor(game, teamId) {
    var ds = dayScenario(game);
    if (ds) return ds.phoneSetup;
    var sc = currentScenario(game);
    if (!sc) return '';
    var f = friendOf(game, teamId);
    return fill(sc.phoneSetup, { friend: f ? teamName(f) : 'another team', team: teamName(teamId) });
  }

  /* ---------- votes ---------- */
  function validOption(game, optionId) {
    if (optionId === 'leave') return true;
    var sid = game.scenarioIds[game.roundIndex];
    return !!sid && game.letterOrder[sid].indexOf(optionId) !== -1;
  }

  /* during Day 1 and Day 2 each team votes on its own set: placed or still interviewing */
  function validFor(game, teamId, optionId) {
    if (game.roundIndex < game.rounds) return validOption(game, optionId);
    if (!dayActive(game)) return false;
    var st = dayStatus(game, teamId);
    if (st === 'out') return false;
    return dayIds(game, st).indexOf(optionId) !== -1;
  }

  /* tMs: milliseconds since voting opened, optional (feeds the trait bars) */
  function castVote(game, cid, teamId, optionId, tMs) {
    if (game.roundIndex >= game.rounds && !dayActive(game)) return false;
    var t = game.teams[teamId];
    if (!t || t.optedOut) return false;
    if (!validFor(game, teamId, optionId)) return false;
    var prev = game.votes[cid];
    if (prev && prev.optionId !== optionId) teleOf(game, cid).switches++;
    var ms = (typeof tMs === 'number' && isFinite(tMs) && tMs >= 0) ? Math.round(tMs) : null;
    game.votes[cid] = { teamId: teamId, optionId: optionId, t: ms };
    return true;
  }

  function clearVote(game, cid) { delete game.votes[cid]; }

  function tally(game) {
    var out = {};
    game.teamIds.forEach(function (id) { out[id] = { counts: {}, total: 0 }; });
    Object.keys(game.votes).forEach(function (cid) {
      var v = game.votes[cid];
      if (!out[v.teamId]) return;
      out[v.teamId].counts[v.optionId] = (out[v.teamId].counts[v.optionId] || 0) + 1;
      out[v.teamId].total++;
    });
    return out;
  }

  function setOverride(game, teamId, optionId) {
    if (!game.teams[teamId]) return false;
    if (optionId === null || optionId === undefined) { delete game.overrides[teamId]; return true; }
    if (!validFor(game, teamId, optionId)) return false;
    game.overrides[teamId] = optionId;
    return true;
  }

  /* ---------- standings ---------- */
  function standings(game) {
    var list = game.teamIds.map(function (id) {
      var t = game.teams[id];
      return { teamId: id, shortlists: t.shortlists, optedOut: t.optedOut };
    });
    list.sort(function (a, b) {
      if (a.optedOut !== b.optedOut) return a.optedOut ? 1 : -1;
      if (b.shortlists !== a.shortlists) return b.shortlists - a.shortlists;
      return game.teamIds.indexOf(a.teamId) - game.teamIds.indexOf(b.teamId);
    });
    var rank = 0, prev = null;
    list.forEach(function (row, i) {
      if (row.optedOut) { row.rank = null; return; }
      if (prev === null || row.shortlists !== prev) rank = i + 1;
      row.rank = rank; prev = row.shortlists;
    });
    return list;
  }

  /* ---------- chat helpers ---------- */
  function chatLine(game, def, vars) {
    var c = C();
    var line = typeof def === 'string' ? { text: def } : def;
    var sender = line.sender || pick(game, c.chat.senders);
    var ev = {
      type: 'chat',
      sender: fill(sender, vars),
      text: fill(line.text, vars),
      tone: line.tone || 'neutral'
    };
    if (vars && vars.teamId) ev.team = vars.teamId;
    game.chatLog.push({ sender: ev.sender, text: ev.text, tone: ev.tone, team: ev.team || null, week: weekNumber(game) });
    if (game.chatLog.length > 200) game.chatLog.shift();
    return ev;
  }

  function trustBand(v) { return v >= 7 ? 'high' : (v <= 3 ? 'low' : 'mid'); }

  /* ---------- resolution ---------- */
  function decideTeam(game, teamId, tal) {
    if (game.overrides[teamId]) {
      return { optionId: game.overrides[teamId], tieBreak: false, drift: false, override: true };
    }
    var counts = tal[teamId].counts;
    var best = -1, tied = [];
    Object.keys(counts).forEach(function (oid) {
      if (counts[oid] > best) { best = counts[oid]; tied = [oid]; }
      else if (counts[oid] === best) tied.push(oid);
    });
    if (best <= 0) return { optionId: 'drift', tieBreak: false, drift: true, override: false };
    tied.sort();
    if (tied.length === 1) return { optionId: tied[0], tieBreak: false, drift: false, override: false };
    return { optionId: pick(game, tied), tieBreak: true, drift: false, override: false };
  }

  function resolveRound(game) {
    var c = C();
    var rules = c.rules;
    if (game.roundIndex >= game.rounds) return { game: game, events: [] };
    var sid = game.scenarioIds[game.roundIndex];
    var sc = scenarioById(sid);
    var week = weekNumber(game);
    var events = [];
    var tal = tally(game);
    var startOrder = activeTeams(game);

    /* 1. decisions */
    var decisions = {};
    startOrder.forEach(function (tid) {
      var d = decideTeam(game, tid, tal);
      var def = optionDef(sc, d.optionId);
      var letterIdx = game.letterOrder[sid].indexOf(d.optionId);
      decisions[tid] = {
        optionId: d.optionId,
        suit: def.suit || null,
        label: def.label,
        letter: letterIdx >= 0 ? LETTERS[letterIdx] : (d.optionId === 'leave' ? 'L' : '-'),
        votes: clone(tal[tid].counts),
        total: tal[tid].total,
        tieBreak: d.tieBreak,
        drift: d.drift,
        override: d.override
      };
    });
    events.push({ type: 'decisions', week: week, decisions: decisions });
    publicNews(game, decisions, function (oid) { return optionDef(sc, oid); }, { week: week }).forEach(function (ev) { events.push(ev); });

    /* players who stay in the game this round */
    var leaving = startOrder.filter(function (tid) { return decisions[tid].optionId === 'leave'; });
    var staying = startOrder.filter(function (tid) { return leaving.indexOf(tid) === -1; });

    /* standings snapshot for targets, taken before any effect */
    var snap = {};
    game.teamIds.forEach(function (tid) { snap[tid] = game.teams[tid].shortlists; });

    function topRival(actor) {
      var cands = staying.filter(function (t) { return t !== actor; });
      if (!cands.length) return null;
      var max = Math.max.apply(null, cands.map(function (t) { return snap[t]; }));
      var top = cands.filter(function (t) { return snap[t] === max; });
      return top.length === 1 ? top[0] : pick(game, top);
    }
    function lastPlace(actor) {
      var cands = staying.filter(function (t) { return t !== actor; });
      if (!cands.length) return null;
      var min = Math.min.apply(null, cands.map(function (t) { return snap[t]; }));
      var low = cands.filter(function (t) { return snap[t] === min; });
      return low.length === 1 ? low[0] : pick(game, low);
    }
    function friendIn(actor) {
      var order = game.teamIds, i = order.indexOf(actor);
      for (var s = 1; s < order.length; s++) {
        var cand = order[(i + s) % order.length];
        if (staying.indexOf(cand) !== -1) return cand;
      }
      return null;
    }
    function targetsFor(actor, who) {
      if (who === 'allOthers') return staying.filter(function (t) { return t !== actor; });
      var t = who === 'leader' ? topRival(actor) : who === 'lowest' ? lastPlace(actor) : who === 'friend' ? friendIn(actor) : null;
      return t ? [t] : [];
    }

    /* 2. combos */
    var suitCount = { diamond: 0, spade: 0, heart: 0, club: 0 };
    staying.forEach(function (tid) {
      var s = decisions[tid].suit;
      if (s) suitCount[s]++;
    });
    var combos = {};
    if (suitCount.diamond >= rules.grindThreshold) combos.grind = true;
    if (suitCount.club >= 2) combos.meltdown = true;
    if (staying.length >= 2 && suitCount.heart === staying.length) combos.pact = true;
    if (suitCount.club === 1 && suitCount.heart >= 2) combos.covered = true;
    var shieldTeam = null;
    staying.forEach(function (tid) {
      var def = optionDef(sc, decisions[tid].optionId);
      if (def && def.effects && def.effects.shield && !shieldTeam) shieldTeam = tid;
    });
    if (shieldTeam && suitCount.club >= 1) combos.shield = true;

    ['pact', 'grind', 'meltdown', 'covered', 'shield'].forEach(function (id) {
      if (!combos[id]) return;
      var cd = c.combos[id];
      events.push({ type: 'combo', id: id, title: cd.title, text: fill(cd.text, { team: shieldTeam ? teamName(shieldTeam) : '' }) });
    });

    /* 3. effects, team by team in board order */
    var trustBefore = game.trust;
    var trustContrib = {};
    var chatQueue = [];

    function addTrust(tid, d) {
      if (!d) return;
      game.trust = clamp(game.trust + d, 0, 10);
      trustContrib[tid] = (trustContrib[tid] || 0) + d;
    }
    function bumpBonds(tid, d) { var t = game.teams[tid]; t.bonds = clamp(t.bonds + d, 0, 8); }
    function bumpSelf(tid, d) { var t = game.teams[tid]; t.self = clamp(t.self + d, 0, 8); }
    function changeSl(tid, d) {
      var t = game.teams[tid];
      var before = t.shortlists;
      t.shortlists = Math.max(0, t.shortlists + d);
      return t.shortlists - before;
    }

    game.teamIds.forEach(function (tid) {
      if (!decisions[tid]) return;
      var dec = decisions[tid];
      var def = optionDef(sc, dec.optionId);
      var e = def.effects || {};
      var t = game.teams[tid];
      var myFriend = friendIn(tid);
      var vars = { team: teamName(tid), teamId: tid, friend: myFriend ? teamName(myFriend) : 'your friend' };
      if (sc.usesFriend && myFriend) t.friendAtNight = myFriend;

      t.history.push({ week: week, scenario: sid, optionId: dec.optionId, suit: dec.suit });
      if (dec.suit) t.suits[dec.suit]++;
      if (def.flag) t.flags.push(def.flag);

      if (dec.optionId === 'leave') {
        t.optedOut = true;
        t.leftWeek = week;
        bumpSelf(tid, e.self || 0);
        bumpBonds(tid, e.bonds || 0);
        events.push({ type: 'effect', kind: 'leave', team: tid, label: fill(def.effectLabel || 'Left the process', vars) });
        (def.chat || []).forEach(function (line) { events.push(chatLine(game, line, vars)); });
        return;
      }

      /* own shortlist change */
      var sl = e.sl || 0;
      if (combos.grind && dec.suit === 'diamond' && sl > 1) sl = sl - 1;
      var remembered = !!(e.selfBonus && t.self >= e.selfBonus.threshold);
      if (remembered) sl += e.selfBonus.bonus;
      var applied = changeSl(tid, sl);
      if (sl !== 0 || dec.drift) {
        events.push({ type: 'effect', kind: 'gain', team: tid, amount: applied, label: fill(def.effectLabel || def.label, vars) });
      }
      if (remembered && e.selfBonus.chat) events.push(chatLine(game, e.selfBonus.chat, vars));

      /* effects on other teams */
      if (e.target) {
        var targets = targetsFor(tid, e.target.who);
        targets.forEach(function (to) {
          var amt = e.target.amount;
          var tvars = { team: teamName(tid), teamId: tid, target: teamName(to), friend: teamName(to) };
          if (amt < 0) {
            if (combos.shield) amt = 0;
            else if (combos.covered) amt = Math.min(0, amt + 1);
            var real = changeSl(to, amt);
            events.push({ type: 'effect', kind: 'hit', from: tid, to: to, amount: real, label: fill(def.hitLabel || 'Undercut by {team}', tvars) });
          } else if (amt > 0) {
            var realGift = changeSl(to, amt);
            events.push({ type: 'effect', kind: 'gift', from: tid, to: to, amount: realGift, label: fill(def.giftLabel || 'Help from {team}', tvars) });
          }
          if (e.target.who === 'friend') {
            t.friendAtNight = to;
            vars.friend = teamName(to);
          }
          if (!vars.target) vars.target = teamName(to);
        });
        if (!targets.length && e.target.who === 'friend') vars.friend = 'their friend';
      }

      /* hidden stats */
      bumpBonds(tid, e.bonds || 0);
      bumpSelf(tid, e.self || 0);
      var tr = e.trust || 0;
      if (combos.shield && dec.suit === 'club' && tr < 0) tr = Math.round(tr / 2);
      addTrust(tid, tr);
      if (combos.shield && dec.suit === 'club') bumpBonds(tid, -1);

      /* one reaction line for this decision, right after its effects */
      var lines = def.chat || [];
      if (lines.length) events.push(chatLine(game, pick(game, lines), vars));
    });

    /* combo side effects */
    if (combos.pact) {
      staying.forEach(function (tid) {
        var realP = changeSl(tid, 1);
        events.push({ type: 'effect', kind: 'gain', team: tid, amount: realP, label: c.combos.pact.effectLabel });
      });
      game.trust = clamp(game.trust + rules.pactTrust, 0, 10);
      trustContrib._pact = rules.pactTrust;
    }
    if (combos.meltdown) {
      game.trust = clamp(game.trust - 1, 0, 10);
      trustContrib._meltdown = -1;
    }
    ['pact', 'meltdown', 'covered', 'shield', 'grind'].forEach(function (id) {
      if (!combos[id]) return;
      (c.combos[id].chat || []).forEach(function (line) {
        chatQueue.push(chatLine(game, line, { team: shieldTeam ? teamName(shieldTeam) : '' }));
      });
    });

    /* ambient line that leaks the hidden trust level */
    var band = trustBand(game.trust);
    chatQueue.push(chatLine(game, pick(game, c.chat.ambient[band]), {}));

    /* interleave: effects first, then chat reactions arrive between standings */
    chatQueue.forEach(function (ev) { events.push(ev); });

    /* 4. trust history with the most important cause */
    var delta = game.trust - trustBefore;
    var note = c.ui.quietWeekNote || 'Quiet week';
    var biggest = null, mag = 0;
    Object.keys(trustContrib).forEach(function (k) {
      if (Math.abs(trustContrib[k]) > mag) { mag = Math.abs(trustContrib[k]); biggest = k; }
    });
    if (biggest === '_pact') note = c.combos.pact.trustNote;
    else if (biggest === '_meltdown') note = c.combos.meltdown.trustNote;
    else if (biggest) {
      var bdef = optionDef(sc, decisions[biggest].optionId);
      note = fill(bdef.trustNote || bdef.label, { team: teamName(biggest) });
    }
    game.trustHistory.push({ week: week, label: 'Week ' + week, value: game.trust, delta: delta, note: note });

    /* 5. standings */
    var st = standings(game);
    var sls = {};
    st.forEach(function (r) { sls[r.teamId] = r.shortlists; });
    events.push({ type: 'standings', order: st.map(function (r) { return r.teamId; }), shortlists: sls });

    /* 6. bookkeeping, then advance */
    Object.keys(game.votes).forEach(function (cid) {
      var v = game.votes[cid];
      game.voteLog.push({ round: game.roundIndex, week: week, stage: 'week', cid: cid, teamId: v.teamId, optionId: v.optionId, t: v.t === undefined ? null : v.t });
    });
    game.decisionsLog.push({ round: game.roundIndex, week: week, scenario: sid, decisions: decisions, trust: game.trust });
    game.votes = {};
    game.overrides = {};
    game.roundIndex++;
    return { game: game, events: events };
  }

  function isFinalRound(game) { return game.roundIndex >= game.rounds; }

  /* ---------- Day Zero ---------- */
  function dayZero(game) {
    var c = C();
    var rules = c.rules;
    if (game.dayZeroResult) return { game: game, result: game.dayZeroResult };
    var expected = rules.expectedSlots;
    var slots = clamp(rules.baseSlots + game.trust, rules.baseSlots, rules.maxSlots);
    var skipped = Math.max(0, expected - slots);
    var bonus = Math.max(0, slots - expected);
    var tiles = Math.max(expected, slots);
    var active = activeTeams(game);

    /* firms are listed best first. Which of the normal list skip is random; offers still go best first */
    var firms = c.firms.slice(0, rules.maxSlots);
    var normal = firms.slice(0, expected);
    var litFirms, darkFirms;
    if (slots < expected) {
      var keep = shuffle(game, normal).slice(0, slots);
      litFirms = normal.filter(function (f) { return keep.indexOf(f) !== -1; });
      darkFirms = normal.filter(function (f) { return keep.indexOf(f) === -1; });
    } else {
      litFirms = firms.slice(0, slots);
      darkFirms = [];
    }
    var bonusFirms = bonus > 0 ? litFirms.slice(expected) : [];

    /* weighted largest remainder, never more offers than shortlists */
    var offers = {};
    game.teamIds.forEach(function (id) { offers[id] = 0; });
    var remaining = slots;
    var pool = active.filter(function (id) { return game.teams[id].shortlists > 0; });
    var guard = 0;
    while (remaining > 0 && pool.length && guard++ < 50) {
      var weights = pool.map(function (id) { return Math.pow(game.teams[id].shortlists, rules.offerWeightPower); });
      var total = weights.reduce(function (a, b) { return a + b; }, 0);
      var quotas = pool.map(function (id, i) { return remaining * weights[i] / total; });
      var given = 0;
      var floors = quotas.map(Math.floor);
      pool.forEach(function (id, i) {
        var cap = game.teams[id].shortlists - offers[id];
        var add = Math.min(floors[i], cap);
        offers[id] += add; given += add;
      });
      var left = remaining - given;
      var order = pool.map(function (id, i) { return { id: id, rem: quotas[i] - floors[i], sl: game.teams[id].shortlists }; })
        .sort(function (a, b) { return (b.rem - a.rem) || (b.sl - a.sl); });
      for (var k = 0; k < order.length && left > 0; k++) {
        var tid = order[k].id;
        if (offers[tid] < game.teams[tid].shortlists) { offers[tid]++; left--; given++; }
      }
      remaining -= given;
      pool = pool.filter(function (id) { return offers[id] < game.teams[id].shortlists; });
      if (given === 0) break;
    }
    var unfilled = remaining;

    /* ranking: offers, then shortlists, then board order */
    var tieKey = {};
    game.teamIds.forEach(function (id) { tieKey[id] = rand(game); });
    var ranking = active.slice().sort(function (a, b) {
      return (offers[b] - offers[a]) || (game.teams[b].shortlists - game.teams[a].shortlists) ||
        (tieKey[b] - tieKey[a]);
    });

    /* CTC by rank, moved by Batch Trust (more firms competing = better pay) */
    var ctc = {};
    var shift = Math.round((game.trust - rules.trustStart) * rules.ctcPerTrust);
    var rankIdx = 0;
    ranking.forEach(function (tid) {
      if (offers[tid] > 0) {
        var base = rules.ctcByRank[Math.min(rankIdx, rules.ctcByRank.length - 1)];
        ctc[tid] = Math.max(8, base + shift) + ' LPA';
        rankIdx++;
      } else ctc[tid] = null;
    });
    game.teamIds.forEach(function (tid) { if (ctc[tid] === undefined) ctc[tid] = null; });

    /* hand lit firms to teams: best firms to the top ranked */
    var offerList = [];
    var firmQueue = litFirms.slice();
    ranking.forEach(function (tid) {
      for (var i = 0; i < offers[tid]; i++) {
        var firm = firmQueue.shift();
        offerList.push({ team: tid, firm: firm, ctc: i === 0 ? ctc[tid] : null, top: i === 0 });
      }
    });
    var topFirm = {};
    offerList.forEach(function (o) { if (o.top) topFirm[o.team] = o.firm; });

    var winner = ranking.length && offers[ranking[0]] > 0 ? ranking[0] : null;

    /* per-team record for Day 1 and Day 2 */
    game.teamIds.forEach(function (tid) {
      var t = game.teams[tid];
      if (!t.offersByDay) t.offersByDay = { day0: 0, day1: 0, day2: 0 };
      t.offersByDay.day0 = offers[tid] || 0;
      if (offers[tid] > 0) {
        t.bestCtc = parseInt(ctc[tid], 10);
        t.bestFirm = topFirm[tid] || null;
      }
      if (!t.optedOut && offers[tid] >= (rules.placedAt || 1)) t.placedOn = 'day0';
    });

    var events = [];
    events.push({ type: 'slots', lit: litFirms, dark: darkFirms, bonus: bonusFirms, expected: expected, unfilled: unfilled });
    var reverse = ranking.slice().reverse();
    reverse.forEach(function (tid) {
      events.push({ type: 'offer', team: tid, n: offers[tid], ctc: ctc[tid], firms: offerList.filter(function (o) { return o.team === tid; }).map(function (o) { return o.firm; }) });
    });
    game.teamIds.forEach(function (tid) {
      if (game.teams[tid].optedOut) events.push({ type: 'offer', team: tid, n: 0, ctc: null, firms: [], optedOut: true });
    });
    if (winner) events.push({ type: 'winner', team: winner, line: fill(c.ui.winnerLine, { team: teamName(winner) }) });
    else events.push({ type: 'winner', team: null, line: c.ui.noWinnerLine });

    var dzChat = c.chat.dayZero;
    var vars = { winner: winner ? teamName(winner) : '', n: skipped || bonus };
    events.push(chatLine(game, pick(game, dzChat.morning), vars));
    if (skipped >= 2) events.push(chatLine(game, pick(game, dzChat.skipped), vars));
    if (bonus >= 1) events.push(chatLine(game, pick(game, dzChat.bonus), vars));
    if (winner) events.push(chatLine(game, pick(game, dzChat.winner), vars));

    var result = {
      slots: slots,
      expected: expected,
      maxSlots: tiles,
      firmsSkipped: skipped,
      bonusFirmsCount: bonus,
      bonusFirms: bonusFirms,
      unfilled: unfilled,
      litFirms: litFirms,
      darkFirms: darkFirms,
      offers: offers,
      ctc: ctc,
      topFirm: topFirm,
      offerList: offerList,
      ranking: ranking,
      winner: winner,
      events: events
    };
    game.dayZeroResult = result;
    return { game: game, result: result };
  }

  /* ---------- Bartle ---------- */
  var SUIT_DRAMA = ['club', 'diamond', 'heart', 'spade'];
  function primarySuitOf(counts) {
    var max = 0;
    SUITS.forEach(function (s) { if (counts[s] > max) max = counts[s]; });
    if (max === 0) return { primary: null, tied: [] };
    var tied = SUIT_DRAMA.filter(function (s) { return counts[s] === max; });
    return { primary: tied[0], tied: tied };
  }
  function bartleLabelFor(counts, plural) {
    var c = C();
    var p = primarySuitOf(counts);
    if (!p.primary) return null;
    var key = plural ? 'label' : 'single';
    var names = p.tied.slice(0, 2).map(function (s) { return c.suits[s].symbol + ' ' + c.suits[s][key]; });
    return names.join(' / ');
  }

  /* ---------- epilogues ---------- */
  function tierBonds(v) { return v <= 1 ? 'low' : (v >= 4 ? 'high' : 'mid'); }
  function tierSelf(v) { return v <= 1 ? 'low' : (v >= 4 ? 'high' : 'mid'); }

  function signatureFlag(team) {
    var pri = C().epilogue.flagPriority;
    for (var i = 0; i < pri.length; i++) if (team.flags.indexOf(pri[i]) !== -1) return pri[i];
    return null;
  }

  var BAD_FLAGS = ['doctoredLeak', 'tookSlot', 'fakeDeadline', 'freeRode', 'hoardedSlots', 'usedLeak'];
  function totalOffers(t, dz, tid) {
    if (!t.offersByDay) return (dz && dz.offers[tid]) || 0;
    return (t.offersByDay.day0 || 0) + (t.offersByDay.day1 || 0) + (t.offersByDay.day2 || 0);
  }

  /* a team counts as played once any round shows a real decision for it (phone votes or a presenter call), not a drift */
  function teamPlayed(game, tid) {
    if ((game.voteLog || []).some(function (v) { return v.teamId === tid; })) return true;
    return (game.decisionsLog || []).some(function (r) { var d = r.decisions && r.decisions[tid]; return !!d && d.drift === false; });
  }
  function anyTeamPlayed(game) {
    return game.teamIds.some(function (tid) { return teamPlayed(game, tid); });
  }
  function composeEpilogue(game, tid, dz, topSuit) {
    var c = C();
    var E = c.epilogue;
    var t = game.teams[tid];
    var p = topSuit || primarySuitOf(t.suits).primary || 'diamond';
    var vars = {
      team: teamName(tid),
      firm: t.bestFirm || dz.topFirm[tid] || '',
      ctc: t.bestCtc ? t.bestCtc + ' LPA' : (dz.ctc[tid] || ''),
      week: t.leftWeek,
      friend: t.friendAtNight ? teamName(t.friendAtNight) : 'your friend'
    };
    var bT = tierBonds(t.bonds), sT = tierSelf(t.self);
    var lines = [];
    var heading, endingId;
    if (!teamPlayed(game, tid) && anyTeamPlayed(game) && E.unplayed) {
      vars.sl = t.shortlists || 0;
      return { heading: E.unplayed.heading, lines: [fill(E.unplayed.line, vars)], flag: null, bondsTier: bT, selfTier: sT, art: null, unplayed: true, endingId: 'unplayed' };
    }
    if (t.optedOut) {
      var when = t.leftWeek >= Math.max(2, game.rounds - 1) ? 'early' : 'late';
      heading = E.left.heading[when];
      endingId = 'left:' + when;
      lines.push(fill(pick(game, E.left.first[when]), vars));
      lines.push(fill(pick(game, E.left.self[sT]), vars));
      lines.push(fill(pick(game, E.bonds[bT]), vars));
    } else {
      var n = totalOffers(t, dz, tid);
      var oT = n === 0 ? 'none' : (tid === dz.winner || n >= 3 ? 'top' : 'some');
      heading = E.headings[oT][bT];
      endingId = oT + ':' + bT;
      if (oT === 'top' && bT === 'high' && sT === 'high') { heading = E.fullHouse; endingId = 'fullHouse'; }
      lines.push(fill(pick(game, E.career[oT][p]), vars));
      lines.push(fill(pick(game, E.bonds[bT]), vars));
      lines.push(fill(pick(game, E.self[sT]), vars));
    }
    var flag = signatureFlag(t);
    if (flag && E.flags[flag]) lines.push(fill(E.flags[flag], vars));
    var bad = t.flags.some(function (f) { return BAD_FLAGS.indexOf(f) !== -1; });
    if (bad && t.flags.indexOf('dayHelp') !== -1 && E.redemption && lines.length < 5) lines.push(fill(E.redemption, vars));
    else if ((t.placedOn === 'day1' || t.placedOn === 'day2') && E.placedLate && E.placedLate[t.placedOn] && lines.length < 5) lines.push(fill(E.placedLate[t.placedOn], vars));
    var art = c.art && c.art.life ? (t.optedOut ? c.art.life.left : c.art.life[bT]) : null;
    return { heading: heading, lines: lines, flag: flag, bondsTier: bT, selfTier: sT, art: art || null, endingId: endingId };
  }

  function reveal(game) {
    var c = C();
    var dz = game.dayZeroResult || dayZero(game).result;
    ensureDays(game);
    var per = personal(game);
    var teams = game.teamIds.map(function (tid) {
      var t = game.teams[tid];
      var tt = teamTraits(game, tid, per);
      var decided = SUITS.some(function (s) { return (t.suits[s] || 0) > 0; });
      var top = decided ? tt.order[0] : null;
      return {
        teamId: tid,
        name: teamName(tid),
        optedOut: t.optedOut,
        leftWeek: t.leftWeek,
        offers: dz.offers[tid] || 0,
        offersByDay: clone(t.offersByDay || { day0: dz.offers[tid] || 0, day1: 0, day2: 0 }),
        offersTotal: totalOffers(t, dz, tid),
        placedOn: t.placedOn || null,
        ctc: t.bestCtc ? t.bestCtc + ' LPA' : (dz.ctc[tid] || null),
        bestFirm: t.bestFirm || dz.topFirm[tid] || null,
        shortlists: t.shortlists,
        bonds: t.bonds,
        self: t.self,
        suits: clone(t.suits),
        traits: tt.values,
        traitOrder: tt.order,
        primarySuit: top,
        bartleLabel: top ? c.suits[top].symbol + ' ' + c.suits[top].label : c.ui.noTypeLabel,
        epilogue: composeEpilogue(game, tid, dz, top)
      };
    });
    teams.forEach(function (tm) { tm.endingId = tm.epilogue ? tm.epilogue.endingId || null : null; });
    var skipped = dz.firmsSkipped;
    var bonusN = dz.bonusFirmsCount || 0;
    var returnedFirms = [];
    (game.dayResults || []).forEach(function (r) { (r.returned || []).forEach(function (f) { returnedFirms.push(f); }); });
    var stillGone = Math.max(0, skipped - returnedFirms.length);
    var firmsLine = skipped > 0 ? fill(c.ui.firmsLine, { n: skipped }) : (bonusN > 0 ? fill(c.ui.firmsLineBonus, { n: bonusN }) : c.ui.firmsLineNone);
    if (skipped > 0 && returnedFirms.length && c.ui.firmsReturnedLine) firmsLine += ' ' + fill(c.ui.firmsReturnedLine, { m: returnedFirms.length });
    var juniorsLine = stillGone > 0 ? fill(c.ui.juniorsLine, { n: stillGone }) : (bonusN > 0 ? fill(c.ui.juniorsLineBonus, { n: bonusN }) : c.ui.juniorsLineNone);
    return {
      trust: {
        start: game.trustHistory[0].value,
        end: game.trust,
        max: 10,
        history: clone(game.trustHistory)
      },
      firmsSkipped: skipped,
      firmsReturned: returnedFirms,
      bonusFirms: bonusN,
      days: (game.dayResults || []).map(function (r) {
        return { day: r.day, lit: r.lit.slice(), dark: r.dark.slice(), returned: r.returned.slice(), offers: clone(r.offers), placed: r.placed.slice() };
      }),
      firmsLine: firmsLine,
      juniorsLine: juniorsLine,
      teams: teams,
      credits: clone(c.credits)
    };
  }

  /* ---------- traits: smooth 0-100 values, never two at the same level ---------- */
  function hashUnit(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return (h >>> 0) / 4294967296;
  }

  /* shares of 100, rounded, then forced strictly apart from the bottom up (sum may drift a little above 100) */
  function toPercents(raw, salt) {
    var vals = {};
    SUITS.forEach(function (s) { vals[s] = Math.max(0.01, raw[s]) + hashUnit(salt + ':' + s) * 0.35; });
    var tot = SUITS.reduce(function (a, s) { return a + vals[s]; }, 0);
    var order = SUITS.slice().sort(function (a, b) { return vals[b] - vals[a]; });
    var out = {};
    order.forEach(function (s) { out[s] = Math.max(1, Math.round(100 * vals[s] / tot)); });
    for (var i = order.length - 2; i >= 0; i--) {
      if (out[order[i]] <= out[order[i + 1]]) out[order[i]] = out[order[i + 1]] + 1;
    }
    if (out[order[0]] > 100) out[order[0]] = 100;
    return { values: out, order: order };
  }

  function traitProfile(cid, sig) {
    var raw = { diamond: 1, spade: 1, heart: 1, club: 1 };
    var parts = { diamond: [], spade: [], heart: [], club: [] };
    function add(suit, amt, key, vars) {
      if (!amt) return;
      raw[suit] += amt;
      var list = parts[suit];
      for (var i = 0; i < list.length; i++) if (list[i].key === key) { list[i].amount += amt; return; }
      list.push({ key: key, amount: amt, vars: vars || {} });
    }
    var votes = sig.votes || [];
    var m = votes.length;
    var bySuit = { diamond: 0, spade: 0, heart: 0, club: 0 };
    votes.forEach(function (v) { if (v.suit) bySuit[v.suit]++; });
    SUITS.forEach(function (s) { if (bySuit[s]) add(s, 10 * bySuit[s], 'votes', { n: bySuit[s], m: m, suit: s }); });
    if (sig.leave) add('spade', 7 * sig.leave, 'leave', {});
    var followed = votes.filter(function (v) { return v.followed === true; }).length;
    var against = votes.filter(function (v) { return v.followed === false; }).length;
    if (followed) add('heart', 2.5 * followed, 'followed', { n: followed, m: m });
    if (against) { add('spade', 1.5 * against, 'against', { n: against }); add('club', 1 * against, 'against', { n: against }); }
    var times = votes.map(function (v) { return v.t; }).filter(function (x) { return typeof x === 'number' && x >= 0; });
    if (times.length) {
      var avg = times.reduce(function (a, b) { return a + b; }, 0) / times.length / 1000;
      var sec = Math.max(1, Math.round(avg));
      if (avg < 8) { add('diamond', 3, 'fast', { s: sec }); add('club', 1.5, 'fast', { s: sec }); }
      else if (avg > 18) add('spade', 3, 'slow', { s: sec });
      else add('diamond', 1, 'fast', { s: sec });
    }
    var tl = sig.tele || {};
    if (tl.nClues) add('spade', 1.5 * Math.min(tl.nClues, 8), 'clues', { n: tl.nClues });
    if (tl.emotes) add('heart', 1 * Math.min(tl.emotes, 10), 'emotes', { n: tl.emotes });
    if (tl.switches) add('spade', 0.8 * Math.min(tl.switches, 5), 'switches', { n: tl.switches });
    if (tl.moves) add('spade', Math.min(2.5, tl.moves / 60), 'moves', {});
    if (tl.talk) {
      SUITS.forEach(function (s) {
        var n = tl.talk[s] || 0;
        if (!n) return;
        var best = null, bestN = 0;
        Object.keys(tl.talkLines || {}).forEach(function (id) {
          var ln = talkLine(id), k = tl.talkLines[id];
          if (ln && ln.suit === s && k > bestN) { best = ln; bestN = k; }
        });
        add(s, 1.2 * Math.min(n, 6), 'talk', { n: bestN || n, line: best ? best.text : '' });
      });
    }
    var pct = toPercents(raw, String(cid));
    var top = pct.order[0];
    var best = null;
    parts[top].forEach(function (p) { if (p.key !== 'moves' && (!best || p.amount > best.amount)) best = p; });
    return { traits: pct.values, order: pct.order, top: top, why: best };
  }

  function whyText(top, best) {
    var c = C();
    var W = (c.ui && c.ui.why) || {};
    if (!best) return W.none || '';
    var v = best.vars || {};
    var sk = v.suit || top;
    var suitName = c.suits[sk] ? c.suits[sk].symbol + ' ' + c.suits[sk].single : '';
    return fill(W[best.key] || W.none || '', { n: v.n, m: v.m, s: v.s, line: v.line, suit: suitName, times: v.n === 1 ? 'time' : 'times' });
  }

  function teamTraits(game, tid, per) {
    var raw = { diamond: 1, spade: 1, heart: 1, club: 1 };
    var t = game.teams[tid];
    SUITS.forEach(function (s) { raw[s] += 10 * ((t.suits && t.suits[s]) || 0); });
    Object.keys(per || {}).forEach(function (cid) {
      var p = per[cid];
      if (p.teamId !== tid || !p.weeks) return;
      SUITS.forEach(function (s) { raw[s] += (p.traits[s] || 0) / 25; });
    });
    return toPercents(raw, 'team:' + tid);
  }

  /* ---------- personal results for phones ---------- */
  function personal(game) {
    var c = C();
    var sigs = {};
    function sigOf(cid) { return sigs[cid] || (sigs[cid] = { teamId: null, votes: [], leave: 0 }); }
    game.voteLog.forEach(function (v) {
      var sg = sigOf(v.cid);
      sg.teamId = v.teamId;
      var def = null;
      if (v.stage === 'day') def = dayOptionDef(v.optionId);
      else {
        var sc = scenarioById(game.scenarioIds[v.round]);
        def = sc ? optionDef(sc, v.optionId) : null;
      }
      var log = game.decisionsLog[v.round];
      var dec = log && log.decisions && log.decisions[v.teamId];
      if (v.optionId === 'leave') sg.leave++;
      sg.votes.push({ optionId: v.optionId, suit: def && def.suit ? def.suit : null, followed: dec ? dec.optionId === v.optionId : null, t: typeof v.t === 'number' ? v.t : null });
    });
    Object.keys(game.tele || {}).forEach(function (cid) { sigOf(cid); });
    var out = {};
    Object.keys(sigs).forEach(function (cid) {
      var sg = sigs[cid];
      var prof = traitProfile(cid, { votes: sg.votes, leave: sg.leave, tele: (game.tele || {})[cid] });
      var counts = { diamond: 0, spade: 0, heart: 0, club: 0 };
      sg.votes.forEach(function (v) { if (v.suit) counts[v.suit]++; });
      var voted = sg.votes.length > 0;
      var top = voted ? prof.top : null;
      out[cid] = {
        teamId: sg.teamId,
        votes: sg.votes.map(function (v) { return v.optionId; }),
        suits: counts,
        followed: sg.votes.filter(function (v) { return v.followed === true; }).length,
        weeks: sg.votes.length,
        traits: prof.traits,
        traitOrder: prof.order,
        primarySuit: top,
        bartleLabel: top ? c.suits[top].symbol + ' ' + c.suits[top].single : c.ui.noTypeLabel,
        blurb: top ? c.suits[top].blurb : c.ui.noTypeBlurb,
        why: voted ? whyText(top, prof.why) : ((c.ui.why && c.ui.why.none) || ''),
        said: saidOf((game.tele || {})[cid]),
        heard: ((game.tele || {})[cid] && game.tele[cid].heard) || 0
      };
    });
    return out;
  }

  /* ---------- movement and reactions from the phones (they only feed the trait bars) ---------- */
  var NOT_CLUES = null;
  function isNotClue(id) {
    if (!NOT_CLUES) {
      NOT_CLUES = { leave: 1, exit: 1, drift: 1, hub: 1, gate: 1 };
      var c = C();
      c.rounds.forEach(function (r) { r.options.forEach(function (o) { NOT_CLUES[o.id] = 1; }); });
      if (c.dayOptions) ['placed', 'unplaced'].forEach(function (k) { c.dayOptions[k].forEach(function (o) { NOT_CLUES[o.id] = 1; }); });
    }
    return !!NOT_CLUES[id];
  }
  function teleOf(game, cid) {
    if (!game.tele) game.tele = {};
    var t = game.tele[cid];
    if (!t) t = game.tele[cid] = { clues: {}, nClues: 0, moves: 0, dist: 0, emotes: 0, switches: 0 };
    if (!t.talk) { t.talk = {}; t.talkLines = {}; t.talkN = 0; t.heard = 0; }
    return t;
  }
  function sceneKey(game) {
    if (game.roundIndex < game.rounds) return game.scenarioIds[game.roundIndex] || 'x';
    return (game.days && game.days[game.dayIndex]) || 'end';
  }
  function noteMove(game, cid, p) {
    if (!cid || !p) return false;
    var t = teleOf(game, cid);
    if (t.moves < 100000) t.moves++;
    var d = Number(p.dist);
    if (isFinite(d) && d > 0) t.dist += Math.min(d, 5000);
    var near = p.near;
    if (typeof near === 'string' && near && near.length <= 40 && !isNotClue(near)) {
      var key = sceneKey(game) + ':' + near;
      if (!t.clues[key] && t.nClues < 60) { t.clues[key] = 1; t.nClues++; }
    }
    return true;
  }
  function noteEmote(game, cid) {
    if (!cid) return false;
    var t = teleOf(game, cid);
    if (t.emotes < 100000) t.emotes++;
    return true;
  }
  /* the line a player said most in the corridor: { text, n, total } or null */
  function saidOf(tl) {
    if (!tl || !tl.talkN) return null;
    var best = null, bestN = 0;
    Object.keys(tl.talkLines || {}).forEach(function (id) {
      var ln = talkLine(id), k = tl.talkLines[id];
      if (ln && k > bestN) { best = ln; bestN = k; }
    });
    return best ? { text: best.text, n: bestN, total: tl.talkN, line: fill(((C().ui.why || {}).talk) || '', { line: best.text, n: bestN, times: bestN === 1 ? 'time' : 'times' }) } : null;
  }
  /* corridor talk: returns the line ({id, text, suit}) or null for an unknown id */
  function talkLine(id) {
    var T = C().talk;
    if (!T || !T.lines) return null;
    for (var i = 0; i < T.lines.length; i++) if (T.lines[i].id === id) return T.lines[i];
    return null;
  }
  function noteTalk(game, cid, lineId, toCid) {
    var line = talkLine(lineId);
    if (!cid || !line) return null;
    var t = teleOf(game, cid);
    if (t.talkN >= 2000) return line;
    t.talkN++;
    t.talk[line.suit] = (t.talk[line.suit] || 0) + 1;
    t.talkLines[line.id] = (t.talkLines[line.id] || 0) + 1;
    if (toCid && toCid !== cid) { var r = teleOf(game, toCid); if (r.heard < 100000) r.heard++; }
    return line;
  }

  /* ---------- Day 1 and Day 2 ---------- */
  function ensureDays(game) {
    var c = C();
    if (!game.days) game.days = (c.days || []).map(function (d) { return d.id; });
    if (typeof game.dayIndex !== 'number') game.dayIndex = 0;
    if (!game.dayResults) game.dayResults = [];
    if (!game.tele) game.tele = {};
    if (c.dayOptions) ['placed', 'unplaced'].forEach(function (k) {
      if (!game.letterOrder['day:' + k]) game.letterOrder['day:' + k] = c.dayOptions[k].map(function (o) { return o.id; });
    });
    game.teamIds.forEach(function (tid) {
      var t = game.teams[tid];
      if (!t.offersByDay) t.offersByDay = { day0: 0, day1: 0, day2: 0 };
      if (t.ctcBonus === undefined) t.ctcBonus = 0;
      if (t.placedOn === undefined) t.placedOn = null;
      if (t.bestCtc === undefined) t.bestCtc = null;
      if (t.bestFirm === undefined) t.bestFirm = null;
    });
  }

  function dayStatus(game, tid) {
    var t = game.teams[tid];
    if (!t || t.optedOut) return 'out';
    return t.placedOn ? 'placed' : 'unplaced';
  }
  function dayIds(game, status) { return (game.letterOrder['day:' + status] || []).slice(); }

  function isDaysDone(game) {
    if (!game.days || !game.days.length) return true;
    if (!game.dayZeroResult) return false;
    var idx = game.dayIndex || 0;
    if (idx >= game.days.length) return true;
    if (!game.teamIds.some(function (tid) { return dayStatus(game, tid) !== 'out'; })) return true;
    if (idx >= 1 && !game.teamIds.some(function (tid) { return dayStatus(game, tid) === 'unplaced'; })) return true;
    return false;
  }
  function dayActive(game) {
    return !!game.dayZeroResult && game.roundIndex >= game.rounds && !isDaysDone(game);
  }

  function usedFirms(game) {
    var used = {};
    if (game.dayZeroResult) game.dayZeroResult.litFirms.forEach(function (f) { used[f] = 1; });
    (game.dayResults || []).forEach(function (r) { r.tiles.forEach(function (f) { used[f] = 1; }); });
    return used;
  }
  /* Day 1 can bring back firms that skipped Day Zero, if the batch has earned its trust back */
  function dayTiles(game, dayN, trust) {
    var c = C(), R = c.rules, dz = game.dayZeroResult;
    var used = usedFirms(game);
    var returning = [];
    if (dayN === 1 && trust >= R.returnTrust) {
      returning = dz.darkFirms.filter(function (f) { return !used[f]; }).slice(0, R.maxReturning);
    }
    var queue = c.firms.slice(R.expectedSlots).concat(c.dayFirms || []);
    var tiles = returning.slice();
    for (var i = 0; i < queue.length && tiles.length < R.dayTiles; i++) {
      var f = queue[i];
      if (!used[f] && tiles.indexOf(f) === -1 && dz.darkFirms.indexOf(f) === -1) tiles.push(f);
    }
    return { tiles: tiles, returning: returning };
  }
  /* firms that come on a day: a fixed base (5 on Day 1, 3 on Day 2) plus one per placed team
     that ran mocks, never fewer than dayMinSlots. Trust acts through Day Zero and returning firms. */
  function dayLitCount(dayN, trust, helpers) {
    var R = C().rules;
    var base = R.dayBaseSlots[Math.min(dayN - 1, R.dayBaseSlots.length - 1)];
    return clamp(base + (helpers || 0), R.dayMinSlots || 2, R.dayTiles);
  }

  function dayLetter(status, i) { return i < 0 ? '-' : DAY_LETTERS[(status === 'unplaced' ? 4 : 0) + i]; }
  function dayOptionView(game, status) {
    return dayIds(game, status).map(function (oid, i) {
      var o = dayOptionDef(oid);
      return { id: o.id, letter: dayLetter(status, i), suit: o.suit, label: o.label, short: o.short || o.label, visible: showEffects() ? (o.visible || '') : '', who: status };
    });
  }

  function dayScenario(game) {
    if (!game.dayZeroResult || game.roundIndex < game.rounds) return null;
    ensureDays(game);
    if (isDaysDone(game)) return null;
    var c = C();
    var id = game.days[game.dayIndex];
    var def = null;
    (c.days || []).forEach(function (d) { if (d.id === id) def = d; });
    if (!def) return null;
    var dayN = game.dayIndex + 1;
    var statusByTeam = {}, optionsByTeam = {};
    game.teamIds.forEach(function (tid) {
      var st = dayStatus(game, tid);
      statusByTeam[tid] = st;
      optionsByTeam[tid] = st === 'out' ? [] : dayOptionView(game, st);
    });
    var preview = dayTiles(game, dayN, game.trust);
    var firmsToday = Math.min(preview.tiles.length, dayLitCount(dayN, game.trust, 0) + preview.returning.length);
    return {
      id: def.id,
      index: game.dayIndex,
      stage: 'day',
      day: dayN,
      week: null,
      daysLeft: 0,
      title: def.title,
      clock: def.clock,
      hook: def.hook || null,
      art: def.art || (c.art && c.art.days ? c.art.days[def.id] : null) || null,
      setup: def.setup,
      phoneSetup: def.phoneSetup || def.setup,
      statusByTeam: statusByTeam,
      optionsByTeam: optionsByTeam,
      options: dayOptionView(game, 'placed').concat(dayOptionView(game, 'unplaced')),
      leaveOption: null,
      firmsToday: firmsToday,
      statusLines: {
        placed: c.ui.dayStatus.placed,
        unplaced: fill(c.ui.dayStatus.unplaced, { n: firmsToday }),
        out: c.ui.dayStatus.out
      }
    };
  }

  function resolveDay(game) {
    var c = C(), R = c.rules;
    var ds = dayScenario(game);
    if (!ds) return { game: game, events: [] };
    var dayN = ds.day, dayId = ds.id, dayKey = 'day' + dayN;
    var events = [];
    var tal = tally(game);
    var inTeams = game.teamIds.filter(function (tid) { return ds.statusByTeam[tid] !== 'out'; });

    /* 1. decisions, each team from its own set */
    var decisions = {};
    inTeams.forEach(function (tid) {
      var st = ds.statusByTeam[tid];
      var d = decideTeam(game, tid, tal);
      var ids = dayIds(game, st);
      var ok = !d.drift && ids.indexOf(d.optionId) !== -1;
      var def = ok ? dayOptionDef(d.optionId) : c.dayDrift[st];
      var idx = ok ? ids.indexOf(d.optionId) : -1;
      decisions[tid] = {
        optionId: ok ? d.optionId : 'drift',
        suit: ok ? (def.suit || null) : null,
        label: def.label,
        letter: dayLetter(st, idx),
        votes: clone(tal[tid].counts),
        total: tal[tid].total,
        tieBreak: d.tieBreak,
        drift: !ok,
        override: d.override,
        status: st
      };
    });
    events.push({ type: 'decisions', week: null, day: dayN, stage: 'day', decisions: decisions });
    publicNews(game, decisions, function (oid) { return dayOptionDef(oid); }, { day: dayN }).forEach(function (ev) { events.push(ev); });
    var dchat = c.chat.days || {};
    var morning = dchat.morning && dchat.morning[dayKey];
    if (morning && morning.length) events.push(chatLine(game, pick(game, morning), {}));

    /* 2. effects */
    var trustBefore = game.trust;
    var contrib = {};
    var helpers = 0;
    var odds = {};
    game.teamIds.forEach(function (tid) {
      var dec = decisions[tid];
      if (!dec) return;
      var def = dec.drift ? c.dayDrift[dec.status] : dayOptionDef(dec.optionId);
      var e = def.effects || {};
      var t = game.teams[tid];
      var vars = { team: teamName(tid), teamId: tid };
      t.history.push({ week: null, day: dayN, scenario: dayId, optionId: dec.optionId, suit: dec.suit });
      if (dec.suit) t.suits[dec.suit]++;
      if (def.flag) t.flags.push(def.flag);
      t.bonds = clamp(t.bonds + (e.bonds || 0), 0, 8);
      t.self = clamp(t.self + (e.self || 0), 0, 8);
      if (e.trust) {
        game.trust = clamp(game.trust + e.trust, 0, 10);
        contrib[tid] = (contrib[tid] || 0) + e.trust;
      }
      if (e.help) helpers += e.help;
      if (e.ctc) {
        t.ctcBonus = (t.ctcBonus || 0) + e.ctc;
        if (typeof t.bestCtc === 'number') t.bestCtc += e.ctc;
      }
      if (dec.status === 'unplaced') odds[tid] = typeof e.odds === 'number' ? e.odds : 1;
      events.push({ type: 'effect', kind: 'day', team: tid, status: dec.status, optionId: dec.optionId, label: fill(def.effectLabel || def.label, vars), ctc: e.ctc || 0, help: e.help || 0, odds: dec.status === 'unplaced' ? odds[tid] : null });
      var lines = def.chat || [];
      if (lines.length) events.push(chatLine(game, pick(game, lines), vars));
    });

    /* 3. firms today: trust after today's choices, plus one per placed team that ran mocks */
    var td = dayTiles(game, dayN, game.trust);
    /* returning firms come on top of the day's own firms; only firms that came are shown */
    var litN = Math.min(td.tiles.length, dayLitCount(dayN, game.trust, helpers) + td.returning.length);
    var lit = td.tiles.slice(0, litN);
    var dark = [];
    var returned = td.returning.filter(function (f) { return lit.indexOf(f) !== -1; });

    /* 4. offers: each firm, best first, picks a team still interviewing, weighted by today's choice */
    var offers = {}, firmsByTeam = {};
    game.teamIds.forEach(function (tid) { offers[tid] = 0; firmsByTeam[tid] = []; });
    var pool = game.teamIds.filter(function (tid) { return decisions[tid] && decisions[tid].status === 'unplaced' && odds[tid] > 0; });
    var unfilled = 0;
    lit.forEach(function (firm) {
      var cands = pool.filter(function (tid) { return offers[tid] < R.dayCapPerTeam; });
      if (!cands.length) { unfilled++; return; }
      var w = cands.map(function (tid) { return odds[tid] * (1 + game.teams[tid].shortlists / 20); });
      var tot = w.reduce(function (a, b) { return a + b; }, 0);
      var r = rand(game) * tot;
      var chosen = cands[cands.length - 1];
      for (var i = 0; i < cands.length; i++) { r -= w[i]; if (r <= 0) { chosen = cands[i]; break; } }
      offers[chosen]++;
      firmsByTeam[chosen].push(firm);
    });

    /* 5. CTC and who is placed now */
    var shift = Math.round((game.trust - R.trustStart) * R.ctcPerTrust);
    var baseCtc = R.dayCtc[Math.min(dayN - 1, R.dayCtc.length - 1)];
    var newlyPlaced = [];
    var ctcOut = {};
    game.teamIds.forEach(function (tid) {
      var t = game.teams[tid];
      t.offersByDay[dayKey] = (t.offersByDay[dayKey] || 0) + offers[tid];
      ctcOut[tid] = null;
      if (offers[tid] > 0) {
        var ctcN = Math.max(8, baseCtc + shift + (t.ctcBonus || 0));
        ctcOut[tid] = ctcN + ' LPA';
        if (typeof t.bestCtc !== 'number' || ctcN > t.bestCtc) { t.bestCtc = ctcN; t.bestFirm = firmsByTeam[tid][0]; }
      }
      if (!t.placedOn && !t.optedOut && totalOffers(t) >= R.placedAt) { t.placedOn = dayKey; newlyPlaced.push(tid); }
    });

    events.push({ type: 'dayslots', day: dayN, tiles: lit.slice(), lit: lit, dark: dark, returned: returned, unfilled: unfilled, helpers: helpers });
    game.teamIds.forEach(function (tid) {
      if (!decisions[tid] || decisions[tid].status !== 'unplaced') return;
      events.push({ type: 'dayoffer', day: dayN, team: tid, n: offers[tid], ctc: ctcOut[tid], firms: firmsByTeam[tid].slice(), placed: newlyPlaced.indexOf(tid) !== -1 });
    });
    if (returned.length && dchat.returned) events.push(chatLine(game, pick(game, dchat.returned), { firm: returned[0] }));
    newlyPlaced.forEach(function (tid) {
      if (dchat.placed) events.push(chatLine(game, pick(game, dchat.placed), { team: teamName(tid), teamId: tid }));
    });
    var anySitting = game.teamIds.some(function (tid) { return decisions[tid] && decisions[tid].status === 'unplaced'; });
    if (anySitting && !game.teamIds.some(function (tid) { return offers[tid] > 0; }) && dchat.none) events.push(chatLine(game, pick(game, dchat.none), {}));
    events.push(chatLine(game, pick(game, c.chat.ambient[trustBand(game.trust)]), {}));

    /* 6. trust history */
    var delta = game.trust - trustBefore;
    var note = c.ui.quietDayNote || c.ui.quietWeekNote || 'Quiet';
    var big = null, mag = 0;
    Object.keys(contrib).forEach(function (k) { if (Math.abs(contrib[k]) > mag) { mag = Math.abs(contrib[k]); big = k; } });
    if (big) {
      var bdef = dayOptionDef(decisions[big].optionId);
      if (bdef) note = fill(bdef.trustNote || bdef.effectLabel || bdef.label, { team: teamName(big) });
    }
    game.trustHistory.push({ week: null, day: dayN, label: 'Day ' + dayN, value: game.trust, delta: delta, note: note });

    /* 7. the board still counts shortlists; offers are in the dayoffer events */
    var st = standings(game);
    var sls = {};
    st.forEach(function (row) { sls[row.teamId] = row.shortlists; });
    events.push({ type: 'standings', order: st.map(function (row) { return row.teamId; }), shortlists: sls });

    /* 8. bookkeeping, then advance */
    var roundNo = game.rounds + game.dayIndex;
    Object.keys(game.votes).forEach(function (cid) {
      var v = game.votes[cid];
      game.voteLog.push({ round: roundNo, week: null, day: dayN, stage: 'day', cid: cid, teamId: v.teamId, optionId: v.optionId, t: v.t === undefined ? null : v.t });
    });
    game.decisionsLog.push({ round: roundNo, week: null, day: dayN, scenario: dayId, decisions: decisions, trust: game.trust });
    game.dayResults.push({ day: dayN, id: dayId, tiles: lit.slice(), lit: lit, dark: dark, returned: returned, unfilled: unfilled, helpers: helpers, offers: clone(offers), ctc: ctcOut, firmsByTeam: firmsByTeam, placed: newlyPlaced });
    game.votes = {};
    game.overrides = {};
    game.dayIndex++;
    if (c.dayOptions) ['placed', 'unplaced'].forEach(function (k) { game.letterOrder['day:' + k] = shuffle(game, c.dayOptions[k].map(function (o) { return o.id; })); });
    return { game: game, events: events };
  }

  /* ---------- every ending, as a tree: root > stayed or left > offers > bonds ---------- */
  function endingsTree(game) {
    var c = C(), E = c.epilogue, L = c.endingsTree || {};
    var off = L.offers || {}, bo = L.bonds || {}, lw = L.leftWhen || {};
    function leaf(id, label, heading) { return { id: id, label: label, heading: heading, children: [] }; }
    var stayed = ['top', 'some', 'none'].map(function (oT) {
      var kids = ['high', 'mid', 'low'].map(function (bT) { return leaf(oT + ':' + bT, bo[bT] || bT, E.headings[oT][bT]); });
      if (oT === 'top' && E.fullHouse) kids.unshift(leaf('fullHouse', L.fullHouse || 'Everything', E.fullHouse));
      return { id: 'o:' + oT, label: off[oT] || oT, children: kids };
    });
    var root = { id: 'root', label: L.root || 'Day Zero', children: [
      { id: 'stayed', label: L.stayed || 'Stayed', children: stayed },
      { id: 'left', label: L.left || 'Left', children: ['early', 'late'].map(function (w) { return leaf('left:' + w, lw[w] || w, E.left.heading[w]); }) }
    ] };
    if (game && E.unplayed && anyTeamPlayed(game) && game.teamIds.some(function (tid) { return !teamPlayed(game, tid); })) {
      root.children.push(leaf('unplayed', L.unplayed || 'Nobody played', E.unplayed.heading));
    }
    return root;
  }

  /* ---------- outsiders ---------- */
  function whisperOptions() { return clone(C().whispers); }

  function addWhisper(game, teamId, whisperId) {
    var t = game.teams[teamId];
    if (!t || !t.optedOut) return null;
    var key = String(game.roundIndex);
    game.whispersUsed[key] = game.whispersUsed[key] || {};
    if (game.whispersUsed[key][teamId]) return null;
    var w = null;
    C().whispers.forEach(function (x) { if (x.id === whisperId) w = x; });
    if (!w) return null;
    game.whispersUsed[key][teamId] = true;
    return chatLine(game, { sender: C().ui.outsiderSender, text: w.text, tone: 'outsider' }, { team: teamName(teamId), teamId: teamId });
  }

  function outsiderView(game) {
    var any = game.teamIds.some(function (id) { return game.teams[id].optedOut; });
    if (!any) return null;
    var teams = {};
    game.teamIds.forEach(function (id) { teams[id] = { bonds: game.teams[id].bonds, self: game.teams[id].self }; });
    return { trust: game.trust, teams: teams };
  }

  root.DZEngine = {
    version: '1.1.0',
    TEAM_ORDER: TEAM_ORDER,
    SUITS: SUITS,
    createGame: createGame,
    currentScenario: currentScenario,
    phoneSetupFor: phoneSetupFor,
    castVote: castVote,
    clearVote: clearVote,
    tally: tally,
    setOverride: setOverride,
    resolveRound: resolveRound,
    isFinalRound: isFinalRound,
    standings: standings,
    dayZero: dayZero,
    reveal: reveal,
    personal: personal,
    whisperOptions: whisperOptions,
    addWhisper: addWhisper,
    outsiderView: outsiderView,
    friendOf: friendOf,
    teamName: teamName,
    teamMeta: teamMeta,
    weekNumber: weekNumber,
    trustBand: trustBand,
    dayScenario: dayScenario,
    resolveDay: resolveDay,
    isDaysDone: isDaysDone,
    dayStatus: dayStatus,
    dayOptionDef: dayOptionDef,
    noteMove: noteMove,
    noteEmote: noteEmote,
    noteTalk: noteTalk,
    talkLine: talkLine,
    endingsTree: endingsTree
  };
})(typeof window !== 'undefined' ? window : globalThis);
