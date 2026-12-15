// Anbindung an die KI: Claude-API (Standard) oder ein kostenloser/lokaler Anbieter (siehe compat.js).
// Beides direkt aus dem Browser mit den eigenen Zugangsdaten des Nutzers.
import Anthropic from "../vendor/anthropic-sdk.mjs";
import { state, STANDARD_MODELL } from "./store.js";
import { glossaryPrompt } from "./glossary.js";
import { record } from "./costs.js";
import * as Compat from "./compat.js";

export const usesClaude = () => (state.settings.provider || "claude") === "claude";

let client, clientKey;
function getClient() {
  const key = state.settings.apiKey?.trim();
  if (!key) throw new Error("Kein API-Schlüssel hinterlegt. Bitte unter ‚Einstellungen' eintragen.");
  if (!client || clientKey !== key) {
    client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    clientKey = key;
  }
  return client;
}

export function hasKey() {
  return usesClaude() ? !!state.settings.apiKey?.trim() : Compat.ready();
}

const BASE_SYSTEM = `Du bist „Meisterschirm", ein erfahrener Assistent für Spielleiterinnen und Spielleiter von Pen-&-Paper-Rollenspielen.
Grundsätze:
- Antworte in der Sprache, die in den Einstellungen gewählt ist, sofern nicht anders verlangt.
- Wenn dir Auszüge aus Regelwerken gegeben werden, stütze Regelantworten darauf und nenne die Quelle als [Buchname S. X].
- Erfinde keine Regeln und gib sie nicht als offiziell aus. Fehlt eine Regel in den Auszügen, sag das klar und schlage eine Hausregel vor, deutlich als „Hausregel-Vorschlag" gekennzeichnet.
- Sei am Spieltisch knapp und sofort verwendbar: Stichpunkte, fette Namen, vorlesbare Texte in Anführungszeichen.
- Achte auf Kontinuität mit der Welt der Kampagne.`;

export function systemPrompt(extra = "", { glossary = true } = {}) {
  const s = state.settings;
  const parts = [BASE_SYSTEM, `Ausgabesprache: ${s.language || "Deutsch"}.`];
  if (s.system) parts.push(`Zusätzliche Wünsche der Spielleitung:\n${s.system}`);
  const gl = glossary ? glossaryPrompt(undefined, { maxChars: 4000 }) : "";
  if (gl) parts.push(gl + "Verwende in deinen Antworten diese Begriffe (die rechte Seite), wenn du über diese Dinge sprichst.");
  const sf = state.campaign?.safety;
  if (sf?.lines?.trim() || sf?.veils?.trim()) parts.push(`SICHERHEITSABSPRACHEN DER GRUPPE – immer einhalten, auch wenn etwas anderes verlangt wird:${sf.lines?.trim() ? `\n- Lines (kommt NIE vor, auch nicht angedeutet): ${sf.lines.trim()}` : ""}${sf.veils?.trim() ? `\n- Veils (darf nur außerhalb der Szene geschehen, höchstens knapp erwähnt, nie ausgespielt oder beschrieben): ${sf.veils.trim()}` : ""}`);
  if (extra) parts.push(extra);
  return parts.join("\n\n");
}

/**
 * Streamt eine Antwort. onText erhält jeweils den neuen Textschnipsel.
 * Gibt den vollständigen Text zurück.
 */
export async function ask({ system, messages, onText, maxTokens = 16000, effort, signal, model: modelOverride }) {
  if (!usesClaude()) {
    const r = await Compat.chat({ system, messages, onText, maxTokens, signal });
    record({ model: `${Compat.cfg().preset}: ${r.model}`, usage: r.usage || { input_tokens: 0, output_tokens: 0 } }, { free: true });
    if (r.finish === "length") return r.text + "\n\n*(Antwort wurde wegen Längenbegrenzung abgeschnitten.)*";
    return r.text;
  }
  const c = getClient();
  const s = state.settings;
  const model = modelOverride || s.model || STANDARD_MODELL;
  // Serverseitiger Ersatz bei Ablehnung – nur für Modelle, die das unterstützen.
  const fb = !modelOverride && /^claude-(opus-5|sonnet-5-5|fable-5)/.test(model)
    ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }
    : {};
  // Mit gewähltem (günstigem) Modell: ohne Nachdenken, niedriger Aufwand; lehnt das Modell die Parameter ab, noch einmal ohne
  const params = (schlicht) => ({
    model, max_tokens: maxTokens, system, messages,
    ...(modelOverride ? (schlicht ? {} : { thinking: { type: "disabled" }, output_config: { effort: "low" } }) : { thinking: { type: "adaptive" }, output_config: { effort: effort || s.effort || "medium" } }),
    ...fb,
  });
  let msg;
  for (let versuch = 0; ; versuch++) {
    const stream = c.beta.messages.stream(params(versuch > 0), { signal });
    if (onText) stream.on("text", (t) => onText(t));
    try { msg = await stream.finalMessage(); break; }
    catch (e) { if (modelOverride && versuch === 0 && e?.status === 400 && /thinking|effort|output_config/i.test(String(e.message))) continue; throw e; }
  }
  record(msg); // Kostenzähler – auch Ablehnungen und abgeschnittene Antworten werden berechnet
  if (msg.stop_reason === "refusal") {
    throw new Error("Die Anfrage wurde vom Modell abgelehnt. Bitte anders formulieren.");
  }
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  if (msg.stop_reason === "max_tokens") return text + "\n\n*(Antwort wurde wegen Längenbegrenzung abgeschnitten.)*";
  return text;
}

/**
 * Online-Recherche mit der Websuche der Claude-API (serverseitiges Werkzeug, läuft bei Anthropic).
 * Gibt {text, sources:[{url,title}], searches} zurück. Nur mit Claude möglich.
 */
export async function research({ system, prompt, onText, maxSearches = 5, signal }) {
  if (!usesClaude()) throw new Error("Die KI-Recherche braucht die Websuche von Claude. Mit kostenlosen Anbietern geht sie nicht – nutze die Direktsuche darunter.");
  const c = getClient();
  const s = state.settings;
  const model = s.model || STANDARD_MODELL;
  const fb = /^claude-(opus-5|sonnet-5-5|fable-5)/.test(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {};
  const tools = [{ type: "web_search_20260318", name: "web_search", max_uses: maxSearches }];
  const messages = [{ role: "user", content: prompt }];
  const sources = new Map();
  let text = "", searches = 0, msg, container;
  // pause_turn: der Server hat seine Schleife unterbrochen – Antwort unverändert anhängen und weiterfragen
  for (let round = 0; round < 4; round++) {
    const stream = c.beta.messages.stream(
      { model, max_tokens: 16000, system, messages, tools, thinking: { type: "adaptive" }, output_config: { effort: s.effort || "medium" }, ...(container ? { container } : {}), ...fb },
      { signal }
    );
    if (onText) stream.on("text", (t) => onText(t));
    msg = await stream.finalMessage();
    record(msg);
    if (msg.container?.id) container = msg.container.id;
    searches += msg.usage?.server_tool_use?.web_search_requests || 0;
    for (const b of msg.content) {
      if (b.type === "text") {
        text += b.text;
        for (const ci of b.citations || []) if (ci.url) sources.set(ci.url, { url: ci.url, title: ci.title || ci.url, cited: true });
      }
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        for (const r of b.content) if (r.url && !sources.has(r.url)) sources.set(r.url, { url: r.url, title: r.title || r.url, cited: false });
      }
    }
    if (msg.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: msg.content });
  }
  if (msg.stop_reason === "refusal") throw new Error("Die Anfrage wurde vom Modell abgelehnt. Bitte anders formulieren.");
  const list = [...sources.values()].sort((a, b) => b.cited - a.cited);
  return { text, sources: list, searches };
}

const OCR_SYSTEM = `Du bist eine Texterkennung (OCR) für Rollenspiel-Bücher. Du bekommst Fotos oder Scans von Buchseiten.
Transkribiere den sichtbaren Text jeder Seite vollständig und wortgetreu in der Originalsprache.
- Mehrspaltige Seiten: Spalte für Spalte in Lesereihenfolge, nicht quer über die Spalten.
- Tabellen als Markdown-Tabellen. Überschriften als eigene Zeile. Aufzählungen mit „- “.
- Kopf- und Fußzeilen sowie reine Seitenzahlen weglassen. Bildunterschriften übernehmen, Bilder nicht beschreiben.
- Unleserliches als [unleserlich]. Nichts übersetzen, nichts ergänzen, nichts kommentieren.
- Hat eine Seite keinen Text (reine Illustration, leer), schreibe nur die Kopfzeile ohne Text.
Format: Für jede Seite eine Zeile „=== Seite N ===“ (N = die genannte Seitennummer), danach der Text der Seite.`;

/** Modell zum Lesen eingescannter Seiten: das günstige Haiku (einstellbar über settings.readModel). */
export const READ_MODEL = "claude-haiku-5-5";

/**
 * Liest Buchseiten aus Bildern. images: [{page, data}] (JPEG, base64).
 * Gibt {pages: {nr: text}, refused, truncated} zurück. Seiten, die fehlen, sind fehlgeschlagen.
 */
export async function readPages({ images, signal }) {
  if (!usesClaude()) throw new Error("Eingescannte Seiten lesen geht nur mit Claude als KI-Anbieter (Einstellungen).");
  const c = getClient();
  const content = [];
  for (const im of images) content.push({ type: "text", text: `Seite ${im.page}:` }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data: im.data } });
  content.push({ type: "text", text: `Transkribiere jetzt ${images.length === 1 ? "die Seite" : "die Seiten"} ${images.map((i) => i.page).join(", ")}.` });
  const params = { model: state.settings.readModel || READ_MODEL, max_tokens: 8000, system: OCR_SYSTEM, messages: [{ role: "user", content }], output_config: { effort: "low" } };
  let msg;
  try {
    msg = await c.messages.create({ ...params, thinking: { type: "disabled" } }, { signal });
  } catch (e) {
    // Manche Modelle erlauben das Abschalten des Denkens nicht – dann ohne den Parameter wiederholen
    if (e?.status === 400 && /thinking/i.test(String(e?.message || e))) msg = await c.messages.create(params, { signal });
    else throw e;
  }
  record(msg);
  const pages = {};
  if (msg.stop_reason === "refusal") return { pages, refused: true };
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const marks = [...text.matchAll(/^=== Seite (\d+) ===[ \t]*$/gm)];
  marks.forEach((m, i) => {
    pages[Number(m[1])] = text.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : undefined).trim();
  });
  return { pages, truncated: msg.stop_reason === "max_tokens" };
}

/** Fragt nach JSON und parst es robust. */
export async function askJSON({ system, prompt, maxTokens = 16000, effort, onText, signal, model }) {
  const text = await ask({
    system: (system || systemPrompt()) + "\n\nAntworte AUSSCHLIESSLICH mit gültigem JSON, ohne Erklärtext und ohne Markdown-Codeblock.",
    messages: [{ role: "user", content: prompt }],
    maxTokens,
    effort,
    onText,
    signal,
    model,
  });
  return parseJSON(text);
}

export function parseJSON(text) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.search(/[\[{]/);
    const endObj = cleaned.lastIndexOf("}");
    const endArr = cleaned.lastIndexOf("]");
    const end = Math.max(endObj, endArr);
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error("Die KI-Antwort war kein gültiges JSON.");
  }
}

/** Kurzer Verbindungstest. */
export async function testKey() {
  if (!usesClaude()) {
    const r = await Compat.chat({ system: "Du bist ein Verbindungstest.", messages: [{ role: "user", content: "Antworte nur mit: Verbindung steht." }], maxTokens: 300 });
    record({ model: `${Compat.cfg().preset}: ${r.model}`, usage: r.usage || { input_tokens: 0, output_tokens: 0 } }, { free: true });
    return `${r.text || "(leere Antwort)"} – Modell: ${r.model}`;
  }
  const c = getClient();
  const msg = await c.messages.create({
    model: state.settings.model || STANDARD_MODELL,
    max_tokens: 200,
    output_config: { effort: "low" },
    messages: [{ role: "user", content: "Antworte nur mit: Verbindung steht." }],
  });
  record(msg);
  return msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}
