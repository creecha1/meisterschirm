// Kostenlose bzw. lokale KI-Anbieter mit OpenAI-kompatibler Schnittstelle (Chat Completions):
// OpenRouter (:free-Modelle), Groq (Gratisstufe), Ollama (eigener PC) oder ein eigener Server.
import { state } from "./store.js";

export const PRESETS = {
  openrouter: {
    name: "OpenRouter – kostenlose Modelle",
    baseUrl: "https://openrouter.ai/api/v1",
    needsKey: true,
    keyUrl: "https://openrouter.ai/keys",
    model: "",
    hint: "Kostenlos sind die Modelle mit „:free“ im Namen (etwa 50 Anfragen pro Tag, nach einmaligem Aufladen von 10 $ etwa 1.000). Manche Gratis-Anbieter dahinter speichern oder nutzen die Eingaben – keine vertraulichen Texte schicken.",
  },
  groq: {
    name: "Groq – kostenlos und sehr schnell",
    baseUrl: "https://api.groq.com/openai/v1",
    needsKey: true,
    keyUrl: "https://console.groq.com/keys",
    model: "openai/gpt-oss-120b",
    hint: "Gratisstufe mit Tageslimit (Anfragen und Tokens pro Tag). Die KI-Spielleitung verbraucht viele Tokens pro Zug – für lange Abende reicht das Limit eventuell nicht.",
  },
  ollama: {
    name: "Ollama – eigener PC, unbegrenzt",
    baseUrl: "http://localhost:11434/v1",
    needsKey: false,
    keyUrl: "https://ollama.com/download",
    model: "",
    hint: "Läuft auf deinem Rechner, nichts geht ins Internet. Ollama installieren, ein Modell laden (z. B. „ollama pull qwen3:8b“) und Zugriffe von dieser Seite erlauben: Umgebungsvariable OLLAMA_ORIGINS auf die Adresse dieser App setzen (oder *) und Ollama neu starten. Klappt nur auf dem Gerät, auf dem Ollama läuft.",
  },
  eigen: {
    name: "Eigener Server (OpenAI-kompatibel)",
    baseUrl: "",
    needsKey: false,
    keyUrl: "",
    model: "",
    hint: "Jeder Dienst mit OpenAI-kompatibler Chat-Schnittstelle (…/v1/chat/completions), z. B. LM Studio oder ein eigener Proxy.",
  },
};

/** Aktuelle Einstellungen des Gratis-Anbieters. */
export function cfg() {
  const s = state.settings, c = s.compat || {};
  const preset = PRESETS[c.preset] ? c.preset : "openrouter";
  const p = PRESETS[preset];
  return {
    preset,
    baseUrl: (c.baseUrls?.[preset] || p.baseUrl || "").replace(/\/+$/, ""),
    apiKey: (c.keys?.[preset] || "").trim(),
    model: c.models?.[preset] || p.model || "",
    needsKey: p.needsKey,
  };
}

export function ready() {
  const c = cfg();
  return !!c.baseUrl && !!c.model && (!c.needsKey || !!c.apiKey);
}

function headers(c) {
  const h = { "Content-Type": "application/json" };
  if (c.apiKey) h.Authorization = `Bearer ${c.apiKey}`;
  if (c.preset === "openrouter") { h["HTTP-Referer"] = location.origin; h["X-Title"] = "Meisterschirm"; }
  return h;
}

async function failure(res) {
  let detail = "";
  try { const j = await res.json(); detail = j.error?.message || j.message || JSON.stringify(j).slice(0, 200); } catch {}
  const e = new Error(`${res.status} ${detail || res.statusText}`.trim());
  e.status = res.status;
  return e;
}

/** Verfügbare Modelle; bei OpenRouter nur die kostenlosen. */
export async function listModels() {
  const c = cfg();
  if (!c.baseUrl) throw new Error("Keine Adresse eingetragen.");
  const res = await fetch(`${c.baseUrl}/models`, { headers: headers(c) });
  if (!res.ok) throw await failure(res);
  const j = await res.json();
  let list = (j.data || j.models || []).map((m) => ({ id: m.id || m.name, name: m.name || m.id, ctx: m.context_length || null, free: m.id?.endsWith(":free") || (m.pricing && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0) }));
  if (c.preset === "openrouter") list = list.filter((m) => m.free);
  return list.filter((m) => m.id).sort((a, b) => a.id.localeCompare(b.id));
}

/** Entfernt Denk-Abschnitte (<think>…</think>), die manche offenen Modelle in die Antwort schreiben. */
export const stripThinking = (t) => t.replace(/<think>[\s\S]*?(<\/think>\s*|$)/g, "").replace(/^\s+/, "");

/**
 * Streamt eine Antwort im OpenAI-Format. Gibt {text, usage, model, finish} zurück.
 */
export async function chat({ system, messages, onText, maxTokens = 8000, signal }) {
  const c = cfg();
  if (!ready()) throw new Error("Kostenloser KI-Anbieter ist nicht fertig eingerichtet (Einstellungen → KI-Anbieter).");
  const body = {
    model: c.model,
    messages: [{ role: "system", content: system }, ...messages.map((m) => ({ role: m.role, content: m.content }))],
    max_tokens: Math.min(maxTokens, 8000),
    stream: true,
  };
  if (c.preset !== "ollama") body.stream_options = { include_usage: true };
  let res;
  try {
    res = await fetch(`${c.baseUrl}/chat/completions`, { method: "POST", headers: headers(c), body: JSON.stringify(body), signal });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new Error(c.preset === "ollama"
      ? "Ollama nicht erreichbar. Läuft Ollama auf diesem Gerät, und ist OLLAMA_ORIGINS gesetzt? (Failed to fetch)"
      : `Keine Verbindung zu ${new URL(c.baseUrl).host} (Failed to fetch).`);
  }
  if (!res.ok) throw await failure(res);

  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = "", raw = "", shown = 0, usage = null, model = c.model, finish = null;
  const emit = () => {
    const vis = stripThinking(raw);
    if (vis.length > shown) { onText?.(vis.slice(shown)); shown = vis.length; }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") continue;
      let j; try { j = JSON.parse(data); } catch { continue; }
      if (j.error) throw new Error(j.error.message || "Fehler des KI-Anbieters");
      if (j.model) model = j.model;
      if (j.usage) usage = j.usage;
      const ch = j.choices?.[0];
      if (ch?.delta?.content) { raw += ch.delta.content; emit(); }
      if (ch?.finish_reason) finish = ch.finish_reason;
    }
  }
  return { text: stripThinking(raw).trim(), model, finish, usage: usage ? { input_tokens: usage.prompt_tokens || 0, output_tokens: usage.completion_tokens || 0 } : null };
}
