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
  migrate(state);
}

// ---------- Abenteuer ----------
// Eine Kampagne besteht aus mindestens einem Abenteuer. Jedes hat sein eigenes Orakel (Plan und Ausarbeitung) und
// eigene Dokumente. Sitzungsnummern sind über die ganze Kampagne eindeutig; jede Sitzung gehört zu genau einem Abenteuer.
export function newAdventure({ titel = "Abenteuer 1", oracle = null, start = 1, aufbauend = false } = {}) {
  return { id: uid(), titel, start, oracle, aufbauend, rueckblick: "", docIds: [], status: "aktiv", created: Date.now() };
}

/** Altes Format (ein Orakel pro Kampagne, oben im Datensatz) → ein Abenteuer. Idempotent. rec: state oder gespeicherte Kampagne. */
export function migrate(rec = state) {
  const c = rec.campaign;
  if (c.adventures?.length) return false;
  const o = rec.oracle || null;
  const adv = newAdventure({ titel: o?.bible?.titel || "Abenteuer 1", oracle: o });
  c.adventures = [adv]; c.advActive = adv.id; rec.oracle = null;
  return true;
}
/** Nur lesend: die Abenteuer eines Datensatzes, auch im alten Format (für die Kampagnenliste inaktiver Kampagnen). */
const advListOf = (d) => (d.campaign?.adventures?.length ? d.campaign.adventures : [{ oracle: d.oracle || null }]);

export const adventures = () => { if (!state.campaign.adventures?.length) migrate(state); return state.campaign.adventures; };
export const advById = (id) => adventures().find((a) => a.id === id) || null;
/** Das Abenteuer, an dem gerade gearbeitet wird (Orakel, Dokumente, neue Sitzungen). */
export function activeAdv() {
  const list = adventures();
  let a = list.find((x) => x.id === state.campaign.advActive);
  if (!a) { a = list[0]; state.campaign.advActive = a.id; }
  return a;
}
export function setActive(id) { if (advById(id)) { state.campaign.advActive = id; save(); } }
/** Orakel des aktiven Abenteuers (oder null). */
export const oracle = () => activeAdv().oracle;
export function setOracle(o) { activeAdv().oracle = o; save(); return o; }
/** Alle Orakel der Kampagne. */
export const allOracles = () => adventures().map((a) => a.oracle).filter(Boolean);

/** Kleinste unbenutzte Sitzungsnummer über die ganze Kampagne. */
export function nextNr() {
  const c = state.campaign;
  const all = [0, c.current || 0, c.liveNr || 0, ...(c.played || []), ...(c.extraSessions || []).map((s) => s.nr), ...state.log.map((l) => l.session), ...state.summaries.map((s) => s.session),
    ...Object.keys(c.prep8 || {}).map(Number), ...Object.keys(c.liveTexts || {}).map(Number)];
  for (const a of adventures()) for (const s of a.oracle?.sessions || []) all.push(s.nr);
  return Math.max(...all.filter(Number.isFinite)) + 1;
}

/** Zu welchem Abenteuer gehört eine Sitzung? Erst ausdrücklich (Plan, angelegte Sitzung), sonst nach dem Startbereich. */
export function advOf(nr) {
  const list = adventures();
  const byPlan = list.find((a) => a.oracle?.sessions?.some((s) => s.nr === nr));
  if (byPlan) return byPlan;
  const x = (state.campaign.extraSessions || []).find((s) => s.nr === nr);
  const byExtra = x?.adv && list.find((a) => a.id === x.adv);
  if (byExtra) return byExtra;
  return list.filter((a) => (a.start || 1) <= nr).sort((a, b) => (b.start || 1) - (a.start || 1))[0] || list[0];
}
/** Orakel des Abenteuers, zu dem die Sitzung gehört. */
export const oracleOfNr = (nr) => advOf(nr)?.oracle || null;
/** Das Abenteuer der laufenden Sitzung, sonst das aktive (Orakel, Dokumente, KI-Suchbereich). */
export function currentAdv() {
  const c = state.campaign;
  return (c.current && advOf(c.current)) || activeAdv();
}
export const advOfOracle = (o) => adventures().find((a) => a.oracle === o) || null;
/** Sitzungsnummern eines Abenteuers. */
export const nrsOf = (advId) => sessions().filter((s) => s.adv === advId).map((s) => s.nr);

export function addAdventure({ titel = "", aufbauend = true } = {}) {
  const list = adventures();
  const start = Math.max(nextNr(), Math.max(...list.map((a) => a.start || 1)) + 1);
  const a = newAdventure({ titel: titel.trim() || `Abenteuer ${list.length + 1}`, start, aufbauend });
  list.push(a);
  state.campaign.advActive = a.id;
  save();
  return a;
}
/** Löscht Plan, Ausarbeitung und Dokumentzuordnung. Logs, Zusammenfassungen und Welt bleiben. Das letzte Abenteuer lässt sich nicht löschen. */
export function removeAdventure(id) {
  const list = adventures();
  if (list.length < 2) return false;
  const i = list.findIndex((a) => a.id === id);
  if (i < 0) return false;
  list.splice(i, 1);
  for (const x of state.campaign.extraSessions || []) if (x.adv === id) x.adv = "";
  for (const e of state.campaign.entities) if (e.adv === id) { e.adv = ""; e.nur = false; } // ohne Abenteuer gäbe es „nur hier“ nicht mehr
  if (state.campaign.advActive === id) state.campaign.advActive = list[0].id;
  save();
  return true;
}
/** Vorgeschichte für die KI: Rückblicke früherer Abenteuer – nur wenn dieses Abenteuer auf sie aufbaut. */
export function priorContext(advId, limit = 2600) {
  const list = adventures(), i = list.findIndex((a) => a.id === advId);
  if (i <= 0 || !list[i].aufbauend) return "";
  let out = "VORGESCHICHTE (frühere Abenteuer dieser Kampagne – baue darauf auf und widersprich dem nicht):\n";
  for (const a of list.slice(0, i)) {
    const nrs = nrsOf(a.id);
    const rb = (a.rueckblick || "").trim() || state.summaries.filter((s) => nrs.includes(s.session)).map((s) => s.text).join(" ").slice(0, 900);
    out += `- ${a.titel}${rb ? `: ${rb.replace(/\n+/g, " ")}` : " (noch ohne Rückblick)"}\n`;
  }
  return out.slice(0, limit);
}

/** Neue Sitzung im Abenteuer anlegen (ohne Plan). Gibt die Nummer zurück. */
export function addSession(advId, { titel = "", ziel = "" } = {}) {
  const nr = nextNr();
  (state.campaign.extraSessions ||= []).push({ nr, titel, ziel, adv: advId || activeAdv().id });
  save();
  return nr;
}

/** Kurzinfo für die Kampagnenliste. */
function metaOf(d) {
  const c = d.campaign || {};
  const planned = advListOf(d).reduce((n, a) => n + (a.oracle?.sessions?.length || 0), 0);
  const logged = (d.log || []).reduce((m, l) => Math.max(m, l.session || 0), 0);
  return {
    id: c.id, name: c.name || "Ohne Namen", tone: c.tone || "", created: c.created || 0, lastPlayed: c.lastPlayed || 0,
    played: (c.played || []).length, total: Math.max(planned, logged, (c.played || []).length),
    oracle: advListOf(d).some((a) => a.oracle?.bible),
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
  if (migrate(state)) changed = true;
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
/** Alle bekannten Sitzungen der aktiven Kampagne, nach Abenteuer und Nummer: aus den Plänen, dem Log, den Zusammenfassungen und von Hand angelegt. */
export function sessions() {
  const c = state.campaign, advs = adventures();
  const nrs = new Set([...state.log.map((l) => l.session), ...state.summaries.map((s) => s.session), ...(c.extraSessions || []).map((s) => s.nr), ...(c.played || [])]);
  for (const a of advs) for (const p of a.oracle?.sessions || []) nrs.add(p.nr);
  for (const k of [...Object.keys(c.prep8 || {}), ...Object.keys(c.liveTexts || {})]) nrs.add(Number(k)); // vorbereitete Sitzungen gibt es auch ohne Plan oder Log
  if (c.current) nrs.add(c.current);
  const rows = [...nrs].filter((n) => n > 0).map((nr) => {
    const a = advOf(nr);
    const p = a.oracle?.sessions?.find((s) => s.nr === nr), x = (c.extraSessions || []).find((s) => s.nr === nr);
    return {
      nr, adv: a.id, advTitel: a.titel, titel: p?.titel || x?.titel || "", ziel: p?.ziel || x?.ziel || "", plan: p || null, prep: a.oracle?.prep?.[nr] || null,
      log: state.log.filter((l) => l.session === nr), summary: state.summaries.find((s) => s.session === nr)?.text || "",
      status: c.current === nr ? "laeuft" : (c.played || []).includes(nr) ? "gespielt" : "geplant",
    };
  });
  const order = (id) => advs.findIndex((a) => a.id === id);
  return rows.sort((x, y) => order(x.adv) - order(y.adv) || x.nr - y.nr);
}

/**
 * Anzeigename einer Sitzung. Bei mehreren Abenteuern zählt jedes für sich („Rabenfluch · Sitzung 1“; mit kurz nur „Sitzung 1“,
 * wenn der Zusammenhang klar ist). Mit einem Abenteuer bleibt es bei der durchgehenden Nummer, damit nichts umnummeriert wird.
 * Eine noch nicht angelegte Nummer zählt als nächste im angegebenen (sonst aktiven) Abenteuer. Intern gilt immer die durchgehende Nummer.
 */
export function sessionLabel(nr, { kurz = false, adv = null } = {}) {
  const advs = adventures();
  if (advs.length < 2) return `Sitzung ${nr}`;
  const all = sessions(), known = all.find((x) => x.nr === nr);
  const a = known ? advById(known.adv) : (adv && advById(adv)) || activeAdv();
  const mine = all.filter((x) => x.adv === a.id);
  const k = known ? mine.findIndex((x) => x.nr === nr) + 1 : mine.length + 1;
  return kurz ? `Sitzung ${k}` : `${a.titel} · Sitzung ${k}`;
}

/** Die Sitzung, mit der es weitergeht: die laufende, sonst die erste nicht gespielte, sonst eine neue. */
export function nextSession() {
  const c = state.campaign;
  if (c.current) return c.current;
  const all = sessions(), act = activeAdv();
  // Eine offene Sitzung im aktiven Abenteuer; ist dieses abgeschlossen, die erste offene eines noch laufenden; sonst eine neue Nummer
  const mine = act.status !== "fertig" && all.find((s) => s.status === "geplant" && s.adv === act.id);
  if (mine) return mine.nr;
  if (act.status === "fertig") {
    const advs = adventures();
    const other = all.find((s) => s.status === "geplant" && advs.find((a) => a.id === s.adv)?.status !== "fertig");
    if (other) return other.nr;
  }
  return nextNr();
}

/**
 * „Was bisher geschah“ vor einer Sitzung: die letzte Zusammenfassung im selben Abenteuer; gibt es keine und baut das Abenteuer
 * auf frühere auf, der Rückblick des vorigen Abenteuers. Sonst null. Eine noch nicht angelegte Sitzung zählt zum aktiven Abenteuer.
 */
export function prevSummary(nr) {
  const all = sessions(), advs = adventures();
  const a = all.some((s) => s.nr === nr) ? advOf(nr) : activeAdv();
  const own = all.filter((s) => s.adv === a.id && s.nr < nr && s.summary).sort((x, y) => y.nr - x.nr)[0];
  if (own) return { text: own.summary, nr: own.nr };
  const i = advs.findIndex((x) => x.id === a.id);
  if (i > 0 && a.aufbauend) {
    for (let j = i - 1; j >= 0; j--) {
      const b = advs[j];
      if ((b.rueckblick || "").trim()) return { text: b.rueckblick, nr: 0, adv: b.titel };
      const last = all.filter((s) => s.adv === b.id && s.summary).at(-1);
      if (last) return { text: last.summary, nr: last.nr, adv: b.titel };
    }
  }
  return null;
}

export function startSession(nr) {
  const c = state.campaign;
  // Sitzung ohne Plan: dem aktiven Abenteuer zuordnen, damit sie nicht später woanders landet
  const known = (c.extraSessions || []).some((x) => x.nr === nr) || adventures().some((a) => a.oracle?.sessions?.some((p) => p.nr === nr));
  if (!known) (c.extraSessions ||= []).push({ nr, titel: "", ziel: "", adv: activeAdv().id });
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
/** Einträge der Welt, die die KI im aktuellen Abenteuer sehen darf: alle gemeinsamen plus die „nur in diesem Abenteuer“. */
export const visibleEntities = () => { const cur = currentAdv().id; return state.campaign.entities.filter((e) => !e.nur || e.adv === cur); };
/** Das Regelwerk-Buch der Kampagne: das gewählte, sonst das erste verknüpfte Regelwerk, sonst das erste der Bibliothek. */
export function rulebookId() {
  const k = state.campaign, sys = String(k.system || "");
  const direkt = sys.startsWith("doc:") || sys.startsWith("k:") ? sys.slice(sys.indexOf(":") + 1) : "";
  if (direkt && state.docs.some((d) => d.id === direkt)) return direkt;
  const verknuepft = (k.docIds || []).find((id) => state.docs.find((d) => d.id === id)?.kind === "regelwerk");
  return verknuepft || state.docs.find((d) => d.kind === "regelwerk")?.id || "";
}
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
      if (!hit.text.includes(it.text)) { hit.text += `\n\n${session ? `(S${session}) ` : ""}${it.text}`; updated++; }
    } else {
      state.campaign.entities.push({ id: uid(), type: it.type, name: it.name, text: it.text, src: "ki", adv: (session ? advOf(session) : activeAdv()).id });
      added++;
    }
  }
  save();
  return { added, updated };
}
