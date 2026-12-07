// Sankalp mock rails: Delhivery (mock), Pine Labs gaps, Gnani gap, plus an MCP endpoint.
// Failure injection: ?scenario=no_rider|low_balance|timeout|malformed|bad_pincode|rider_cancelled
// or header x-mock-scenario. State is in-memory (resets on cold start), fine for a demo.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = { blocks: {}, consents: {}, waybills: {} };
const wb = () => "SNK" + Math.floor(1e9 + Math.random() * 9e9);

// ---- Delhivery, paths and field names follow the public Delhivery docs ----
const delhivery = {
  async pincode({ filter_codes }, sc) {
    if (sc === "bad_pincode" || filter_codes === "000000") return { delivery_codes: [] };
    return { delivery_codes: [{ postal_code: { pin: filter_codes, district: "Kolkata", pre_paid: "Y", cash: "Y", pickup: "Y", repl: "N", is_oda: "N", state_code: "WB" } }] };
  },
  async create({ shipments = [{}], pickup_location = {} }, sc) {
    if (sc === "no_rider") return { success: false, packages: [], rmk: "No pickup agent available for this pincode", error: "NO_RIDER" };
    if (sc === "low_balance") return { success: false, rmk: "Insufficient wallet balance", error: "LOW_BALANCE" };
    const w = wb();
    state.waybills[w] = { status: "Manifested", at: Date.now() };
    return { success: true, upload_wbn: "UPL" + w, packages: [{ waybill: w, status: "Success", refnum: shipments[0].order || "", client: pickup_location.name || "SANKALP" }] };
  },
  async track({ waybill }, sc) {
    if (sc === "rider_cancelled") return { ShipmentData: [{ Shipment: { AWB: waybill, Status: { Status: "Cancelled", StatusType: "UD", Instructions: "Pickup agent cancelled" } } }] };
    const s = state.waybills[waybill] || { status: "In Transit" };
    return { ShipmentData: [{ Shipment: { AWB: waybill, Status: { Status: s.status, StatusType: "UD", StatusDateTime: new Date().toISOString(), Instructions: "" } } }] };
  },
  async pickup({ pickup_date, pickup_time, expected_package_count = 1 }, sc) {
    if (sc === "no_rider") return { success: false, error: "No rider available in slot" };
    return { pickup_id: Math.floor(Math.random() * 1e8), incoming_center_name: "KOL_Hub", pickup_date, pickup_time, expected_package_count };
  },
  async charges({ o_pin, d_pin, cgm = 500, md = "E" }, sc) {
    if (sc === "low_balance") return { error: "wallet_balance_low" };
    return [{ total_amount: 71.4, gross_amount: 60.5, tax_data: { IGST: 10.9 }, zone: "B", charged_weight: cgm, o_pin, d_pin, md }];
  },
};

// ---- Delhivery Maps, names follow the real Maps MCP (geocode-address, verify-address, route, reverse-geocode) ----
const maps = {
  async geocode({ address }, sc) {
    if (/nowhere/i.test(address || "")) sc = "bad_address";
    if (sc === "bad_address" || !address) return { status: "FAILED", error: "ADDRESS_UNRESOLVABLE", confidence: 0.12 };
    return { status: "OK", lat: 22.5726, lng: 88.3639, confidence: 0.93, address };
  },
  async verify({ address, months = 6 }, sc) {
    if (sc === "bad_address") return { verified: false, reason: "no confirmed delivery in window" };
    return { verified: true, months, last_confirmed_delivery: "2026-08-14", address };
  },
  async route({ geo_coords = [] }, sc) {
    if (sc === "timeout") { await sleep(8000); return { status: "TIMEOUT" }; }
    if (sc === "malformed") return "{distance:";
    return { status: "OK", distance_m: 3400, duration_s: 780, waypoints: geo_coords.length };
  },
  async reverse({ lat, lng }) { return { status: "OK", lat, lng, address: "Salt Lake Sector V, Kolkata 700091" }; },
};

// ---- Missing capabilities (these do not exist at the partners today) ----
const block = (id) => state.blocks[id] || (state.blocks[id] = { id, amount_paise: 50000, term_days: 7, revocable_by_payer: false, held: 50000, at_risk: 0, settled: false, recovered: true });

const gaps = {
  // Pine Labs: block funds with no early revoke by the payer until term end
  async term_lock({ mandate_id, amount_paise, term_days, payer_vpa }, sc) {
    if (sc === "low_balance" || /lowbal/i.test(payer_vpa || "")) return { status: "FAILED", code: "INSUFFICIENT_FUNDS" };
    if (amount_paise > 1000000) return { status: "FAILED", code: "EXCEEDS_NPCI_CAP" };
    const id = mandate_id || "TL" + Date.now();
    state.blocks[id] = { id, amount_paise, term_days, payer_vpa, revocable_by_payer: false, held: amount_paise, at_risk: 0, settled: false };
    return { status: "LOCKED", ...state.blocks[id], expires_in_days: term_days };
  },
  async term_lock_move({ mandate_id, to, amount_paise }) {
    const b = block(mandate_id);
    if (b.settled) return { status: "FAILED", code: "ALREADY_SETTLED" };
    if (to === "at_risk") { b.held -= amount_paise; b.at_risk += amount_paise; }
    else if (to === "held") { b.at_risk -= amount_paise; b.held += amount_paise; }
    return { status: "OK", held: b.held, at_risk: b.at_risk };
  },
  async term_lock_settle({ mandate_id }) {
    const b = block(mandate_id);
    if (b.settled) return { status: "FAILED", code: "ALREADY_SETTLED" };
    b.settled = true;
    return { status: "SETTLED", debit_paise: b.at_risk, released_paise: b.held, single_debit: true };
  },
  // Gnani: call a number that never signed up, capture spoken consent first
  async witness_consent({ phone, witness_name, language = "hi" }, sc) {
    const tail = String(phone || "").replace(/\D/g, "").slice(-4);
    sc = sc || { "0001": "declined", "0002": "no_answer", "0003": "timeout", "0004": "malformed" }[tail];
    if (sc === "timeout") { await sleep(8000); return { status: "TIMEOUT" }; }
    if (sc === "malformed") return "<<garbled>>";
    if (sc === "no_answer") return { status: "NO_ANSWER", consent: null };
    if (sc === "declined") return { status: "COMPLETED", consent: false, transcript: "Nahi, mujhe isme nahi padna." };
    const id = "WC" + Date.now();
    state.consents[phone] = { id, consent: true, witness_name, at: new Date().toISOString() };
    return { status: "COMPLETED", consent: true, consent_id: id, language, transcript: "Haan, theek hai, main witness ban sakta hoon.", recorded: true };
  },
  // Delhivery: was a person physically at a place for N minutes (dwell)
  async presence_dwell({ lat, lng, radius_m = 150, min_minutes = 30 }, sc) {
    if (lat === undefined || lat === null || lng === undefined || lng === null) return { status: "ERROR", error: "MISSING_LOCATION", verified: null };
    if (lng === 0 || lng === "0") sc = "no_signal";
    else if (radius_m <= 50) sc = "short_visit";
    if (sc === "timeout") { await sleep(8000); return { status: "TIMEOUT" }; }
    if (sc === "no_signal") return { status: "NO_SIGNAL", verified: null };
    const dwell = sc === "short_visit" ? 12 : 41;
    return { status: "OK", verified: dwell >= min_minutes, dwell_minutes: dwell, radius_m, lat, lng, source: "rider_location_pings" };
  },
};

// ---- Real Gnani STT/TTS, forwarded to the Gnani wrapper project (real calls, nothing mocked) ----
const GNANI = "https://your-deployment.vercel.app";
async function gnaniCall(name, args) {
  try {
    const r = await fetch(GNANI + "/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } }) });
    const j = await r.json();
    return JSON.parse(j.result.content[0].text);
  } catch (e) { return { success: false, error: "gnani_proxy_failed" }; }
}

// ---- Real Telegram Bot API (needs env var TELEGRAM_BOT_TOKEN on this project) ----
const TG = "https://api.telegram.org";
const SELF = "https://your-deployment.vercel.app";
const tgToken = () => process.env.TELEGRAM_BOT_TOKEN || "";
async function tg(method, params) {
  const r = await fetch(TG + "/bot" + tgToken() + "/" + method, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params || {}) });
  return r.json();
}
const noTok = () => ({ ok: false, error: "TELEGRAM_BOT_TOKEN not set" });
async function tgGetUpdates({ offset, limit = 10 }) {
  if (!tgToken()) return noTok();
  const r = await tg("getUpdates", { offset: (Number(offset) > 0) ? Number(offset) : -Math.max(1, Math.min(Number(limit) || 10, 20)), limit: Math.max(1, Math.min(Number(limit) || 10, 20)), timeout: 0 });
  if (!r.ok) return { ok: false, error: r.description };
  return { ok: true, order: "newest first", messages: r.result.slice().reverse().map((u) => { const m = u.message || u.edited_message || {}; return { update_id: u.update_id, message_id: m.message_id, chat_id: m.chat && m.chat.id, from: m.from && m.from.first_name, date: m.date && new Date(m.date * 1000).toISOString(), text: m.text, voice: m.voice ? { file_id: m.voice.file_id, duration_seconds: m.voice.duration } : undefined }; }) };
}
async function tgSendMessage({ chat_id, text }) {
  if (!tgToken()) return noTok();
  if (!chat_id || !text) return { ok: false, error: "chat_id and text required" };
  const r = await tg("sendMessage", { chat_id, text });
  return r.ok ? { ok: true, message_id: r.result.message_id, chat_id: r.result.chat.id } : { ok: false, error: r.description };
}
async function tgGetVoiceUrl({ file_id }) {
  if (!tgToken()) return noTok();
  const r = await tg("getFile", { file_id });
  if (!r.ok) return { ok: false, error: r.description };
  return { ok: true, audio_url: SELF + "/voice/" + encodeURIComponent(file_id) };
}
async function tgSpeakReply({ chat_id, text, language = "hi-IN", voice = "Nalini" }) {
  if (!tgToken()) return noTok();
  if (!chat_id || !text) return { ok: false, error: "chat_id and text required" };
  const speech = await gnaniCall("sankalp_gnani_speak", { text, voice, language });
  if (!speech.success) return { ok: false, error: "gnani_tts_failed", detail: speech.error || speech.raw };
  const form = new FormData();
  form.append("chat_id", String(chat_id));
  form.append("title", "Sankalp");
  form.append("audio", new Blob([Buffer.from(speech.audio_base64, "base64")], { type: "audio/wav" }), "sankalp.wav");
  const r = await fetch(TG + "/bot" + tgToken() + "/sendAudio", { method: "POST", body: form });
  const j = await r.json();
  return j.ok ? { ok: true, message_id: j.result.message_id, spoken_with: "gnani_timbre_v2.5", bytes: speech.bytes } : { ok: false, error: j.description };
}

const TOOLS = [
  ["sankalp_telegram_get_updates", "Real Telegram: read the latest messages sent to the bot, newest first (text and voice notes, with chat_id)", { offset: "number", limit: "number" }, (a) => tgGetUpdates(a)],
  ["sankalp_telegram_send_message", "Real Telegram: send a text message to a chat_id", { chat_id: "number", text: "string" }, (a) => tgSendMessage(a)],
  ["sankalp_telegram_get_voice_url", "Real Telegram: get a public audio URL for a voice note file_id, to pass to the Gnani transcribe tool", { file_id: "string" }, (a) => tgGetVoiceUrl(a)],
  ["sankalp_telegram_speak_reply", "Real Telegram plus real Gnani TTS: speak the text in a Gnani voice and send it to the chat as audio.", { chat_id: "number", text: "string", language: "string", voice: "string" }, (a) => tgSpeakReply(a)],
  ["sankalp_gnani_transcribe", "Real Gnani STT (Prisma v2.5): transcribe an audio clip from a public URL", { audio_url: "string", language_code: "string", format: "string" }, (a) => gnaniCall("sankalp_gnani_transcribe", a)],
  ["sankalp_gnani_speak", "Real Gnani TTS (Timbre v2.5): turn text into spoken audio (base64 WAV)", { text: "string", voice: "string", language: "string", speed: "number" }, (a) => gnaniCall("sankalp_gnani_speak", a)],
  ["sankalp_delhivery_check_pincode", "Delhivery pincode serviceability", { filter_codes: "string" }, (a, s) => delhivery.pincode(a, s)],
  ["sankalp_delhivery_create_waybill", "Delhivery create order / waybill", { shipments: "array", pickup_location: "object" }, (a, s) => delhivery.create(a, s)],
  ["sankalp_delhivery_track_package", "Delhivery track by waybill", { waybill: "string" }, (a, s) => delhivery.track(a, s)],
  ["sankalp_delhivery_pickup_request", "Delhivery pickup request", { pickup_date: "string", pickup_time: "string", expected_package_count: "number" }, (a, s) => delhivery.pickup(a, s)],
  ["sankalp_delhivery_shipping_cost", "Delhivery shipping charges", { o_pin: "string", d_pin: "string", cgm: "number" }, (a, s) => delhivery.charges(a, s)],
  ["sankalp_delhivery_geocode_address", "Delhivery Maps geocode-address", { address: "string" }, (a, s) => maps.geocode(a, s)],
  ["sankalp_delhivery_verify_address", "Delhivery Maps verify-address", { address: "string", months: "number" }, (a, s) => maps.verify(a, s)],
  ["sankalp_delhivery_route", "Delhivery Maps route", { geo_coords: "array" }, (a, s) => maps.route(a, s)],
  ["sankalp_delhivery_reverse_geocode", "Delhivery Maps reverse-geocode", { lat: "number", lng: "number" }, (a, s) => maps.reverse(a, s)],
  ["sankalp_pinelabs_term_lock", "GAP: block funds, payer cannot revoke until term end", { mandate_id: "string", amount_paise: "number", term_days: "number", payer_vpa: "string" }, (a, s) => gaps.term_lock(a, s)],
  ["sankalp_pinelabs_term_lock_move", "GAP: move held money to at_risk or back to held", { mandate_id: "string", to: "string", amount_paise: "number" }, (a, s) => gaps.term_lock_move(a, s)],
  ["sankalp_pinelabs_term_lock_settle", "GAP: single settlement debit at term end", { mandate_id: "string" }, (a, s) => gaps.term_lock_settle(a, s)],
  ["sankalp_gnani_witness_consent", "GAP: call a non-whitelisted witness and capture spoken consent", { phone: "string", witness_name: "string", language: "string" }, (a, s) => gaps.witness_consent(a, s)],
  ["sankalp_delhivery_presence_dwell", "GAP: verify a person dwelled at a location for N minutes", { lat: "number", lng: "number", radius_m: "number", min_minutes: "number" }, (a, s) => gaps.presence_dwell(a, s)],
];
const schema = (props) => ({ type: "object", properties: Object.fromEntries(Object.entries(props).map(([k, t]) => [k, { type: t }])) });
const toolList = TOOLS.map(([name, description, props]) => ({ name, description, inputSchema: schema(props) }));
const byName = Object.fromEntries(TOOLS.map((t) => [t[0], t[3]]));

// ---- REST routes using Delhivery's own paths ----
const routes = [
  ["GET", "/c/api/pin-codes/json/", (q) => delhivery.pincode(q, q.scenario)],
  ["POST", "/api/cmu/create.json", (q, b) => delhivery.create(b, q.scenario)],
  ["GET", "/api/v1/packages/json/", (q) => delhivery.track(q, q.scenario)],
  ["POST", "/fm/request/new/", (q, b) => delhivery.pickup(b, q.scenario)],
  ["GET", "/api/kinko/v1/invoice/charges/.json", (q) => delhivery.charges(q, q.scenario)],
  ["POST", "/geocode-address", (q, b) => maps.geocode(b, q.scenario)],
  ["POST", "/verify-address", (q, b) => maps.verify(b, q.scenario)],
  ["POST", "/route", (q, b) => maps.route(b, q.scenario)],
  ["POST", "/reverse-geocode", (q, b) => maps.reverse(b)],
  ["POST", "/v1/reserve-pay/term-lock", (q, b) => gaps.term_lock(b, q.scenario)],
  ["POST", "/v1/calls/witness-consent", (q, b) => gaps.witness_consent(b, q.scenario)],
  ["POST", "/v1/presence/dwell", (q, b) => gaps.presence_dwell(b, q.scenario)],
];

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();

  const url = new URL(req.url, "http://x");
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const q = Object.fromEntries(url.searchParams);
  const sc = q.scenario || req.headers["x-mock-scenario"];
  if (sc) q.scenario = sc;
  const body = typeof req.body === "string" ? safe(req.body) : req.body || {};

  if (req.method === "GET" && path.startsWith("/voice/")) {
    try {
      const fid = decodeURIComponent(path.slice(7));
      const f = await tg("getFile", { file_id: fid });
      if (!f.ok) return res.status(404).json({ error: "file_not_found" });
      const a = await fetch(TG + "/file/bot" + tgToken() + "/" + f.result.file_path);
      res.setHeader("content-type", "audio/ogg");
      return res.status(200).send(Buffer.from(await a.arrayBuffer()));
    } catch (e) { return res.status(500).json({ error: String(e) }); }
  }
  if (req.method === "GET" && (path === "/tools" || path === "/mcp/tools")) return res.status(200).json({ tools: toolList });
  if (req.method === "GET" && (path === "/" || path === "/mcp")) return res.status(200).json({ name: "sankalp-mock-rails", tools: toolList.map((t) => t.name) });

  if (req.method === "POST" && (path === "/mcp" || path === "/")) {
    const { id, method, params = {} } = body;
    const ok = (result) => res.status(200).json({ jsonrpc: "2.0", id, result });
    if (method === "initialize") return ok({ protocolVersion: params.protocolVersion || "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "sankalp-mock-rails", version: "1.0.0" } });
    if (method && method.startsWith("notifications/")) return res.status(202).end();
    if (method === "tools/list") return ok({ tools: toolList });
    if (method === "tools/call") {
      const fn = byName[params.name];
      if (!fn) return res.status(200).json({ jsonrpc: "2.0", id, error: { code: -32602, message: "Unknown tool " + params.name } });
      const args = params.arguments || {};
      const out = await fn(args, args.scenario || sc);
      return ok({ content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out) }] });
    }
    return res.status(200).json({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } });
  }

  const hit = routes.find(([m, p]) => m === req.method && (p.replace(/\/+$/, "") || "/") === path);
  if (hit) {
    const out = await hit[2](q, body);
    if (typeof out === "string") return res.status(200).send(out); // malformed on purpose
    const code = out && out.error === "NO_RIDER" ? 422 : out && out.error === "LOW_BALANCE" ? 402 : 200;
    return res.status(code).json(out);
  }
  return res.status(404).json({ error: "not_found", path });
};
function safe(s) { try { return JSON.parse(s); } catch { return {}; } }
