// Thin MCP wrapper over the REAL Telegram Bot API. Needs env var TELEGRAM_BOT_TOKEN (from @BotFather).
// The token never leaves this server: voice files are served through /voice/<file_id>, not a token URL.

const TG = "https://api.telegram.org";
const GNANI = "https://your-deployment.vercel.app";
const SELF = "https://your-deployment.vercel.app";
const token = () => process.env.TELEGRAM_BOT_TOKEN || "";

async function tg(method, params) {
  const r = await fetch(`${TG}/bot${token()}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params || {}) });
  return r.json();
}
const noToken = () => ({ ok: false, error: "TELEGRAM_BOT_TOKEN not set" });

async function getUpdates({ offset, limit = 10 }) {
  if (!token()) return noToken();
  const r = await tg("getUpdates", { offset, limit, timeout: 0 });
  if (!r.ok) return { ok: false, error: r.description };
  return {
    ok: true,
    messages: r.result.map((u) => {
      const m = u.message || u.edited_message || {};
      return {
        update_id: u.update_id, message_id: m.message_id, chat_id: m.chat && m.chat.id,
        from: m.from && m.from.first_name, date: m.date && new Date(m.date * 1000).toISOString(),
        text: m.text, voice: m.voice ? { file_id: m.voice.file_id, duration_seconds: m.voice.duration } : undefined,
      };
    }),
  };
}

async function sendMessage({ chat_id, text }) {
  if (!token()) return noToken();
  if (!chat_id || !text) return { ok: false, error: "chat_id and text required" };
  const r = await tg("sendMessage", { chat_id, text });
  return r.ok ? { ok: true, message_id: r.result.message_id, chat_id: r.result.chat.id } : { ok: false, error: r.description };
}

async function getVoiceUrl({ file_id }) {
  if (!token()) return noToken();
  const r = await tg("getFile", { file_id });
  if (!r.ok) return { ok: false, error: r.description };
  return { ok: true, audio_url: `${SELF}/voice/${encodeURIComponent(file_id)}` };
}

async function speakReply({ chat_id, text, language = "hi-IN", voice = "Nalini" }) {
  if (!token()) return noToken();
  if (!chat_id || !text) return { ok: false, error: "chat_id and text required" };
  const g = await fetch(GNANI + "/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "sankalp_gnani_speak", arguments: { text, voice, language } } }) });
  const gj = await g.json();
  const speech = JSON.parse(gj.result.content[0].text);
  if (!speech.success) return { ok: false, error: "gnani_tts_failed", detail: speech.error || speech.raw };
  const form = new FormData();
  form.append("chat_id", String(chat_id));
  form.append("title", "Sankalp");
  form.append("audio", new Blob([Buffer.from(speech.audio_base64, "base64")], { type: "audio/wav" }), "sankalp.wav");
  const r = await fetch(`${TG}/bot${token()}/sendAudio`, { method: "POST", body: form });
  const j = await r.json();
  return j.ok ? { ok: true, message_id: j.result.message_id, spoken_with: "gnani_timbre_v2.5", bytes: speech.bytes } : { ok: false, error: j.description };
}

const TOOLS = [
  ["sankalp_telegram_get_updates", "Real Telegram: read the latest messages sent to the bot (text and voice notes, with chat_id)", { offset: "number", limit: "number" }, getUpdates],
  ["sankalp_telegram_send_message", "Real Telegram: send a text message to a chat_id", { chat_id: "number", text: "string" }, sendMessage],
  ["sankalp_telegram_get_voice_url", "Real Telegram: get a public audio URL for a voice note's file_id, to pass to the Gnani transcribe tool", { file_id: "string" }, getVoiceUrl],
  ["sankalp_telegram_speak_reply", "Real Telegram plus real Gnani TTS: speak the text in a Gnani voice and send it to the chat as audio", { chat_id: "number", text: "string", language: "string", voice: "string" }, speakReply],
];
const toolList = TOOLS.map(([name, description, props]) => ({ name, description, inputSchema: { type: "object", properties: Object.fromEntries(Object.entries(props).map(([k, t]) => [k, { type: t }])) } }));
const byName = Object.fromEntries(TOOLS.map((t) => [t[0], t[3]]));

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();
  const path = new URL(req.url, "http://x").pathname.replace(/\/+$/, "") || "/";
  const body = typeof req.body === "string" ? safe(req.body) : req.body || {};

  if (req.method === "GET" && path.startsWith("/voice/")) {
    try {
      const fid = decodeURIComponent(path.slice(7));
      const f = await tg("getFile", { file_id: fid });
      if (!f.ok) return res.status(404).json({ error: "file_not_found" });
      const a = await fetch(`${TG}/file/bot${token()}/${f.result.file_path}`);
      res.setHeader("content-type", "audio/ogg");
      return res.status(200).send(Buffer.from(await a.arrayBuffer()));
    } catch (e) { return res.status(500).json({ error: String(e) }); }
  }
  if (req.method === "GET" && (path === "/tools" || path === "/mcp/tools")) return res.status(200).json({ tools: toolList });
  if (req.method === "GET") return res.status(200).json({ name: "sankalp-telegram", token_set: !!token(), tools: toolList.map((t) => t.name) });

  if (req.method === "POST") {
    const { id, method, params = {} } = body;
    const ok = (result) => res.status(200).json({ jsonrpc: "2.0", id, result });
    if (method === "initialize") return ok({ protocolVersion: params.protocolVersion || "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "sankalp-telegram", version: "1.0.0" } });
    if (method && method.startsWith("notifications/")) return res.status(202).end();
    if (method === "tools/list") return ok({ tools: toolList });
    if (method === "tools/call") {
      const fn = byName[params.name];
      if (!fn) return res.status(200).json({ jsonrpc: "2.0", id, error: { code: -32602, message: "Unknown tool " + params.name } });
      let out;
      try { out = await fn(params.arguments || {}); } catch (e) { out = { ok: false, error: String(e) }; }
      return ok({ content: [{ type: "text", text: JSON.stringify(out) }] });
    }
    return res.status(200).json({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } });
  }
  return res.status(404).json({ error: "not_found" });
};
function safe(s) { try { return JSON.parse(s); } catch { return {}; } }
