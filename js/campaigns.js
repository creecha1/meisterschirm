// Mehrere Kampagnen: Die aktive Kampagne liegt wie bisher direkt im App-Zustand (state.campaign, state.log …),
// damit alle Ansichten unverändert funktionieren. Die übrigen Kampagnen liegen in IndexedDB unter "kampagne:<id>".
// Beim Wechsel wird die aktive Kampagne dort abgelegt und die gewählte in den Zustand geladen.
import { state, kv, uid, defaultState, deepMerge, saveNow, save } from "./store.js";

/** Was zu einer Kampagne gehört. Global bleiben: Bibliothek, Glossare, eigene Sounddateien, Einstellungen, Kosten. */
export const BOUND = ["campaign", "chat", "log", "summaries", "characters", "combat", "gm", "maps", "handouts", "scenes", "oracle"];
const KEY = (id) => "kampagne:" + id;
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

function pick() {
  const out = {};
  for (const k of BOUND) out[k] = clone(state[k]);
  return out;
}

function load(rec) {
  const def = defaultState();
  for (const k of BOUND) {
    const v = rec?.[k];
    state[k] = v === undefined ? def[k] : def[k] && typeof def[k] === "object" && !Array.isArray(def[k]) && v && typeof v === "object" ? deepMerge(def[k], clone(v)) : clone(v);
  }
}

/** Kurzinfo für die Kampagnenliste. */
function metaOf(d) {
  const c = d.campaign || {};
  const planned = d.oracle?.sessions?.length || 0;
  const logged = (d.log || []).reduce((m, l) => Math.max(m, l.session || 0), 0);
  return {
    id: c.id, name: c.name || "Ohne Namen", tone: c.tone || "", created: c.created || 0, lastPlayed: c.lastPlayed || 0,
    played: (c.played || []).length, total: Math.max(planned, logged, (c.played || []).length),
    oracle: !!d.oracle?.bible,
  };
}

/** Kampagnenliste auf den Stand der aktiven Kampagne bringen. */
export function refreshMeta() {
  const m = metaOf(state);
  const i = state.campaigns.findIndex((x) => x.id === m.id);
  if (i >= 0) state.campaigns[i] = m; else state.campaigns.unshift(m);
  return state.campaigns;
}

/** Beim Start: bisherige Daten werden zur ersten Kampagne (nichts geht verloren). */
export function ensureCampaigns() {
  const c = state.campaign;
  let changed = false;
  if (!c.id) { c.id = uid(); changed = true; }
  if (!c.created) { c.created = Date.now(); changed = true; }
  if (!state.campaigns.some((x) => x.id === c.id)) changed = true;
  refreshMeta();
  if (changed) save();
}

export const isActive = (id) => state.campaign.id === id;
export const list = () => refreshMeta().slice();

/** Daten einer Kampagne lesen (aktive aus dem Zustand, andere aus IndexedDB). */
export async function data(id) {
  if (isActive(id)) return pick();
  return (await kv.get(KEY(id))) || null;
}

/** Aktive Kampagne ablegen und eine andere laden. */
export async function switchTo(id) {
  if (isActive(id)) return;
  const rec = await kv.get(KEY(id));
  if (!rec) throw new Error("Diese Kampagne wurde nicht gefunden.");
  refreshMeta();
  await kv.set(KEY(state.campaign.id), pick());
  load(rec);
  state.campaign.id = id;
  refreshMeta();
  await saveNow();
}

/** Neue, leere Kampagne anlegen und aktiv schalten. */
export async function create({ name = "Neue Kampagne", pitch = "", tone = "" } = {}) {
  refreshMeta();
  await kv.set(KEY(state.campaign.id), pick());
  load({});
  Object.assign(state.campaign, { id: uid(), name, pitch, tone, created: Date.now() });
  refreshMeta();
  await saveNow();
  return state.campaign.id;
}

/** Kampagne löschen. Ist es die aktive, wird auf eine andere gewechselt (oder eine leere angelegt). */
export async function remove(id) {
  if (isActive(id)) {
    const other = state.campaigns.find((x) => x.id !== id);
    if (other) await switchTo(other.id); else await create({ name: "Meine Kampagne" });
  }
  state.campaigns = state.campaigns.filter((x) => x.id !== id);
  await kv.del(KEY(id));
  await saveNow();
}

/** Eine Kampagne als Datei (ohne Bibliothek und Schlüssel). */
export async function exportOne(id) {
  const d = await data(id);
  return { app: "meisterschirm", typ: "kampagne", version: 1, exported: new Date().toISOString(), data: d };
}

/** Kampagnen-Datei als neue Kampagne einlesen und aktiv schalten. */
export async function importOne(j) {
  if (j?.app !== "meisterschirm" || j.typ !== "kampagne" || !j.data?.campaign) throw new Error("Keine Meisterschirm-Kampagnendatei.");
  const d = clone(j.data);
  const id = uid();
  d.campaign.id = id;
  if (state.campaigns.some((x) => x.name === d.campaign.name)) d.campaign.name += " (Import)";
  await kv.set(KEY(id), d);
  state.campaigns.push(metaOf(d));
  await switchTo(id);
  return id;
}

/** Alle nicht aktiven Kampagnen (für die Komplett-Sicherung). */
export async function inactiveAll() {
  const out = {};
  for (const m of state.campaigns) if (!isActive(m.id)) { const d = await kv.get(KEY(m.id)); if (d) out[m.id] = d; }
  return out;
}
/** Nach einem Komplett-Import: nicht aktive Kampagnen zurückschreiben. */
export async function restoreAll(map) {
  for (const [id, d] of Object.entries(map || {})) await kv.set(KEY(id), d);
}
/** Beim Zurücksetzen: alle abgelegten Kampagnen löschen. */
export async function clearAll() {
  for (const m of state.campaigns) await kv.del(KEY(m.id));
}

// ---------- Sitzungen ----------
/** Alle bekannten Sitzungen der aktiven Kampagne: aus dem Orakel-Plan, dem Log, den Zusammenfassungen und von Hand angelegt. */
export function sessions() {
  const c = state.campaign, plan = state.oracle?.sessions || [];
  const nrs = new Set([...plan.map((s) => s.nr), ...state.log.map((l) => l.session), ...state.summaries.map((s) => s.session), ...(c.extraSessions || []).map((s) => s.nr), ...(c.played || [])]);
  if (c.current) nrs.add(c.current);
  return [...nrs].filter((n) => n > 0).sort((a, b) => a - b).map((nr) => {
    const p = plan.find((s) => s.nr === nr), x = (c.extraSessions || []).find((s) => s.nr === nr);
    return {
      nr, titel: p?.titel || x?.titel || "", ziel: p?.ziel || x?.ziel || "", plan: p || null, prep: state.oracle?.prep?.[nr] || null,
      log: state.log.filter((l) => l.session === nr), summary: state.summaries.find((s) => s.session === nr)?.text || "",
      status: c.current === nr ? "laeuft" : (c.played || []).includes(nr) ? "gespielt" : "geplant",
    };
  });
}

/** Die Sitzung, mit der es weitergeht: die laufende, sonst die erste nicht gespielte, sonst eine neue. */
export function nextSession() {
  const c = state.campaign;
  if (c.current) return c.current;
  const open = sessions().find((s) => s.status === "geplant");
  if (open) return open.nr;
  const all = sessions();
  return all.length ? all.at(-1).nr + 1 : 1;
}

export function startSession(nr) {
  const c = state.campaign;
  c.current = nr;
  c.lastPlayed = Date.now();
  c.played = (c.played || []).filter((n) => n !== nr);
  if (!state.log.some((l) => l.session === nr)) state.log.push({ id: uid(), session: nr, text: "*Sitzung begonnen*", ts: Date.now() });
  refreshMeta(); save();
}

export function endSession(nr = state.campaign.current) {
  const c = state.campaign;
  if (!nr) return;
  c.played = [...new Set([...(c.played || []), nr])].sort((a, b) => a - b);
  if (c.current === nr) c.current = 0;
  c.lastPlayed = Date.now();
  refreshMeta(); save();
}

// ---------- Vorschläge der KI für die Welt ----------
const TYPES = ["nsc", "ort", "fraktion", "faden", "gegenstand", "notiz"];
export const findEntity = (name) => state.campaign.entities.find((e) => e.name.toLowerCase() === String(name || "").trim().toLowerCase());

/** Holt den Block <kampagne>[…]</kampagne> aus einer KI-Antwort. Gibt den Text ohne Block und die Vorschläge zurück. */
export function parseProposals(text) {
  const m = String(text || "").match(/<kampagne>([\s\S]*?)(<\/kampagne>|$)/i);
  const clean = String(text || "").replace(/\s*<kampagne>[\s\S]*?(<\/kampagne>|$)\s*/i, "").trimEnd();
  if (!m) return { clean, items: [] };
  let items = [];
  try { const j = JSON.parse(m[1].trim().replace(/^```(?:json)?|```$/g, "")); items = Array.isArray(j) ? j : j.eintraege || []; } catch { items = []; }
  items = items.filter((x) => x && x.name && x.text).slice(0, 8).map((x) => ({ type: TYPES.includes(x.type) ? x.type : "notiz", name: String(x.name).trim(), text: String(x.text).trim() }));
  return { clean, items };
}

/** Übernimmt Vorschläge in die Welt. Vorhandenes wird nur ergänzt, nie überschrieben. */
export function applyProposals(items, session = 0) {
  let added = 0, updated = 0;
  for (const it of items) {
    const hit = findEntity(it.name);
    if (hit) {
      if (!hit.text.includes(it.text)) { hit.text += `\n\n${session ? `(S${session}) ` : "✨ "}${it.text}`; updated++; }
    } else {
      state.campaign.entities.push({ id: uid(), type: it.type, name: it.name, text: it.text, src: "ki" });
      added++;
    }
  }
  save();
  return { added, updated };
}
