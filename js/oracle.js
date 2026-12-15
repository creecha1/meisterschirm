// Das Orakel: arbeitet aus einem Regelwerk eine ganze Kampagne aus – in Stufen.
// 1 Session Zero (Grundlage, Länge, Gruppe, Feinschliff) → 2 fünf Grundstimmungen → 3 drei Kampagnenideen
// → 4 Kampagnenbibel → 5 Sitzungsplan. Ergebnisse gehen auf Wunsch ins Gedächtnis und in den Kampf.
import * as Camp from "./campaigns.js";
import { state, save, uid, STANDARD_MODELL } from "./store.js";
import { askJSON, systemPrompt, usesClaude, READ_MODEL } from "./ai.js";
import { search, formatExcerpts, docText } from "./library.js";
import { $, $$, esc, md, toast, download, errMsg } from "./ui.js";
import * as Costs from "./costs.js";
import * as Sound from "./sound.js";

export const LENGTHS = {
  oneshot: { name: "One-Shot", sub: "1 Sitzung", n: 1 },
  kurz: { name: "Kurzkampagne", sub: "3–4 Sitzungen", n: 4 },
  kampagne: { name: "Kampagne", sub: "6–10 Sitzungen", n: 8 },
  epos: { name: "Epos", sub: "15+ Sitzungen", n: 15 },
};
const STEPS = ["Session Zero", "Grundstimmung", "Idee", "Kampagnenbibel", "Sitzungsplan", "Ausarbeitung"];
const HANDOUT_ARTEN = ["brief", "steckbrief", "zeitung", "telegramm", "tagebuch", "terminal"];

function fresh() {
  return {
    step: 1,
    setup: { rulebook: state.docs.find((d) => d.kind === "regelwerk")?.id || "", extra: [], length: "kurz", sessions: 4, players: 4, level: "Anfänger, Stufe 1", hours: 4, kampf: 50, erkundung: 50, sozial: 50, freiheit: 50, taboos: "" },
    styles: [], style: null, mix: null, ratio: 70, concepts: [], concept: null, bible: null, sessions: [], prep: {},
  };
}
const O = () => Camp.oracle() || Camp.setOracle(fresh());
/** Gehört die Bibel schon zu einer Kampagne? (Ältere Stände: gleicher Name zählt als übernommen.) */
const adopted = (o) => !!o.bible && (o.adopted || state.campaign.name === o.bible.titel);
/** Ist die aktive Kampagne noch leer (z. B. gerade mit „Neue Kampagne → Orakel“ angelegt)? */
const campaignEmpty = () => !state.campaign.entities.length && !state.log.length && !state.chat.length && !state.characters.length;
function adoptBanner(o) {
  return `<div class="hinweis or-adopt"><b>Soll daraus eine Kampagne werden?</b> Dann landen Plan und Ausarbeitung dort, und NSCs, Orte und Fraktionen kommen in ihre Welt.
    <div class="zeile">${campaignEmpty()
      ? `<button id="or-hier" class="or-haupt">✓ Kampagne „${esc(o.bible.titel)}“ anlegen</button>`
      : `<button id="or-neu-kamp" class="or-haupt">Als neue Kampagne anlegen</button><button id="or-hier" class="zweit">Als Abenteuer in „${esc(state.campaign.name)}“ übernehmen</button>`}</div></div>`;
}
const docName = (id) => state.docs.find((d) => d.id === id)?.name || "";
const same = (a, b) => !!a && !!b && (a.name ?? a.titel) === (b.name ?? b.titel); // nach Neuladen sind es neue Objekte
const lvl = (v, a, b, c) => (v < 34 ? a : v > 66 ? c : b);

// ---------- Kontext für die KI ----------
function setupText(o) {
  const s = o.setup;
  const style = o.style ? `Grundstimmung: ${o.style.name}${o.mix ? ` (${o.ratio} %) gemischt mit ${o.mix.name} (${100 - o.ratio} %)` : ""}.` : "";
  return `KAMPAGNEN-RAHMEN
Regelwerk: ${docName(s.rulebook) || "keins geladen – generisches System, das klar sagen"}${s.extra.length ? `; weitere Bücher: ${s.extra.map(docName).join(", ")}` : ""}.
Länge: ${s.sessions} Sitzung(en) à ca. ${s.hours} Stunden. Gruppe: ${s.players} Spieler, ${s.level}.
Gewichtung: Kampf ${lvl(s.kampf, "wenig", "mittel", "viel")}, Erkundung ${lvl(s.erkundung, "wenig", "mittel", "viel")}, soziale Szenen ${lvl(s.sozial, "wenig", "mittel", "viel")}.
Struktur: ${lvl(s.freiheit, "klarer roter Faden", "Mischung aus rotem Faden und Freiheit", "offene Welt/Sandbox mit Fraktionen, die eigenständig handeln")}.
${s.taboos.trim() ? `TABUS (dürfen nicht vorkommen): ${s.taboos.trim()}` : ""}
${style}
${Camp.priorContext(Camp.advOfOracle(o)?.id)}`.trim();
}

async function bookContext(o, query, k = 8) {
  const ids = [o.setup.rulebook, ...o.setup.extra].filter(Boolean);
  return ids.length ? formatExcerpts(await search(query, { k, docIds: ids })) : "";
}
async function bookIntro(id) {
  if (!id) return "";
  const parts = await docText(id);
  return `ANFANG DES REGELWERKS „${docName(id)}“ (zur Einschätzung von Genre und Welt):\n` + parts.slice(0, 12).map((c) => `[S. ${c.page}] ${c.text}`).join("\n").slice(0, 7000);
}
const sys = (extra) => systemPrompt(extra, { glossary: true }) + `

DU BIST JETZT „DAS ORAKEL“: eine erfahrene Spielleitung und Kampagnenautorin. Du entwirfst spielbare Kampagnen, die genau zum Regelwerk passen.
- Nutze Regeln, Kreaturen und Begriffe aus den Auszügen und nenne die Quelle als [Buch S. X]. Was du selbst erfindest, kennzeichne mit „(eigene Erfindung)“.
- Hinweise nach der Drei-Hinweis-Regel: jede wichtige Erkenntnis ist auf mindestens drei Wegen erreichbar.
- Schreibe auf Deutsch, konkret und sofort spielbar, ohne Floskeln. Halte die Tabus strikt ein.`;

// ---------- Kostenschätzung ----------
function requestsLeft(o) {
  const batches = Math.ceil(o.setup.sessions / (usesClaude() ? 4 : 3));
  return { styles: 1, concepts: 1, bible: 1, plan: batches, prep: o.setup.sessions };
}
function estimate(nRequests) {
  if (!usesClaude()) return `${nRequests} Anfragen beim kostenlosen Anbieter (Tageslimit beachten)`;
  const usd = nRequests * Costs.costOf(state.settings.model || STANDARD_MODELL, { input_tokens: 9000, output_tokens: 6000 });
  return `${nRequests} KI-Anfragen, geschätzt ${Costs.usd(usd * 0.6)}–${Costs.usd(usd * 1.4)}`;
}

// ---------- Generieren ----------
async function genStyles(o) {
  const intro = await bookIntro(o.setup.rulebook);
  const j = await askJSON({
    system: sys(intro),
    prompt: `${setupText(o)}

Schlage genau 5 deutlich verschiedene Grundstimmungen für diese Kampagne vor, die zu GENRE und WELT dieses Regelwerks passen (z. B. Horror, Humor, Krimi, Heldenepos, Intrige – aber angepasst an das System; bei Cthulhu etwa kosmischer Horror, Pulp, Krimi der 1920er …).
JSON-Array mit 5 Objekten: [{"name": "kurzer Name", "pitch": "2 Sätze, wie sich die Kampagne anfühlt", "kostprobe": "1–2 Sätze Vorlesetext genau in diesem Ton"}]`,
  });
  const list = (Array.isArray(j) ? j : j.stile || j.styles || []).filter((x) => x?.name).slice(0, 5);
  if (list.length < 3) throw new Error("Das Orakel schwieg (zu wenige Stile). Bitte erneut befragen.");
  o.styles = list; o.style = null; o.mix = null;
}

async function genConcepts(o) {
  const ex = await bookContext(o, `${o.style.name} Setting Welt Abenteuer Hintergrund Gegner`);
  const j = await askJSON({
    system: sys(ex),
    prompt: `${setupText(o)}

Entwirf 3 deutlich verschiedene Kampagnenideen in dieser Grundstimmung.
JSON-Array: [{"titel": string, "logline": "1 Satz", "aufhaenger": "wie die Helden hineingezogen werden", "gegenspieler": "wer und was er will", "besonderheit": "was diese Kampagne besonders macht"}]`,
  });
  const list = (Array.isArray(j) ? j : j.ideen || j.konzepte || []).filter((x) => x?.titel).slice(0, 3);
  if (!list.length) throw new Error("Das Orakel schwieg (keine Ideen). Bitte erneut befragen.");
  o.concepts = list; o.concept = null;
}

async function genBible(o) {
  const c = o.concept;
  const ex = await bookContext(o, `${c.titel} ${c.gegenspieler} ${c.besonderheit} Fraktionen Orte Kreaturen`, 10);
  const j = await askJSON({
    system: sys(ex),
    prompt: `${setupText(o)}
GEWÄHLTE IDEE: ${JSON.stringify(c)}

Schreibe die KAMPAGNENBIBEL (nur für die Spielleitung, Geheimnisse ausdrücklich erwünscht).
JSON-Objekt:
{"titel": string, "praemisse": "3–4 Sätze", "geheimnis": "die Wahrheit hinter allem", "themen": [2–4 Themen],
 "gegenspieler": {"name": string, "ziel": string, "plan": "wie er vorgeht", "zeitleiste": [{"wann": "z. B. Sitzung 2 / nach 1 Woche", "ereignis": "was passiert, wenn die Helden nichts tun"}] (4–6 Einträge)},
 "fraktionen": [{"name": string, "ziel": string, "haltung": "zu den Helden"}] (2–4),
 "orte": [{"name": string, "beschreibung": "2 Sätze"}] (4–8),
 "nscs": [{"name": string, "rolle": string, "beschreibung": "Aussehen und Art in 1–2 Sätzen", "geheimnis": string}] (5–10),
 "einstieg": "wie die erste Szene beginnt",
 "finale": "mögliche Höhepunkte und Ausgänge"}`,
  });
  if (!j?.titel) throw new Error("Die Kampagnenbibel kam unvollständig zurück. Bitte erneut versuchen.");
  o.bible = j; o.sessions = [];
}

async function genSessions(o, onProgress, signal) {
  const b = o.bible, n = o.setup.sessions, size = usesClaude() ? 4 : 3;
  const compactBible = JSON.stringify({ titel: b.titel, praemisse: b.praemisse, geheimnis: b.geheimnis, gegenspieler: b.gegenspieler, fraktionen: b.fraktionen?.map((f) => f.name), orte: b.orte?.map((x) => x.name), nscs: b.nscs?.map((x) => `${x.name} (${x.rolle})`), einstieg: b.einstieg, finale: b.finale });
  // Sitzungsnummern sind über die ganze Kampagne eindeutig: gleiche Nummern wie im alten Plan weiterverwenden (Logs bleiben dran),
  // zusätzliche Sitzungen bekommen neue Nummern oberhalb von allem Bekannten
  const old = o.sessions.map((s) => s.nr); let top = 0;
  const give = (nr) => (top = Math.max(top, nr), nr);
  const alloc = () => give(Math.max(Camp.nextNr(), top + 1));
  o.sessions = []; o.prep = {}; // neuer Plan → alte Ausarbeitung passt nicht mehr
  for (let a = 1; a <= n; a += size) {
    const z = Math.min(n, a + size - 1);
    onProgress?.(`Sitzung ${a}${z > a ? `–${z}` : ""} von ${n} …`);
    const ex = await bookContext(o, `${b.gegenspieler?.name || ""} ${b.orte?.slice(0, 3).map((x) => x.name).join(" ")} Kreatur Gegner Werte Kampf`, 10);
    const before = o.sessions.map((s, i) => `Sitzung ${i + 1}: ${s.titel} – endet mit: ${s.cliffhanger}`).join("\n");
    if (signal?.aborted) throw new Error("Abgebrochen.");
    const j = await askJSON({
      signal,
      system: sys(ex),
      prompt: `${setupText(o)}
KAMPAGNENBIBEL: ${compactBible}
${o.quelle ? `VORLAGE AUS DEM ABENTEUERBUCH „${o.quelle.name}“ – halte dich an Handlung, Orte und Reihenfolge des Buches und verteile sie sinnvoll auf die Sitzungen:\n${o.quelle.verlauf}\n` : ""}
${before ? `BISHER GEPLANT:\n${before}\n` : ""}
Plane ${n === 1 ? "den One-Shot als eine Sitzung mit 5–7 Szenen" : `die Sitzungen ${a} bis ${z} von insgesamt ${n}`}. Der Spannungsbogen führt zum Finale in Sitzung ${n}. Begegnungen passend zu ${o.setup.players} Spielern (${o.setup.level}), Werte nach dem Regelwerk.
JSON-Array, ein Objekt pro Sitzung:
[{"nr": Zahl, "titel": string, "ziel": "was die Helden erreichen sollen",
  "szenen": [{"titel": string, "art": "kampf"|"sozial"|"erkundung"|"raetsel", "beschreibung": "2–3 Sätze, was passiert und was die SL wissen muss"}] (3–5),
  "hinweise": ["Hinweis → wohin er führt"] (2–4),
  "begegnungen": [{"name": string, "anzahl": Zahl, "lp": Zahl, "rs": string, "iniBonus": Zahl, "werte": "kompakter Statblock mit Angriffen und Quelle [Buch S. X] oder (eigene Erfindung)"}] (0–3),
  "belohnung": string, "cliffhanger": string}]`,
    });
    const list = (Array.isArray(j) ? j : j.sitzungen || []).filter((s) => s?.titel);
    if (!list.length) throw new Error(`Sitzungen ${a}–${z} kamen leer zurück. Bitte „Weiter planen“ drücken.`);
    list.forEach((s, i) => (s.nr = old[a - 1 + i] !== undefined ? give(old[a - 1 + i]) : alloc()));
    o.sessions.push(...list); save();
  }
}

// ---------- Abenteuer aus einem Buch ----------
const PART_CHARS = 24000;
/** Das Buch in Abschnitte von etwa 24.000 Zeichen teilen (an Seitengrenzen). */
export async function bookParts(docId) {
  const pages = new Map();
  for (const c of await docText(docId)) pages.set(c.page, (pages.get(c.page) ? pages.get(c.page) + "\n\n" : "") + c.text);
  const nums = [...pages.keys()].sort((x, y) => x - y), parts = [];
  let cur = null;
  for (const p of nums) {
    const t = `[Seite ${p}]\n${pages.get(p)}\n`;
    if (cur && cur.text.length + t.length > PART_CHARS) { parts.push(cur); cur = null; }
    if (!cur) cur = { von: p, bis: p, text: "" };
    cur.text += t; cur.bis = p;
  }
  if (cur) parts.push(cur);
  return parts;
}
const readModel = () => state.settings.readModel || READ_MODEL;
/** Kosten und Aufwand vorab schätzen. */
export function bookEstimate(parts, n) {
  const chars = parts.reduce((a, p) => a + p.text.length, 0), batches = Math.max(1, Math.ceil(n / 4));
  const requests = parts.length + 1 + batches;
  if (!usesClaude()) return { parts: parts.length, chars, requests, usd: null };
  const map = Costs.costOf(readModel(), { input_tokens: chars / 3.3 + parts.length * 600, output_tokens: parts.length * 1800 });
  const main = state.settings.model || STANDARD_MODELL;
  const synth = Costs.costOf(main, { input_tokens: parts.length * 1800 + 4000, output_tokens: 5000 }) + batches * Costs.costOf(main, { input_tokens: 9000 + parts.length * 300, output_tokens: 6000 });
  return { parts: parts.length, chars, requests, usd: [(map + synth) * 0.7, (map + synth) * 1.5] };
}
const kurz = (v, n) => String(v ?? "").slice(0, n);
/**
 * Aus einem eingelesenen Abenteuerbuch eine Kampagnenbibel und einen Sitzungsplan machen:
 * 1) jeden Abschnitt mit dem günstigen Lesemodell auswerten, 2) zur Bibel zusammenführen, 3) die Sitzungen planen.
 * `o` muss schon zu einem Abenteuer gehören (für Sitzungsnummern und Vorgeschichte).
 */
export async function fillFromBook(o, docId, { onProgress, signal } = {}) {
  const doc = state.docs.find((d) => d.id === docId);
  const parts = await bookParts(docId);
  if (!parts.length) throw new Error("In diesem Buch steht kein Text.");
  const extracts = []; let ausgelassen = 0, fertig = 0;
  const arbeiter = async (queue) => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      if (signal?.aborted) throw new Error("Abgebrochen.");
      onProgress?.(`Abschnitt ${fertig + 1} von ${parts.length} wird gelesen …`);
      let j = null;
      for (let versuch = 0; versuch < 2 && !j; versuch++) {
        try {
          j = await askJSON({ signal, model: usesClaude() ? readModel() : undefined, maxTokens: 4000,
            system: "Du liest einen Abschnitt aus einem Pen-&-Paper-Abenteuerbuch und ziehst sachlich heraus, was darin steht. Erfinde nichts dazu; was nicht im Text steht, lass weg.",
            prompt: `Lies diesen Abschnitt (Seiten ${p.von}–${p.bis}) aus „${doc.name}“.
JSON-Objekt: {"kapitel": "Name des Kapitels oder Abschnitts", "zusammenfassung": "4–6 Sätze: was geschieht hier, in der Reihenfolge des Buches",
 "nscs": [{"name": string, "rolle": string, "beschreibung": "1–2 Sätze", "geheimnis": "nur wenn im Text, sonst leer"}],
 "orte": [{"name": string, "beschreibung": "1–2 Sätze"}],
 "fraktionen": [{"name": string, "ziel": string, "haltung": string}],
 "szenen": [{"titel": string, "art": "kampf"|"sozial"|"erkundung"|"raetsel", "beschreibung": "2 Sätze", "seite": Zahl}],
 "begegnungen": [{"name": string, "anzahl": Zahl, "werte": "kurzer Statblock, falls im Text", "seite": Zahl}],
 "hinweise": ["Hinweis → wohin er führt"], "geheimnisse": ["Wahrheit, die die Spieler erst spät erfahren"], "gegenspieler": {"name": string, "ziel": string, "plan": string} oder null}
Leere Listen sind in Ordnung.

TEXT:
${p.text}` });
        } catch (e) { if (signal?.aborted) throw e; }
      }
      if (j && typeof j === "object") extracts.push({ von: p.von, bis: p.bis, ...j }); else ausgelassen++;
      fertig++;
    }
  };
  const queue = parts.slice();
  await Promise.all([arbeiter(queue), arbeiter(queue)]);
  if (!extracts.length) throw new Error("Das Buch konnte nicht ausgewertet werden. Bitte später erneut versuchen.");
  extracts.sort((x, y) => x.von - y.von);
  const compact = extracts.map((e) => ({ seiten: `${e.von}–${e.bis}`, kapitel: kurz(e.kapitel, 80), zusammenfassung: kurz(e.zusammenfassung, 700),
    nscs: (e.nscs || []).slice(0, 8).map((x) => ({ name: x.name, rolle: kurz(x.rolle, 50), beschreibung: kurz(x.beschreibung, 160), geheimnis: kurz(x.geheimnis, 160) })),
    orte: (e.orte || []).slice(0, 6).map((x) => ({ name: x.name, beschreibung: kurz(x.beschreibung, 140) })), fraktionen: (e.fraktionen || []).slice(0, 4),
    hinweise: (e.hinweise || []).slice(0, 4), geheimnisse: (e.geheimnisse || []).slice(0, 4), gegenspieler: e.gegenspieler || null }));
  o.quelle = { doc: docId, name: doc.name, verlauf: extracts.map((e) => `S. ${e.von}–${e.bis}${e.kapitel ? ` (${kurz(e.kapitel, 60)})` : ""}: ${kurz(e.zusammenfassung, 500)}`).join("\n").slice(0, 9000) };
  onProgress?.("Die Kampagnenbibel wird geschrieben …");
  if (signal?.aborted) throw new Error("Abgebrochen.");
  const bible = await askJSON({
    signal, system: sys(""),
    prompt: `${setupText(o)}
Fasse die Auszüge aus dem Abenteuerbuch „${doc.name}“ zur Abenteuerbibel zusammen. Führe doppelte NSCs und Orte zusammen, bleibe nah am Buch und erfinde nichts Neues dazu außer kurzen Verbindungen.
AUSZÜGE (nach Seiten geordnet): ${JSON.stringify(compact).slice(0, 70000)}

JSON-Objekt:
{"titel": string, "praemisse": "3–4 Sätze", "geheimnis": "die Wahrheit hinter allem", "themen": [2–4 Themen],
 "gegenspieler": {"name": string, "ziel": string, "plan": "wie er vorgeht", "zeitleiste": [{"wann": string, "ereignis": string}] (3–6)},
 "fraktionen": [{"name": string, "ziel": string, "haltung": "zu den Helden"}] (0–5),
 "orte": [{"name": string, "beschreibung": "2 Sätze"}] (4–10),
 "nscs": [{"name": string, "rolle": string, "beschreibung": "1–2 Sätze", "geheimnis": string}] (5–12),
 "einstieg": "wie die erste Szene beginnt", "finale": "Höhepunkt und mögliche Ausgänge"}`,
  });
  if (!bible?.titel) throw new Error("Die Bibel kam unvollständig zurück. Bitte erneut versuchen.");
  o.bible = bible; o.sessions = []; o.prep = {};
  await genSessions(o, onProgress, signal);
  o.step = 6; o.adopted = true;
  toMemory(o); save();
  return { teile: parts.length, ausgelassen };
}

/** Frisches Orakel für ein Abenteuer aus einem Buch (Länge in Sitzungen, das Buch dient zum Nachschlagen). */
export function oracleForBook(docId, sessions) {
  const o = fresh();
  o.setup.sessions = Math.max(1, Math.min(15, Number(sessions) || 4));
  o.setup.length = o.setup.sessions === 1 ? "oneshot" : o.setup.sessions <= 4 ? "kurz" : o.setup.sessions <= 10 ? "kampagne" : "epos";
  o.setup.extra = [docId];
  return o;
}

/** Arbeitet eine geplante Sitzung zum spielfertigen Skript aus. */
export async function genPrep(o, s) {
  const b = o.bible, idx = Math.max(0, o.sessions.findIndex((x) => x.nr === s.nr)), prev = o.sessions[idx - 1], prevPrep = prev && o.prep?.[prev.nr]; // idx: Nummer innerhalb des Abenteuers
  const ex = await bookContext(o, `${(s.szenen || []).map((x) => x.titel).join(" ")} ${(s.begegnungen || []).map((x) => x.name).join(" ")} Probe Schwierigkeit Fertigkeit`, 10);
  const nscs = (b.nscs || []).map((x) => `${x.name} (${x.rolle}): ${x.beschreibung} Geheimnis: ${x.geheimnis}`).join("\n");
  const j = await askJSON({
    system: sys(ex),
    prompt: `${setupText(o)}
KAMPAGNE: ${b.titel}. ${b.praemisse} Geheimnis (nur SL): ${b.geheimnis}
GEGENSPIELER: ${JSON.stringify(b.gegenspieler)}
NSCs:\n${nscs}
${prev ? `VORHERIGE SITZUNG ${idx}: ${prev.titel} – endete mit: ${prev.cliffhanger}${prevPrep?.abschluss ? ` (Schlusstext: ${prevPrep.abschluss})` : ""}` : `DIES IST DIE ERSTE SITZUNG. Einstieg laut Bibel: ${b.einstieg}`}
SITZUNG ${idx + 1} (von ${o.setup.sessions}) – PLAN: ${JSON.stringify(s)}

Arbeite diese Sitzung SPIELFERTIG aus, so dass die Spielleitung sie ohne weitere Vorbereitung leiten kann. Behalte die Szenen des Plans in derselben Reihenfolge.
- Vorlesetexte: in der zweiten Person Plural („Ihr …“), atmosphärisch, alle Sinne, 4–8 Sätze, ohne Entscheidungen für die Spieler und ohne SL-Geheimnisse.
- Proben mit Fertigkeit und Schwierigkeit nach dem Regelwerk (Quelle angeben), dazu was bei Erfolg und Misserfolg passiert.
- Dialoge: kurze, typische Sätze der NSCs in ihrer Sprechweise.
- Handouts für Hinweise, die die Spieler in die Hand bekommen sollen (0–2), ohne Spoiler.
- Klang: passende Musik-ID aus [${Sound.MUSIC.map((m) => m.id).join(", ")}] oder "", Atmosphären aus [${Sound.AMBIENCE.map((a) => a.id).join(", ")}].
JSON-Objekt:
{"rueckblick": "Vorlesetext „Was bisher geschah“ (bei Sitzung 1: kurzer Prolog)",
 "szenen": [{"titel": string, "vorlesetext": string, "sl_info": "was die SL wissen muss: Hintergründe, Reaktionen der NSCs, mögliche Wege, Taktik der Gegner",
   "proben": [{"was": string, "probe": "Fertigkeit/Attribut", "schwierigkeit": string, "erfolg": string, "misserfolg": string}],
   "dialoge": [{"name": string, "zitat": string}], "klang": {"musik": string, "atmo": [string]}}],
 "handouts": [{"art": "${HANDOUT_ARTEN.join('"|"')}", "kopf": string, "datum": string, "titel": string, "untertitel": string, "text": string, "unterschrift": string, "fusszeile": string}],
 "abschluss": "Vorlesetext für das Ende der Sitzung (Cliffhanger)"}`,
  });
  if (!j?.szenen?.length) throw new Error(`${Camp.sessionLabel(s.nr, { kurz: true })} kam unvollständig zurück. Bitte erneut ausarbeiten.`);
  j.szenen.forEach((x) => {
    x.klang = x.klang || {};
    if (!Sound.MUSIC.some((m) => m.id === x.klang.musik)) x.klang.musik = "";
    x.klang.atmo = (x.klang.atmo || []).filter((id) => Sound.AMBIENCE.some((a) => a.id === id));
  });
  j.handouts = (j.handouts || []).filter((h) => h && h.text).map((h) => ({ ...h, art: HANDOUT_ARTEN.includes(h.art) ? h.art : "brief" }));
  j.ts = Date.now();
  (o.prep ||= {})[s.nr] = j;
  save();
}

/** Ausarbeitung einer Sitzung als Markdown (für Export und Kampagnenbuch). */
function prepMarkdown(s, p) {
  if (!p) return "";
  const q = (t) => String(t || "").split("\n").map((l) => `> ${l}`).join("\n");
  let t = `\n### Rückblick (vorlesen)\n${q(p.rueckblick)}\n`;
  (p.szenen || []).forEach((x, i) => {
    t += `\n### Szene ${i + 1}: ${x.titel}\n${q(x.vorlesetext)}\n\n**Für die Spielleitung:** ${x.sl_info || ""}\n`;
    if (x.proben?.length) t += `\n| Probe | Fertigkeit | Schwierigkeit | Erfolg | Misserfolg |\n|---|---|---|---|---|\n` + x.proben.map((r) => `| ${r.was} | ${r.probe} | ${r.schwierigkeit} | ${r.erfolg} | ${r.misserfolg} |`).join("\n") + "\n";
    if (x.dialoge?.length) t += `\n**Dialoge**\n` + x.dialoge.map((d) => `- **${d.name}:** „${String(d.zitat).replace(/^[„"]|[“"]$/g, "")}“`).join("\n") + "\n";
  });
  if (p.handouts?.length) t += `\n### Handouts\n` + p.handouts.map((h) => `- **${h.titel || h.kopf || h.art}** (${h.art}): ${h.text}${h.unterschrift ? ` – ${h.unterschrift}` : ""}`).join("\n") + "\n";
  t += `\n### Schluss (vorlesen)\n${q(p.abschluss)}\n`;
  return t;
}

// ---------- Übernehmen ----------
function toMemory(o) {
  const b = o.bible, ents = state.campaign.entities;
  const add = (type, name, text) => {
    if (!name) return 0;
    const hit = ents.find((e) => e.type === type && e.name.toLowerCase() === String(name).toLowerCase());
    if (hit) {
      if (hit.src === "eigen") { if (!hit.text.includes(text)) hit.text += `\n\nOrakel: ${text}`; } // Eigenes nie überschreiben
      else hit.text = text;
      return 0;
    }
    ents.push({ id: uid(), type, name: String(name), text, src: "ki", adv: Camp.advOfOracle(o)?.id || "" }); return 1;
  };
  let n = 0;
  n += add("notiz", `${b.titel}`, `${b.praemisse}\n\nGeheimnis (nur SL): ${b.geheimnis}\n\nZeitleiste des Gegenspielers:\n${(b.gegenspieler?.zeitleiste || []).map((t) => `- ${t.wann}: ${t.ereignis}`).join("\n")}\n\nFinale: ${b.finale || ""}`);
  if (b.gegenspieler) n += add("nsc", b.gegenspieler.name, `Gegenspieler. Ziel: ${b.gegenspieler.ziel}. Plan: ${b.gegenspieler.plan}`);
  (b.nscs || []).forEach((x) => (n += add("nsc", x.name, `${x.rolle}. ${x.beschreibung} Geheimnis (nur SL): ${x.geheimnis}`)));
  (b.orte || []).forEach((x) => (n += add("ort", x.name, x.beschreibung)));
  (b.fraktionen || []).forEach((x) => (n += add("fraktion", x.name, `Ziel: ${x.ziel}. Haltung zu den Helden: ${x.haltung}`)));
  save();
  return n;
}

function toMarkdown(o) {
  const b = o.bible;
  let t = `# ${b.titel}\n\n*${o.style?.name || ""}${o.mix ? ` + ${o.mix.name}` : ""} · ${o.setup.sessions} Sitzung(en) · ${docName(o.setup.rulebook) || "ohne Regelwerk"}*\n\n## Prämisse\n${b.praemisse}\n\n## Das Geheimnis (nur SL)\n${b.geheimnis}\n\n## Gegenspieler: ${b.gegenspieler?.name}\n${b.gegenspieler?.ziel}\n\n${b.gegenspieler?.plan}\n\n`;
  t += (b.gegenspieler?.zeitleiste || []).map((x) => `- **${x.wann}:** ${x.ereignis}`).join("\n") + "\n\n## Fraktionen\n" + (b.fraktionen || []).map((x) => `- **${x.name}** – ${x.ziel} (${x.haltung})`).join("\n");
  t += "\n\n## Orte\n" + (b.orte || []).map((x) => `- **${x.name}** – ${x.beschreibung}`).join("\n");
  t += "\n\n## NSCs\n" + (b.nscs || []).map((x) => `- **${x.name}** (${x.rolle}) – ${x.beschreibung} *Geheimnis: ${x.geheimnis}*`).join("\n");
  t += `\n\n## Einstieg\n${b.einstieg}\n\n## Finale\n${b.finale}\n`;
  for (const s of o.sessions) {
    t += `\n---\n\n## ${Camp.sessionLabel(s.nr, { kurz: true })}: ${s.titel}\n**Ziel:** ${s.ziel}\n\n` + (s.szenen || []).map((x, i) => `${i + 1}. **${x.titel}** (${x.art}) – ${x.beschreibung}`).join("\n");
    t += `\n\n**Hinweise**\n` + (s.hinweise || []).map((x) => `- ${x}`).join("\n");
    if (s.begegnungen?.length) t += `\n\n**Begegnungen**\n` + s.begegnungen.map((x) => `- ${x.anzahl}× **${x.name}** (LP ${x.lp}, RS ${x.rs}, INI ${x.iniBonus}) – ${x.werte}`).join("\n");
    t += `\n\n**Belohnung:** ${s.belohnung}\n\n**Cliffhanger:** ${s.cliffhanger}\n`;
    t += prepMarkdown(s, o.prep?.[s.nr]);
  }
  return t;
}

/** Öffnet das ganze Kampagnenbuch als druckfertige Seite in einem neuen Fenster. */
function openBook(o) {
  const w = window.open("", "_blank");
  if (!w) return toast("Das Fenster wurde blockiert – bitte Pop-ups für diese Seite erlauben.", "warn");
  const body = md(toMarkdown(o)).replace(/<blockquote>/g, '<blockquote class="vorlesen">');
  w.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(o.bible.titel)} – Kampagnenbuch</title>
<style>
body{font:15px/1.55 Georgia,"Palatino Linotype",serif;color:#1d1a16;max-width:780px;margin:32px auto;padding:0 20px}
h1{font-size:34px;margin:0 0 4px}h2{font-size:24px;margin:28px 0 8px;border-bottom:2px solid #1d1a16;padding-bottom:4px}h3{font-size:17px;margin:18px 0 6px}
blockquote.vorlesen{margin:6px 0;padding:10px 14px;background:#f4eee0;border-left:4px solid #9a7300;font-style:italic}
table{border-collapse:collapse;width:100%;font-size:13px;margin:6px 0}th,td{border:1px solid #bbb;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eee}
hr{border:0;page-break-after:always;margin:0}.knopf{position:fixed;top:12px;right:12px;font:600 14px system-ui;padding:8px 14px;border:0;border-radius:8px;background:#1d1a16;color:#fff;cursor:pointer}
@media print{.knopf{display:none}body{margin:0;max-width:none}h2{page-break-after:avoid}blockquote,table{page-break-inside:avoid}}
</style></head><body><button class="knopf" onclick="print()">Drucken / als PDF speichern</button>${body}</body></html>`);
  w.document.close();
}

/** Text vorlesen (Sprachausgabe des Geräts). */
export function speak(text) {
  if (!("speechSynthesis" in window)) return toast("Dieses Gerät kann nicht vorlesen.", "warn");
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "de-DE"; u.rate = 0.95;
  const v = speechSynthesis.getVoices().find((x) => x.lang?.startsWith("de"));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

// ---------- Ansicht ----------
/** ctx: { addFoes(foes), needKey(), go(name), openHandout(art, daten), shareText(text) } aus app.js */
// ---------- Ausarbeitung anzeigen (auch in der Kampagnen-Ansicht genutzt) ----------
/** Vorlesetext-Kasten mit „Vorlesen“ und „Zeigen“. */
export const box = (t, cls = "") => `<div class="or-vorlesen ${cls}"><p>${esc(t || "").replace(/\n/g, "<br>")}</p><div class="or-vl-knoepfe"><button class="mini" data-sprich="${encodeURIComponent(t || "")}" title="Vom Gerät vorlesen lassen">Vorlesen</button><button class="mini" data-zeig="${encodeURIComponent(t || "")}" title="Auf der Spieleransicht zeigen">Zeigen</button></div></div>`;

/** Eine Sitzung des Plans mit ihrer Ausarbeitung. Mit {kompakt:true} ohne Karte und Kopf (für die Kampagnen-Ansicht). */
export function prepSection(o, s, { kompakt = false } = {}) {
  const p = o.prep?.[s.nr];
  if (kompakt) return p ? prepBody(o, s, p) : "";
  return `
      <section class="karte or-karte or-prep">
        <div class="kopf"><h2>${Camp.sessionLabel(s.nr, { kurz: true })}: ${esc(s.titel)}</h2><div class="zeile">${p ? `<span class="or-chip ok">✓ spielfertig</span>` : `<span class="or-chip">offen</span>`}<button class="zweit mini" data-prep="${s.nr}">${p ? "Neu ausarbeiten" : "Ausarbeiten"}</button></div></div>
        ${!p ? `<p class="klein">${esc(s.ziel)}</p>` : prepBody(o, s, p)}
      </section>`;
}
function prepBody(o, s, p) {
  return `
        <h3>Rückblick</h3>${box(p.rueckblick)}
        ${(p.szenen || []).map((x, i) => `
          <details class="or-szene" ${i === 0 ? "open" : ""}><summary><b>Szene ${i + 1}: ${esc(x.titel)}</b></summary>
            ${box(x.vorlesetext)}
            <p><b>Für die Spielleitung:</b> ${esc(x.sl_info || "")}</p>
            ${x.proben?.length ? `<div class="or-tabelle"><table class="tabelle klein stapel"><thead><tr><th>Probe</th><th>Fertigkeit</th><th>Schwierigkeit</th><th>Erfolg</th><th>Misserfolg</th></tr></thead><tbody>${x.proben.map((r) => `<tr><td data-l="Probe">${esc(r.was)}</td><td data-l="Fertigkeit">${esc(r.probe)}</td><td data-l="Schwierigkeit">${esc(r.schwierigkeit)}</td><td data-l="Erfolg">${esc(r.erfolg)}</td><td data-l="Misserfolg">${esc(r.misserfolg)}</td></tr>`).join("")}</tbody></table></div>` : ""}
            ${x.dialoge?.length ? `<ul class="or-dialoge">${x.dialoge.map((d) => `<li><b>${esc(d.name)}:</b> „${esc(String(d.zitat).replace(/^[„"]|[“"]$/g, ""))}“</li>`).join("")}</ul>` : ""}
            ${x.klang?.musik || x.klang?.atmo?.length ? `<button class="zweit mini" data-klang="${s.nr}:${i}">Stimmung: ${esc([Sound.MUSIC.find((m) => m.id === x.klang.musik)?.name, ...x.klang.atmo.map((a) => Sound.AMBIENCE.find((y) => y.id === a)?.name)].filter(Boolean).join(" + "))}</button>` : ""}
          </details>`).join("")}
        ${p.handouts?.length ? `<h3>Handouts</h3><div class="or-handouts">${p.handouts.map((h, k) => `<div class="or-handout"><b>${esc(h.titel || h.kopf || h.art)}</b> <span class="or-art">${esc(h.art)}</span><p class="klein">${esc(String(h.text).slice(0, 160))}${String(h.text).length > 160 ? " …" : ""}</p><button class="zweit mini" data-handout="${s.nr}:${k}">Als Handout öffnen</button></div>`).join("")}</div>` : ""}
        ${s.begegnungen?.length ? `<button class="zweit mini" data-kampf="${s.nr}">Begegnungen in den Kampf</button>` : ""}
        <h3>Schluss</h3>${box(p.abschluss)}`;
}

/** Knöpfe in Vorlesetexten und Ausarbeitungen verdrahten (Vorlesen, Zeigen, Klang, Handout, Kampf). */
export function bindPrep(root, o, ctx) {
  const of = (nr) => Camp.oracleOfNr(Number(nr)) || o; // jede Sitzung gehört zu einem Abenteuer mit eigenem Orakel
  $$("[data-sprich]", root).forEach((b) => (b.onclick = () => speak(decodeURIComponent(b.dataset.sprich))));
  $$("[data-zeig]", root).forEach((b) => (b.onclick = () => ctx.shareText?.(decodeURIComponent(b.dataset.zeig))));
  $$("[data-klang]", root).forEach((b) => (b.onclick = () => {
    const [nr, i] = b.dataset.klang.split(":").map(Number), k = of(nr).prep[nr].szenen[i].klang;
    Sound.unlock(); Sound.setScene({ music: k.musik || null, ambience: k.atmo || [] });
    toast("Stimmung gestartet – stoppen oben mit „Ton aus“.");
  }));
  $$("[data-handout]", root).forEach((b) => (b.onclick = () => {
    const [nr, k] = b.dataset.handout.split(":").map(Number), h = of(nr).prep[nr].handouts[k];
    ctx.openHandout?.(h.art, h);
  }));
  $$("[data-kampf]", root).forEach((b) => (b.onclick = () => {
    const nr = Number(b.dataset.kampf), s = of(nr).sessions.find((x) => x.nr === nr), foes = [];
    for (const x of s.begegnungen || []) { const k = Math.max(1, Math.min(12, Number(x.anzahl) || 1)); for (let i = 1; i <= k; i++) foes.push({ name: k > 1 ? `${x.name} ${i}` : x.name, lp: x.lp, rs: x.rs, iniBonus: x.iniBonus, werte: x.werte }); }
    ctx.addFoes(foes); toast(`${foes.length} Gegner im Kampf-Tracker.`); ctx.go("kampf");
  }));
}

export function viewOrakel(main, ctx) {
  const o = O();
  o.prep ||= {};
  const reached = o.sessions.length ? 6 : o.bible ? 5 : o.concepts.length ? 3 : o.styles.length ? 2 : 1;
  const stepper = `<ol class="or-schritte">${STEPS.map((t, i) => `<li class="${o.step === i + 1 ? "an" : ""} ${i + 1 <= Math.max(reached, o.step) ? "erreicht" : ""}" data-step="${i + 1}"><span>${i + 1}</span>${t}</li>`).join("")}</ol>`;
  const busy = (btn, text) => { btn.disabled = true; btn.dataset.t = btn.textContent; btn.innerHTML = `<span class="or-kugel"></span> ${text}`; };
  const done = (btn) => { btn.disabled = false; btn.textContent = btn.dataset.t; };
  // Nach langen KI-Anfragen nur neu zeichnen, wenn das Orakel noch angezeigt wird (sonst überschreibt es eine andere Ansicht)
  const shown = () => location.hash === "#orakel";
  const rerender = () => shown() && viewOrakel(main, ctx);
  const run = async (btn, text, fn, next) => {
    if (ctx.needKey()) return;
    busy(btn, text);
    try { await fn(); if (next) o.step = next; save(); rerender(); if (!shown()) toast("Das Orakel ist fertig – Ergebnis im Orakel."); }
    catch (e) { toast(errMsg(e), "fehler"); if (shown()) done(btn); }
  };
  let body = "";

  if (o.step === 1) {
    const s = o.setup, regel = state.docs.filter((d) => d.kind === "regelwerk"), andere = state.docs.filter((d) => d.kind !== "regelwerk");
    body = `
      <section class="karte or-karte">
        <h2>Session Zero</h2>
        <p class="klein">Das Orakel entwirft aus deinem Regelwerk eine ganze Kampagne – Schritt für Schritt, du entscheidest bei jedem.</p>
        <label>Regelwerk <select id="or-regel">${regel.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}<option value="">– ohne Regelwerk (generisch) –</option></select></label>
        ${!state.docs.length ? `<p class="hinweis">Noch kein Buch geladen. Lade dein Regelwerk in der <a href="#bibliothek">Bibliothek</a> – dann passen Werte, Kreaturen und Begriffe.</p>` : ""}
        ${andere.length ? `<div class="klein">Weitere Bücher als Steinbruch (Setting, Abenteuer):</div><div class="or-buecher">${andere.map((d) => `<label><input type="checkbox" data-extra="${d.id}" ${s.extra.includes(d.id) ? "checked" : ""}> ${esc(d.name)}</label>`).join("")}</div>` : ""}
        <div class="klein" style="margin-top:12px">Wie lang soll die Kampagne werden?</div>
        <div class="or-laengen">${Object.entries(LENGTHS).map(([k, v]) => `<button type="button" class="or-laenge ${s.length === k ? "an" : ""}" data-len="${k}"><b>${v.name}</b><span>${v.sub}</span></button>`).join("")}</div>
        <div class="zeile">
          <label>Sitzungen <input id="or-n" type="number" min="1" max="24" value="${s.sessions}" class="kurz"></label>
          <label>Spieler <input id="or-spieler" type="number" min="1" max="10" value="${s.players}" class="kurz"></label>
          <label>Stunden pro Sitzung <input id="or-std" type="number" min="1" max="12" value="${s.hours}" class="kurz"></label>
          <label>Erfahrung / Stufe <input id="or-stufe" value="${esc(s.level)}"></label>
        </div>
        <details ${s.taboos ? "open" : ""}><summary>Feinschliff (optional)</summary>
          ${[["kampf", "Kampf"], ["erkundung", "Erkundung"], ["sozial", "Soziale Szenen"]].map(([k, l]) => `<label>${l} <input type="range" min="0" max="100" step="10" data-w="${k}" value="${s[k]}"></label>`).join("")}
          <label>Roter Faden ↔ offene Welt <input type="range" min="0" max="100" step="10" data-w="freiheit" value="${s.freiheit}"></label>
          <label>Tabus – was nicht vorkommen soll (Lines &amp; Veils) <textarea id="or-tabu" rows="2" placeholder="z. B. keine Spinnen, keine Gewalt gegen Kinder">${esc(s.taboos)}</textarea></label>
        </details>
        <p class="klein">${esc(estimate(Object.values(requestsLeft(o)).reduce((a, b) => a + b, 0)))} für die ganze Kampagne.</p>
        <button id="or-los" class="or-haupt">Das Orakel befragen</button>
      </section>`;
  } else if (o.step === 2) {
    body = `
      <section class="karte or-karte">
        <h2>Welche Grundstimmung?</h2>
        <p class="klein">Das Orakel hat ${esc(docName(o.setup.rulebook) || "die Lage")} gelesen und schlägt fünf Stimmungen vor. Tipp eine an – eine zweite wird beigemischt; die erste erneut antippen wählt ab.</p>
        <div class="or-stile">${o.styles.map((st, i) => `
          <button type="button" class="or-stil ${same(o.style, st) ? "an" : ""} ${same(o.mix, st) ? "mix" : ""}" data-stil="${i}">
            <b>${esc(st.name)}</b><span>${esc(st.pitch)}</span><em>„${esc(String(st.kostprobe).replace(/^[„"]|[“"]$/g, ""))}“</em>
            ${same(o.mix, st) ? `<small>beigemischt</small>` : ""}</button>`).join("")}</div>
        ${o.style ? `<div class="zeile"><label>Mischung: ${esc(o.style.name)} <input id="or-ratio" type="range" min="50" max="100" step="10" value="${o.mix ? o.ratio : 100}"> <span id="or-ratio-t">${o.mix ? `${o.ratio} % / ${100 - o.ratio} % ${esc(o.mix.name)}` : "pur – zum Mischen eine zweite Stimmung antippen"}</span></label></div>` : ""}
        <div class="zeile"><button id="or-ueberrasch" class="zweit">Überrasch mich</button><button id="or-neu-stile" class="zweit">Andere Stimmungen</button><button id="or-weiter2" ${o.style ? "" : "disabled"}>Weiter: Ideen</button></div>
      </section>`;
  } else if (o.step === 3) {
    body = `
      <section class="karte or-karte">
        <h2>Drei Ideen</h2>
        <p class="klein">${esc(o.style.name)}${o.mix ? ` + ${esc(o.mix.name)}` : ""} · ${o.setup.sessions} Sitzung(en). Wähle die Idee, die dich packt.</p>
        <div class="or-ideen">${o.concepts.map((c, i) => `
          <button type="button" class="or-idee ${same(o.concept, c) ? "an" : ""}" data-idee="${i}">
            <b>${esc(c.titel)}</b><span class="or-log">${esc(c.logline)}</span>
            <dl><dt>Aufhänger</dt><dd>${esc(c.aufhaenger)}</dd><dt>Gegenspieler</dt><dd>${esc(c.gegenspieler)}</dd><dt>Besonders</dt><dd>${esc(c.besonderheit)}</dd></dl></button>`).join("")}</div>
        <div class="zeile"><button id="or-neu-ideen" class="zweit">Neue Ideen</button><button id="or-bibel" ${o.concept ? "" : "disabled"}>Kampagnenbibel schreiben</button></div>
      </section>`;
  } else if (o.step === 6 && o.sessions.length) {
    const doneN = o.sessions.filter((s) => o.prep[s.nr]).length, missing = o.sessions.length - doneN;
    body = `
      <section class="karte or-karte">
        <div class="kopf"><h2>Ausarbeitung</h2><span class="klein">${doneN} von ${o.sessions.length} Sitzungen spielfertig</span></div>
        <p class="klein">Das Orakel macht aus jeder geplanten Sitzung ein fertiges Skript: Vorlesetexte, Infos für die Spielleitung, Proben mit Schwierigkeit, NSC-Dialoge, Handouts und Klang.</p>
        <div class="or-fortschritt"><span style="width:${Math.round((doneN / o.sessions.length) * 100)}%"></span></div>
        <div class="zeile">
          <button id="or-alles" class="or-haupt" ${missing ? "" : "disabled"}>${missing === o.sessions.length ? "Ganze Kampagne ausarbeiten" : missing ? `Restliche ${missing} ausarbeiten` : "Alles ausgearbeitet"}</button>
          <button id="or-stopp" class="zweit" hidden>■ Anhalten</button>
          <button id="or-buch" class="zweit" ${doneN ? "" : "disabled"}>Kampagnenbuch (Druckansicht)</button>
          <button id="or-md6" class="zweit">⬇ Markdown</button>
        </div>
        <p class="klein">${missing ? esc(estimate(missing)) : "Einzelne Sitzungen lassen sich unten neu ausarbeiten."}</p>
      </section>
      ${o.sessions.map((s) => prepSection(o, s)).join("")}`;
  } else if (o.step >= 4 && o.bible) {
    const b = o.bible;
    body = `
      ${adopted(o) ? "" : adoptBanner(o)}
      <section class="karte or-karte or-bibel">
        <div class="kopf"><h2>${esc(b.titel)}</h2><div class="zeile">${adopted(o) ? `<button id="or-mem" class="zweit" title="NSCs, Orte, Fraktionen und Gegenspieler erneut in die Welt der Kampagne übernehmen">Welt aktualisieren</button>` : ""}<button id="or-md" class="zweit">⬇ Markdown</button></div></div>
        <p class="or-praemisse">${esc(b.praemisse)}</p>
        <div class="or-raster">
          <div><h3>Das Geheimnis <small>nur SL</small></h3><p>${esc(b.geheimnis)}</p>
            <h3>Gegenspieler: ${esc(b.gegenspieler?.name || "")}</h3><p><b>Ziel:</b> ${esc(b.gegenspieler?.ziel || "")}<br><b>Plan:</b> ${esc(b.gegenspieler?.plan || "")}</p>
            <ol class="or-zeit">${(b.gegenspieler?.zeitleiste || []).map((t) => `<li><b>${esc(t.wann)}</b> ${esc(t.ereignis)}</li>`).join("")}</ol></div>
          <div><h3>Fraktionen</h3><ul>${(b.fraktionen || []).map((x) => `<li><b>${esc(x.name)}</b> – ${esc(x.ziel)} <i>(${esc(x.haltung)})</i></li>`).join("")}</ul>
            <h3>Orte</h3><ul>${(b.orte || []).map((x) => `<li><b>${esc(x.name)}</b> – ${esc(x.beschreibung)}</li>`).join("")}</ul></div>
          <div><h3>NSCs</h3><ul>${(b.nscs || []).map((x) => `<li><b>${esc(x.name)}</b> (${esc(x.rolle)}) – ${esc(x.beschreibung)} <i>Geheimnis: ${esc(x.geheimnis)}</i></li>`).join("")}</ul></div>
        </div>
        <p><b>Einstieg:</b> ${esc(b.einstieg || "")}</p><p><b>Finale:</b> ${esc(b.finale || "")}</p>
      </section>
      <section class="karte or-karte">
        <div class="kopf"><h2>Sitzungsplan</h2><span class="klein">${o.sessions.length} von ${o.setup.sessions} geplant</span></div>
        <div id="or-sitzungen">${o.sessions.map((s, i) => `
          <details class="or-sitzung" ${i === 0 ? "open" : ""}><summary><b>${Camp.sessionLabel(s.nr, { kurz: true })}: ${esc(s.titel)}</b> <span class="klein">${esc(s.ziel)}</span></summary>
            <ol>${(s.szenen || []).map((x) => `<li><span class="or-art or-${esc(x.art)}">${esc(x.art)}</span> <b>${esc(x.titel)}</b> – ${esc(x.beschreibung)}</li>`).join("")}</ol>
            ${s.hinweise?.length ? `<p class="klein"><b>Hinweise:</b></p><ul>${s.hinweise.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
            ${s.begegnungen?.length ? `<div class="md klein">${md(s.begegnungen.map((x) => `- **${x.anzahl}× ${x.name}** (LP ${x.lp}, RS ${x.rs}) – ${x.werte}`).join("\n"))}</div><button class="zweit mini" data-kampf="${s.nr}">Begegnungen in den Kampf</button>` : ""}
            <p><b>Belohnung:</b> ${esc(s.belohnung)}<br><b>Cliffhanger:</b> ${esc(s.cliffhanger)}</p>
          </details>`).join("") || `<p class="leer">Noch nicht geplant.</p>`}</div>
        <div class="zeile"><button id="or-planen" class="${o.sessions.length ? "zweit" : "or-haupt"}">${o.sessions.length ? "Neu planen" : "Sitzungen planen"}</button>${o.sessions.length ? `<button id="or-zur-prep" class="or-haupt">Weiter: Ausarbeitung</button>` : ""}<span class="klein">${esc(estimate(requestsLeft(o).plan))}</span></div>
      </section>`;
  }
  const advs = Camp.adventures(), advBar = advs.length > 1 ? `<label class="or-abenteuer">Abenteuer <select id="or-adv">${advs.map((a) => `<option value="${a.id}" ${a === Camp.activeAdv() ? "selected" : ""}>${esc(a.titel)}</option>`).join("")}</select></label>` : "";
  main.innerHTML = `${advBar}<div class="or-kopf"><div class="or-orb" aria-hidden="true"></div><div><h2>Das Orakel</h2><p class="klein">Aus deinem Regelwerk wird eine ganze Kampagne. ${adopted(o) ? `Gehört zu <a href="#start">${esc(state.campaign.name)}</a>.` : ""}</p></div><button id="or-reset" class="zweit mini">Neu beginnen</button></div>${stepper}${body}`;

  // ---------- Bedienung ----------
  $$(".or-schritte li.erreicht", main).forEach((li) => (li.onclick = () => { const n = Number(li.dataset.step); if (n <= 3 && !(n === 1 || (n === 2 && o.styles.length) || (n === 3 && o.concepts.length))) return; o.step = n; save(); viewOrakel(main, ctx); }));
  $("#or-adv")?.addEventListener("change", (e) => { Camp.setActive(e.target.value); viewOrakel(main, ctx); });
  $("#or-reset").onclick = () => { if (confirm("Orakel zurücksetzen? Die bisherige Ausarbeitung dieses Abenteuers geht verloren (Übernommenes in der Welt bleibt).")) { Camp.setOracle(fresh()); viewOrakel(main, ctx); } };

  if (o.step === 1) {
    const s = o.setup;
    if ($("#or-regel")) $("#or-regel").value = s.rulebook;
    $("#or-regel")?.addEventListener("change", (e) => { s.rulebook = e.target.value; save(); });
    $$("[data-extra]", main).forEach((c) => (c.onchange = () => { s.extra = $$("[data-extra]", main).filter((x) => x.checked).map((x) => x.dataset.extra); save(); }));
    $$("[data-len]", main).forEach((b) => (b.onclick = () => { s.length = b.dataset.len; s.sessions = LENGTHS[s.length].n; save(); viewOrakel(main, ctx); }));
    const num = (id, key, min, max) => ($(id).onchange = (e) => { s[key] = Math.max(min, Math.min(max, Number(e.target.value) || min)); save(); });
    num("#or-n", "sessions", 1, 24); num("#or-spieler", "players", 1, 10); num("#or-std", "hours", 1, 12);
    $("#or-stufe").onchange = (e) => { s.level = e.target.value; save(); };
    $$("[data-w]", main).forEach((r) => (r.onchange = () => { s[r.dataset.w] = Number(r.value); save(); }));
    $("#or-tabu").onchange = (e) => { s.taboos = e.target.value; save(); };
    $("#or-los").onclick = (e) => { s.taboos = $("#or-tabu").value; s.level = $("#or-stufe").value; run(e.currentTarget, "Das Orakel liest das Regelwerk …", () => genStyles(o), 2); };
  }
  if (o.step === 2) {
    $$("[data-stil]", main).forEach((b) => (b.onclick = () => {
      const st = o.styles[Number(b.dataset.stil)];
      if (!o.style) o.style = st;                                  // erste Wahl = Hauptstimmung
      else if (same(o.style, st)) { o.style = null; o.mix = null; } // Hauptstimmung erneut antippen = abwählen
      else o.mix = same(o.mix, st) ? null : st;                     // weitere = beimischen / wieder entfernen
      save(); viewOrakel(main, ctx);
    }));
    $("#or-ratio")?.addEventListener("input", (e) => { o.ratio = Number(e.target.value); if (o.ratio === 100) o.mix = null; $("#or-ratio-t").textContent = o.mix ? `${o.ratio} % / ${100 - o.ratio} % ${o.mix.name}` : "pur"; save(); });
    $("#or-ueberrasch").onclick = () => { o.style = o.styles[Math.floor(Math.random() * o.styles.length)]; o.mix = null; save(); viewOrakel(main, ctx); };
    $("#or-neu-stile").onclick = (e) => run(e.currentTarget, "Das Orakel sinnt nach …", () => genStyles(o), 2);
    $("#or-weiter2").onclick = (e) => run(e.currentTarget, "Das Orakel ersinnt drei Ideen …", () => genConcepts(o), 3);
  }
  if (o.step === 3) {
    $$("[data-idee]", main).forEach((b) => (b.onclick = () => { o.concept = o.concepts[Number(b.dataset.idee)]; save(); viewOrakel(main, ctx); }));
    $("#or-neu-ideen").onclick = (e) => run(e.currentTarget, "Das Orakel ersinnt neue Ideen …", () => genConcepts(o), 3);
    $("#or-bibel").onclick = (e) => run(e.currentTarget, "Das Orakel schreibt die Kampagnenbibel …", () => genBible(o), 4);
  }
  // gemeinsam für Schritt 5 und 6
  bindPrep(main, o, ctx);
  if (o.step === 6 && o.sessions.length) {
    let stop = false;
    const all = async (btn) => {
      if (ctx.needKey()) return;
      const todo = o.sessions.filter((s) => !o.prep[s.nr]);
      $("#or-stopp").hidden = false; btn.disabled = true;
      for (const [k, s] of todo.entries()) {
        if (stop) break;
        btn.innerHTML = `<span class="or-kugel"></span> ${Camp.sessionLabel(s.nr, { kurz: true })} wird ausgearbeitet … (${k + 1} von ${todo.length})`;
        try { await genPrep(o, s); } catch (e) { toast(errMsg(e), "fehler"); break; }
      }
      rerender();
      if (!stop && o.sessions.every((s) => o.prep[s.nr])) toast("Die ganze Kampagne ist spielfertig. Kampagnenbuch zum Drucken steht bereit.");
    };
    $("#or-alles").onclick = (e) => all(e.currentTarget);
    $("#or-stopp").onclick = (e) => { stop = true; e.currentTarget.textContent = "Hält nach dieser Sitzung an …"; e.currentTarget.disabled = true; };
    $("#or-buch").onclick = () => openBook(o);
    $("#or-md6").onclick = () => download(`${o.bible.titel.replace(/[^\wäöüÄÖÜß-]+/g, "_")}.md`, toMarkdown(o), "text/markdown");
    $$("[data-prep]", main).forEach((b) => (b.onclick = (e) => {
      const s = o.sessions.find((x) => x.nr === Number(b.dataset.prep));
      if (o.prep[s.nr] && !confirm(`${Camp.sessionLabel(s.nr, { kurz: true })} neu ausarbeiten? Die bisherige Ausarbeitung wird ersetzt.`)) return;
      run(e.currentTarget, `${Camp.sessionLabel(s.nr, { kurz: true })} wird ausgearbeitet …`, () => genPrep(o, s), 6);
    }));
  }
  if (o.step >= 4 && o.step <= 5 && o.bible) {
    $("#or-zur-prep")?.addEventListener("click", () => { o.step = 6; save(); viewOrakel(main, ctx); });
    $("#or-mem")?.addEventListener("click", () => { const n = toMemory(o); toast(n ? `${n} neue Einträge in der Welt der Kampagne.` : "Welt der Kampagne aktualisiert."); });
    const adopt = () => {
      Camp.activeAdv().titel = o.bible.titel;
      // Eine leere oder noch unbenannte Ein-Abenteuer-Kampagne bekommt Name, Prämisse und Ton; sonst bleibt die Kampagne, wie sie ist
      if (campaignEmpty() || (Camp.adventures().length === 1 && /^(Meine|Neue) Kampagne$/.test(state.campaign.name))) {
        Object.assign(state.campaign, { name: o.bible.titel, pitch: o.bible.praemisse, tone: `${o.style?.name || ""}${o.mix ? ` + ${o.mix.name}` : ""}${o.setup.rulebook ? `, ${docName(o.setup.rulebook)}` : ""}` });
      }
      o.adopted = true; toMemory(o); Camp.refreshMeta(); save(); ctx.onCampaign?.();
      toast(`„${o.bible.titel}“ ist jetzt ein Abenteuer von „${state.campaign.name}“ – NSCs, Orte und Fraktionen sind in der Welt.`); rerender();
    };
    $("#or-hier")?.addEventListener("click", adopt);
    $("#or-neu-kamp")?.addEventListener("click", async () => {
      const moved = Camp.oracle(), from = Camp.activeAdv();
      Camp.setOracle(null);              // bleibt nicht doppelt in der bisherigen Kampagne
      // Bleibt in der alten Kampagne ein leeres Abenteuer zurück, verschwindet es – das einzige behält seinen Platz, aber nicht den Titel
      if (Camp.adventures().length > 1 && !Camp.nrsOf(from.id).length && !(from.rueckblick || "").trim() && !from.docIds?.length) Camp.removeAdventure(from.id);
      else if (from.titel === moved.bible?.titel) from.titel = "Abenteuer 1";
      await Camp.create({ name: o.bible.titel });
      Camp.setOracle(moved); adopt();
    });
    $("#or-md").onclick = () => download(`${o.bible.titel.replace(/[^\wäöüÄÖÜß-]+/g, "_")}.md`, toMarkdown(o), "text/markdown");
    $("#or-planen").onclick = (e) => {
      if (o.sessions.length && !confirm("Den Sitzungsplan neu schreiben? Der bisherige Plan wird ersetzt.")) return;
      const btn = e.currentTarget;
      run(btn, "Das Orakel plant …", () => genSessions(o, (t) => { btn.innerHTML = `<span class="or-kugel"></span> Das Orakel plant ${esc(t)}`; }), 5);
    };
  }
}
