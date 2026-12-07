// Thin MCP wrapper over the REAL Gnani speech APIs (api.vachana.ai). No mocking here.
// Needs env var GNANI_API_KEY (Gnani dashboard key, sent as X-API-Key-ID).

const BASE = "https://api.vachana.ai";
const key = () => process.env.GNANI_API_KEY || "";

async function stt({ audio_url, language_code = "hi-IN" }) {
  // the agent often passes the audio container (ogg, mp3) as "format"; Gnani wants the output mode, so it is fixed here
  const format = "transcribe";
  if (/^[a-z]{2}$/i.test(language_code)) language_code = language_code.toLowerCase() + "-IN";
  if (!key()) return { success: false, error: "GNANI_API_KEY not set" };
  if (!audio_url) return { success: false, error: "audio_url required" };
  const a = await fetch(audio_url);
  if (!a.ok) return { success: false, error: "could not fetch audio", status: a.status };
  const buf = Buffer.from(await a.arrayBuffer());
  const head = buf.slice(0, 4).toString("latin1");
  let ext = "wav", type = "audio/wav";
  if (head === "OggS") { ext = "ogg"; type = "audio/ogg"; }
  else if (head === "fLaC") { ext = "flac"; type = "audio/flac"; }
  else if (head.startsWith("ID3") || buf[0] === 0xff) { ext = "mp3"; type = "audio/mpeg"; }
  const form = new FormData();
  form.append("audio_file", new Blob([buf], { type }), "audio." + ext);
  form.append("language_code", language_code);
  form.append("format", format);
  const r = await fetch(BASE + "/stt/v3", { method: "POST", headers: { "X-API-Key-ID": key() }, body: form });
  const text = await r.text();
  try { return { http: r.status, ...JSON.parse(text) }; } catch { return { http: r.status, raw: text.slice(0, 500) }; }
}

// Female and male default to Timbre catalog voices; a catalog name passes through.
const VOICES = { female: "Nalini", male: "Deepak" };

async function tts({ text, voice = "female", language = "auto", speed = 1.0 }) {
  // The language follows the text: Devanagari script gives Hindi, Latin script gives Indian English.
  language = /[\u0900-\u097F]/.test(text || "") ? "hi-IN" : "en-IN";
  voice = VOICES[String(voice).toLowerCase()] || voice;
  if (!key()) return { success: false, error: "GNANI_API_KEY not set" };
  if (!text) return { success: false, error: "text required" };
  const r = await fetch(BASE + "/api/v1/tts/inference", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-Key-ID": key() },
    body: JSON.stringify({ text, voice, model: "timbre-v2.5", language, speed, audio_config: { sample_rate: 16000, num_channels: 1, sample_width: 2, encoding: "linear_pcm", container: "wav" } }),
  });
  if (!r.ok) return { success: false, http: r.status, raw: (await r.text()).slice(0, 500) };
  const buf = Buffer.from(await r.arrayBuffer());
  return { success: true, voice, language, http: r.status, content_type: r.headers.get("content-type"), bytes: buf.length, audio_base64: buf.toString("base64") };
}

const TOOLS = [
  ["sankalp_gnani_transcribe", "Real Gnani STT (Prisma v2.5): transcribe an audio clip from a public URL, up to 60 s", { audio_url: "string", language_code: "string" }, stt],
  ["sankalp_gnani_speak", "Real Gnani TTS (Timbre v2.5): turn text into spoken audio (base64 WAV)", { text: "string", voice: "string", language: "string", speed: "number" }, tts],
];
const toolList = TOOLS.map(([name, description, props]) => ({
  name, description,
  inputSchema: { type: "object", properties: Object.fromEntries(Object.entries(props).map(([k, t]) => [k, { type: t }])) },
}));
const byName = Object.fromEntries(TOOLS.map((t) => [t[0], t[3]]));

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();
  const path = new URL(req.url, "http://x").pathname.replace(/\/+$/, "") || "/";
  const body = typeof req.body === "string" ? safe(req.body) : req.body || {};

  if (req.method === "GET" && (path === "/tools" || path === "/mcp/tools")) return res.status(200).json({ tools: toolList });
  if (req.method === "GET") return res.status(200).json({ name: "sankalp-gnani-voice", key_set: !!key(), tools: toolList.map((t) => t.name) });

  if (req.method === "POST") {
    const { id, method, params = {} } = body;
    const ok = (result) => res.status(200).json({ jsonrpc: "2.0", id, result });
    if (method === "initialize") return ok({ protocolVersion: params.protocolVersion || "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "sankalp-gnani-voice", version: "1.0.0" } });
    if (method && method.startsWith("notifications/")) return res.status(202).end();
    if (method === "tools/list") return ok({ tools: toolList });
    if (method === "tools/call") {
      const fn = byName[params.name];
      if (!fn) return res.status(200).json({ jsonrpc: "2.0", id, error: { code: -32602, message: "Unknown tool " + params.name } });
      let out;
      try { out = await fn(params.arguments || {}); } catch (e) { out = { success: false, error: String(e) }; }
      return ok({ content: [{ type: "text", text: JSON.stringify(out) }] });
    }
    return res.status(200).json({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } });
  }
  return res.status(404).json({ error: "not_found" });
};
function safe(s) { try { return JSON.parse(s); } catch { return {}; } }
