(function () {
  "use strict";
  const D = window.RASA_DATA;
  const $ = (id) => document.getElementById(id);
  const stage = $("stage"), grade = $("grade"), scene = $("scene"), passenger = $("passenger");
  const params = new URLSearchParams(location.search);
  const DEMO = params.has("demo");
  const IDLE_MS = DEMO ? 3500 : 10000;
  const STORE = "missedcall.found.v1";

  // How each rasa's colour sits on the frame. Bharata's colour is the overlay;
  // the filter pushes the frame toward it (white washes out, black crushes).
  const GRADE = {
    hasya:     { o: 0.9,  f: "brightness(1.45) saturate(0.5) contrast(0.85)" },
    shringara: { o: 0.95, f: "brightness(0.8) saturate(1.3)" },
    karuna:    { o: 1,    f: "grayscale(0.85) brightness(0.9)" },
    raudra:    { o: 0.95, f: "contrast(1.35) saturate(1.6)" },
    vira:      { o: 0.9,  f: "brightness(1.1) saturate(1.4) contrast(1.1)" },
    bhayanaka: { o: 1,    f: "brightness(0.42) contrast(1.6)" },
    bibhatsa:  { o: 0.95, f: "saturate(1.5) contrast(1.15)" },
    adbhuta:   { o: 0.9,  f: "brightness(1.25) saturate(1.5)" },
    rasabhasa: { o: 0.8,  f: "none" },
    shanta:    { o: 0.7,  f: "brightness(0.95) saturate(0.4) blur(0.6px)" }
  };

  const STEPS = [
    { key: "vibhava", list: D.VIBHAVA, no: "1 / 3 · vibhava", title: "What does the night give you?", hint: "The cause: what you see in the cab." },
    { key: "anubhava", list: D.ANUBHAVA, no: "2 / 3 · anubhava", title: "What does your body do?", hint: "The sign: how the passenger reacts." },
    { key: "vyabhichari", list: D.VYABHICHARI, no: "3 / 3 · vyabhichari", title: "What passes through you?", hint: "The passing feeling underneath." }
  ];

  let step = 0, picks = [], idleTimer = null, busy = false;

  // ---------- storage ----------
  function loadFound() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } }
  function saveFound(f) { try { localStorage.setItem(STORE, JSON.stringify(f)); } catch (e) {} }
  let found = loadFound();

  // ---------- scene building ----------
  function buildScene() {
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, parent) => { const el = document.createElementNS(NS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); parent.appendChild(el); return el; };
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    // skyline, drawn twice so the loop is seamless
    const sky = $("skyline");
    for (let copy = 0; copy < 2; copy++) {
      let x = 0; seed = 7;
      while (x < 1080) {
        const w = 60 + rnd() * 110, h = 140 + rnd() * 330, bx = copy * 1080 + x;
        mk("rect", { x: bx, y: 1070 - h, width: w, height: h, fill: "#0a0c18" }, sky);
        for (let wy = 1070 - h + 20; wy < 1050; wy += 34) for (let wx = bx + 10; wx < bx + w - 14; wx += 26)
          if (rnd() > 0.62) mk("rect", { x: wx, y: wy, width: 12, height: 16, fill: rnd() > 0.5 ? "#e8b860" : "#9fb6e8", opacity: 0.55 }, sky);
        x += w + 6;
      }
    }
    // street lamps passing fast
    const lamps = $("lamps");
    for (let i = 0; i < 8; i++) {
      const x = i * 270;
      mk("rect", { x: x, y: 700, width: 8, height: 380, fill: "#05060c" }, lamps);
      mk("circle", { cx: x + 4, cy: 700, r: 46, fill: "#ffcf7a", opacity: 0.22 }, lamps);
      mk("circle", { cx: x + 4, cy: 700, r: 12, fill: "#ffe2a8" }, lamps);
    }
    // rain streaks
    const rain = $("rain"); seed = 3;
    for (let i = 0; i < 90; i++) {
      const x = 70 + rnd() * 980, y = 250 + rnd() * 400;
      const l = mk("line", { x1: x, y1: y, x2: x - 8, y2: y + 46, stroke: "#c8d6ff", "stroke-width": 2.4, opacity: 0.45 }, rain);
      l.style.animationDelay = (-rnd() * 0.55).toFixed(2) + "s";
    }
    // diwali strings across balconies
    const dw = $("diwali"); seed = 11;
    const colours = ["#ffb03a", "#ff5a5a", "#ffe066", "#7cf0a0", "#ff8ad8"];
    for (let r = 0; r < 4; r++) {
      const y0 = 560 + r * 120;
      for (let i = 0; i < 24; i++) {
        const c = mk("circle", { cx: 90 + i * 40, cy: y0 + Math.sin(i / 2) * 18, r: 6, fill: colours[(i + r) % 5] }, dw);
        c.style.animationDelay = (rnd() * 1.6).toFixed(2) + "s";
      }
    }
  }

  // ---------- audio (Web Audio, synthesised, no samples) ----------
  const A = { ctx: null, master: null, rainGain: null, muted: false, motif: null, hornT: null };
  function noiseBuffer(ctx, brown) {
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    return b;
  }
  function loopNoise(brown, filterType, freq, gain) {
    const src = A.ctx.createBufferSource(); src.buffer = noiseBuffer(A.ctx, brown); src.loop = true;
    const f = A.ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq;
    const g = A.ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(A.master); src.start();
    return g;
  }
  function initAudio() {
    if (A.ctx) return;
    try {
      A.ctx = new (window.AudioContext || window.webkitAudioContext)();
      A.master = A.ctx.createGain(); A.master.gain.value = 0.8; A.master.connect(A.ctx.destination);
      A.hum = loopNoise(true, "lowpass", 140, 0.5);
      A.rainGain = loopNoise(false, "bandpass", 2600, 0);
      scheduleHorn();
    } catch (e) { A.ctx = null; }
  }
  function blip(type, freq, dur, vol, when, slideTo) {
    if (!A.ctx) return;
    const t = when || A.ctx.currentTime;
    const o = A.ctx.createOscillator(), g = A.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(A.master); o.start(t); o.stop(t + dur + 0.02);
  }
  function click(when, vol) {
    if (!A.ctx) return;
    const t = when || A.ctx.currentTime;
    const s = A.ctx.createBufferSource(); s.buffer = noiseBuffer(A.ctx, false);
    const f = A.ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 3000;
    const g = A.ctx.createGain(); g.gain.setValueAtTime(vol || 0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    s.connect(f).connect(g).connect(A.master); s.start(t); s.stop(t + 0.06);
  }
  function indicator(n) { if (!A.ctx) return; const t = A.ctx.currentTime; for (let i = 0; i < n; i++) { click(t + i * 0.42, 0.18); click(t + i * 0.42 + 0.21, 0.08); } }
  function vibrate() { if (!A.ctx) return; const t = A.ctx.currentTime; for (let i = 0; i < 3; i++) blip("square", 150, 0.18, 0.05, t + i * 0.28); }
  function scheduleHorn() {
    clearTimeout(A.hornT);
    A.hornT = setTimeout(() => { if (A.ctx && !stage.classList.contains("still")) { blip("sawtooth", 392, 0.35, 0.03); blip("sawtooth", 466, 0.35, 0.025); } scheduleHorn(); }, 7000 + Math.random() * 9000);
  }
  // One percussion motif per rasa: x = low drum, t = tick, n = tuned note.
  const MOTIF = {
    hasya:     { bpm: 132, p: "x.t.n.t.x.tnn.t.", notes: [880, 988, 1175] },
    shringara: { bpm: 70,  p: "x...n...x..n.n..", notes: [330, 392, 440] },
    karuna:    { bpm: 56,  p: "x.......n.......", notes: [294, 262] },
    raudra:    { bpm: 146, p: "xx.xx.x.xx.xx.xt", notes: [110] },
    vira:      { bpm: 112, p: "x.x.n...x.x.n.nx", notes: [392, 523, 659] },
    bhayanaka: { bpm: 52,  p: "x.x.........t...", notes: [70] },
    bibhatsa:  { bpm: 88,  p: "x..t.n...t..x.n.", notes: [233, 247] },
    adbhuta:   { bpm: 100, p: "x...n.n.n...nnnn", notes: [523, 659, 784, 1046] },
    rasabhasa: { bpm: 120, p: "xt.nx..tnt.x.n.t", notes: [311, 466, 740] }
  };
  function playMotif(rasa) {
    stopMotif();
    const m = MOTIF[rasa]; if (!m || !A.ctx) return;
    const stepDur = 60 / m.bpm / 4; let i = 0, ni = 0;
    let next = A.ctx.currentTime + 0.05;
    A.motif = setInterval(() => {
      while (next < A.ctx.currentTime + 0.2) {
        const c = m.p[i % 16];
        const jitter = rasa === "rasabhasa" ? (Math.random() - 0.5) * stepDur : 0;
        if (c === "x") blip("sine", rasa === "bhayanaka" ? 90 : 140, 0.3, 0.6, next + jitter, 45);
        else if (c === "t") click(next + jitter, 0.2);
        else if (c === "n") { blip("triangle", m.notes[ni % m.notes.length], 0.25, 0.14, next + jitter); ni++; }
        next += stepDur; i++;
      }
    }, 50);
  }
  function stopMotif() { clearInterval(A.motif); A.motif = null; }
  function setRain(on) { if (A.rainGain) A.rainGain.gain.setTargetAtTime(on ? 0.22 : 0, A.ctx.currentTime, 0.4); }
  function setMuted(m) {
    A.muted = m; $("mute").textContent = m ? "sound off" : "sound on";
    if (A.master) A.master.gain.setTargetAtTime(m ? 0 : 0.8, A.ctx.currentTime, 0.05);
  }

  // ---------- screens ----------
  function show(id) { document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("show", s.id === id)); }

  function resetScene() {
    stage.classList.remove("frozen", "glitch", "still");
    passenger.className.baseVal = "";
    grade.style.opacity = 0; scene.style.filter = "";
    $("wash").style.opacity = 0;
    $("rain").classList.add("off"); $("diwali").classList.add("off");
    $("notif").setAttribute("opacity", 0);
    setRain(false);
    if (A.hum) A.hum.gain.setTargetAtTime(0.5, A.ctx.currentTime, 0.3);
  }

  function applyVibhava(v) {
    $("rain").classList.toggle("off", v.id !== "rain");
    $("diwali").classList.toggle("off", v.id !== "diwali");
    setRain(v.id === "rain");
    const n = { offer: "Offer letter.pdf", likes: "Your post: 312 likes", pass: "Boarding pass · 6E 2134" }[v.id];
    if (n) { $("notifText").textContent = n; $("notif").setAttribute("opacity", 1); } else $("notif").setAttribute("opacity", 0);
  }
  function applyAnubhava(a) {
    passenger.className.baseVal = a.id;
    stage.classList.toggle("frozen", a.id === "freeze");
  }

  function startRound() {
    stopMotif(); resetScene(); picks = []; step = 0; busy = false;
    vibrate(); indicator(4);
    renderStep();
  }

  function renderStep() {
    const s = STEPS[step];
    $("stepNo").textContent = s.no; $("stepTitle").textContent = s.title; $("stepHint").textContent = s.hint;
    const box = $("choices"); box.innerHTML = "";
    s.list.forEach((opt) => {
      const b = document.createElement("button");
      b.className = "choice"; b.textContent = opt.label; b.dataset.id = opt.id;
      b.addEventListener("click", () => choose(opt, b));
      box.appendChild(b);
    });
    show("step");
    armIdle();
  }

  function armIdle() { clearTimeout(idleTimer); idleTimer = setTimeout(shanta, IDLE_MS); }
  function disarmIdle() { clearTimeout(idleTimer); }

  function choose(opt, btn) {
    if (busy) return; busy = true;
    disarmIdle();
    btn.classList.add("hit"); click(null, 0.3);
    picks.push(opt);
    if (step === 0) applyVibhava(opt);
    if (step === 1) applyAnubhava(opt);
    setTimeout(() => {
      busy = false;
      if (step < 2) { step++; renderStep(); } else guess();
    }, 380);
  }

  function formula(p, rasaName) {
    const ids = p.map((o) => o.id);
    return ids.join(" + ") + (rasaName ? " = " + rasaName.toUpperCase() : " = ?");
  }

  function guess() {
    $("guessFormula").textContent = formula(picks);
    show("guess");
    setTimeout(() => {
      const r = D.resolve(picks[0], picks[1], picks[2]).rasa;
      reveal(r, picks);
    }, DEMO ? 1100 : 1500);
  }

  function shanta() {
    if (!$("step").classList.contains("show")) return;
    stopMotif();
    stage.classList.add("frozen", "still");
    passenger.className.baseVal = "";
    setRain(true);
    if (A.hum) A.hum.gain.setTargetAtTime(0.15, A.ctx.currentTime, 1.2);
    reveal("shanta", []);
  }

  function reveal(rasa, p) {
    const R = D.RASA[rasa], G = GRADE[rasa];
    stage.classList.toggle("glitch", rasa === "rasabhasa");
    grade.style.backgroundColor = R.colour; grade.style.opacity = G.o;
    scene.style.filter = G.f;
    const wash = $("wash");
    wash.classList.toggle("mul", rasa === "bhayanaka");
    wash.style.backgroundColor = rasa === "bhayanaka" ? "#3a3a3a" : R.colour;
    wash.style.opacity = rasa === "hasya" ? 0.5 : rasa === "bhayanaka" ? 0.9 : rasa === "rasabhasa" ? 0.2 : 0.34;
    $("revFormula").textContent = rasa === "shanta" ? "no input for ten seconds = SHANTA" : formula(p, R.name);
    $("revName").textContent = R.name;
    $("revGloss").textContent = R.gloss + " · colour: " + R.bharata;
    const lead = p[0] ? p[0].line + " " : "";
    $("revStory").textContent = lead + R.story;
    $("revTheory").textContent =
      rasa === "shanta" ? "Abhinavagupta's ninth rasa: the mind at rest. You refused all three inputs, and that refusal was the reading."
      : rasa === "rasabhasa" ? "Rasabhasa: when the cause, the bodily sign and the passing feeling don't cohere, the result is a semblance of rasa."
      : "vibhava + anubhava + vyabhichari = rasa · Bharata, Natyashastra 6";
    const code = rasa === "shanta" ? "SHANTA···" : [R.name.toUpperCase()].concat(p.map((o) => o.id)).join("·");
    $("revCode").textContent = code;
    if (!found[rasa]) { found[rasa] = code; saveFound(found); }
    $("count").textContent = "(" + Object.keys(found).length + "/10)";
    if (A.hum && rasa !== "shanta") A.hum.gain.setTargetAtTime(0.5, A.ctx.currentTime, 0.5);
    playMotif(rasa);
    show("reveal");
  }

  function renderGrid() {
    stopMotif();
    const cells = $("cells"); cells.innerHTML = "";
    D.ORDER.forEach((k) => {
      const R = D.RASA[k], c = document.createElement("div");
      c.className = "cell";
      if (found[k]) {
        c.classList.add("found");
        if (["shringara", "bhayanaka", "bibhatsa", "raudra", "rasabhasa"].includes(k)) c.classList.add("dark");
        c.style.background = R.colour; c.textContent = R.name; c.title = found[k];
      } else c.textContent = "?";
      cells.appendChild(c);
    });
    const n = Object.keys(found).length;
    $("gridCount").textContent = n + " of 10 found." + (n < 10 && !found.shanta ? " One of them needs you to do nothing." : "");
    show("grid");
  }

  function copyCode() {
    const t = $("revCode").textContent, done = () => { $("copy").textContent = "copied"; setTimeout(() => ($("copy").textContent = "copy"), 1400); };
    try { navigator.clipboard.writeText(t).then(done, fallback); } catch (e) { fallback(); }
    function fallback() { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) {} ta.remove(); }
  }

  // ---------- visible taps ----------
  function tapAt(x, y) {
    const r = stage.getBoundingClientRect(), d = document.createElement("div");
    d.className = "tap"; d.style.left = (x - r.left) + "px"; d.style.top = (y - r.top) + "px";
    $("taps").appendChild(d); setTimeout(() => d.remove(), 600);
  }
  stage.addEventListener("pointerdown", (e) => { tapAt(e.clientX, e.clientY); if ($("step").classList.contains("show")) armIdle(); });

  // ---------- wiring ----------
  $("start").addEventListener("click", () => { initAudio(); if (A.ctx && A.ctx.state === "suspended") A.ctx.resume(); startRound(); });
  $("again").addEventListener("click", startRound);
  $("gridBack").addEventListener("click", startRound);
  $("toGrid").addEventListener("click", renderGrid);
  $("copy").addEventListener("click", copyCode);
  $("reset").addEventListener("click", () => { found = {}; saveFound(found); renderGrid(); });
  $("mute").addEventListener("click", (e) => { e.stopPropagation(); initAudio(); setMuted(!A.muted); });

  buildScene();

  // ---------- demo autopilot for the reel: ?demo=1 ----------
  // Order: open split, hasya, vira, bhayanaka, karuna, rasabhasa, shanta, grid.
  if (DEMO) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    async function press(el) {
      const b = el.getBoundingClientRect(); tapAt(b.left + b.width * 0.7, b.top + b.height / 2);
      await wait(260); el.click();
    }
    async function pick(id) { await wait(520); const b = [...document.querySelectorAll(".choice")].find((x) => x.dataset.id === id); await press(b); }
    const ROUNDS = [["likes", "laugh", "harsha"], ["offer", "fist", "harsha"], ["rain", "freeze", "shanka"], ["rain", "tears", "smriti"], ["likes", "tears", "shanka"]];
    window.runDemo = async function () {
      found = {};
      $("split").classList.remove("off"); await wait(1800); $("split").classList.add("off"); await wait(300);
      await press($("start"));
      for (let i = 0; i < ROUNDS.length; i++) {
        for (const id of ROUNDS[i]) await pick(id);
        await wait(1100 + 3600);
        if (i < ROUNDS.length - 1) await press($("again"));
      }
      await press($("again"));
      await wait(IDLE_MS + 3800);
      await press($("toGrid"));
    };
    if (params.get("demo") === "auto") window.runDemo();
  }
})();
